import { useId, useState } from "react";
import { FileUp } from "lucide-react";
import { api, type ScheduleImportReport } from "../../lib/api";
import { noticeDialog } from "./dialogs";

type Props = { onRefresh: () => Promise<void> };

const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60";

/**
 * Importar horarios desde CSV: se elige el fichero, se ve qué trenes entran en
 * cada estación y se confirma. Una fila = un tren en una estación a una hora.
 */
export default function ScheduleImportPanel({ onRefresh }: Props) {
  const fileId = useId();
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [report, setReport] = useState<ScheduleImportReport | null>(null);
  const [replace, setReplace] = useState(true);
  const [createStations, setCreateStations] = useState(false);
  // Displays nuevos: Solari de largo recorrido con llegadas y salidas (modo mixto).
  const [solariMixed, setSolariMixed] = useState(true);
  // Materiales sin tipo de tren: se crean como tipos para que el panel los muestre (si no, «TREN»).
  const [createTypes, setCreateTypes] = useState(true);
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | null) => {
    setReport(null);
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      setFileName(file.name);
      setCsv(text);
      const preview = await api.importTrainsCsv(text, { dryRun: true, solariMixed });
      setReport(preview);
      setCreateStations(preview.missingStations.length > 0 && preview.canCreateStations);
    } catch (err: any) {
      setCsv("");
      await noticeDialog("No se pudo leer el CSV", err?.message || "Revisa el formato del fichero.");
    } finally {
      setBusy(false);
    }
  };

  // El modo de los displays nuevos cambia qué pasos entran: se vuelve a pedir la vista previa.
  const toggleSolariMixed = async (value: boolean) => {
    setSolariMixed(value);
    if (!csv) return;
    try {
      setReport(await api.importTrainsCsv(csv, { dryRun: true, solariMixed: value }));
    } catch (err: any) {
      await noticeDialog("No se pudo leer el CSV", err?.message || "Revisa el formato del fichero.");
    }
  };

  const confirm = async () => {
    if (!csv || busy) return;
    setBusy(true);
    try {
      const done = await api.importTrainsCsv(csv, { replace, createStations, solariMixed, createTypes: createTypes && report?.canCreateTypes });
      await onRefresh();
      const created =
        (done.createdStations?.length ? ` Estaciones creadas: ${done.createdStations.join(", ")}.` : "") +
        (done.createdTypes?.length ? ` Tipos de tren creados: ${done.createdTypes.join(", ")}.` : "");
      await noticeDialog("Horarios importados", `${done.imported} trenes en ${done.stations.length} estaciones.${created}`);
      setReport(null);
      setCsv("");
      setFileName("");
    } catch (err: any) {
      await noticeDialog("No se pudo importar", err?.message || "Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const blocked = !!report && report.missingStations.length > 0 && !createStations;

  return (
    <div>
      <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
        <FileUp size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Importar horarios (CSV)
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Una fila por tren y estación. Columnas: <code>estacion</code>, <code>hora</code> (HH:MM) y <code>numero</code>; opcionales{" "}
        <code>origen</code>, <code>destino</code>, <code>tipo</code>, <code>orden_parada</code>, <code>ciclo</code>, <code>sentido</code>, <code>via</code>,{" "}
        <code>observaciones</code>. En los paneles de salidas no se crea el paso por la estación de destino; en los de llegadas y
        salidas, ese paso se muestra como llegada.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label htmlFor={fileId} className={secondary + " cursor-pointer"}>
          Elegir CSV…
        </label>
        <input
          id={fileId}
          type="file"
          accept=".csv,text/csv,text/plain"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void pick(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        {fileName && <span className="text-sm text-slate-600">{fileName}</span>}
      </div>

      {report && (
        <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p>
            <strong>{report.trains}</strong> trenes a crear de {report.rows} filas
            {report.skippedTerminus > 0 && <> ({report.skippedTerminus} pasos por la estación final no se crean)</>}.
          </p>
          <table className="w-full max-w-md text-left">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="py-1">Estación</th><th className="py-1 text-right">Trenes</th></tr>
            </thead>
            <tbody>
              {report.stations.map((s) => (
                <tr key={s.name} className="border-t border-slate-200">
                  <td className="py-1">
                    {s.name}
                    {s.station_id === null && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">no existe</span>}
                  </td>
                  <td className="py-1 text-right tabular-nums">{s.trains}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.unknownTypes.length > 0 &&
            (report.canCreateTypes ? (
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={createTypes} onChange={(e) => setCreateTypes(e.target.checked)} />
                <span>
                  Crear como tipos de tren los materiales que no existen ({report.unknownTypes.join(", ")}). Si no, el panel muestra «TREN» y
                  el material va a observaciones.
                </span>
              </label>
            ) : (
              <p className="text-amber-800">
                Sin tipo de tren con ese código (el panel mostrará «TREN» y el material irá en observaciones; solo un administrador de
                plataforma puede crear tipos): {report.unknownTypes.join(", ")}.
              </p>
            ))}
          {report.errors.length > 0 && (
            <details className="text-red-700">
              <summary>{report.errors.length} filas con errores (se ignoran)</summary>
              <ul className="mt-1 list-disc pl-5">
                {report.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}
              </ul>
            </details>
          )}
          {report.missingStations.length > 0 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={createStations} disabled={!report.canCreateStations} onChange={(e) => setCreateStations(e.target.checked)} />
              Crear las estaciones que faltan ({report.missingStations.join(", ")})
              {!report.canCreateStations && <span className="text-slate-500"> — solo un administrador</span>}
            </label>
          )}
          {report.missingStations.length > 0 && createStations && (
            <label className="flex items-center gap-2 pl-6">
              <input type="checkbox" checked={solariMixed} onChange={(e) => void toggleSolariMixed(e.target.checked)} />
              Como panel Solari de largo recorrido con llegadas y salidas
            </label>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            Sustituir los trenes que ya tienen esas estaciones
          </label>
          <div className="flex gap-2">
            <button className={primary} onClick={confirm} disabled={busy || blocked || report.trains === 0}>
              Importar {report.trains} trenes
            </button>
            <button className={secondary} onClick={() => { setReport(null); setCsv(""); setFileName(""); }} disabled={busy}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
