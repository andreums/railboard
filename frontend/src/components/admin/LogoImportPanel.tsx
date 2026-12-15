import { useId, useRef, useState } from "react";
import { PackageOpen, Download } from "lucide-react";
import { api, type LogoImportReport } from "../../lib/api";

/**
 * Importa un paquete .zip de logos (tipos de tren, iconos de línea y operadores).
 * Los archivos se guardan en el servidor (uploads/, fuera de git) y sustituyen a
 * los logos generados automáticamente.
 */
export default function LogoImportPanel({ onImported }: { onImported: () => Promise<void> | void }) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<LogoImportReport | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportPackage = async () => {
    setExporting(true);
    setError(null);
    try {
      await api.exportLogos();
    } catch (err: any) {
      setError(err?.message || "No se pudo exportar el paquete");
    } finally {
      setExporting(false);
    }
  };

  const submit = async () => {
    if (!file) {
      setError("Elige primero un archivo .zip.");
      return;
    }
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const result = await api.importLogos(file);
      setReport(result);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      await onImported();
    } catch (err: any) {
      setError(err?.message || "No se pudo importar el paquete");
    } finally {
      setBusy(false);
    }
  };

  const applied = report
    ? report.types.length + report.lines.length + report.operators.length + (report.stations?.length ?? 0) + (report.places?.length ?? 0) + (report.icons?.length ?? 0)
    : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <PackageOpen size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Importar logos (.zip)
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
        Sube un paquete con carpetas <code className="rounded bg-slate-100 px-1 text-slate-700">types/</code> (logo de producto),{" "}
        <code className="rounded bg-slate-100 px-1 text-slate-700">lines/</code> (icono pequeño de línea),{" "}
        <code className="rounded bg-slate-100 px-1 text-slate-700">operators/</code>,{" "}
        <code className="rounded bg-slate-100 px-1 text-slate-700">stations/</code>,{" "}
        <code className="rounded bg-slate-100 px-1 text-slate-700">places/</code> (destinos) e{" "}
        <code className="rounded bg-slate-100 px-1 text-slate-700">icons/</code> (biblioteca de iconos). Cada archivo se llama como el
        código del tipo o el nombre del operador, la estación, el destino o el icono (p. ej. <code className="rounded bg-slate-100 px-1 text-slate-700">types/R15.png</code>). Admite PNG, JPEG,
        GIF, WebP y SVG sin scripts. Los logos importados sustituyen a los generados y no se suben al repositorio.
      </p>
      <p className="mt-2 text-sm text-slate-500">
        ¿No sabes por dónde empezar? Exporta los logos actuales: obtendrás un paquete con la estructura correcta para
        sustituir las imágenes que quieras y volver a importarlo. El paquete incluye también los tipos de tren (código,
        nombre y color), los operadores, los destinos y los iconos: al importarlo en otra instalación se crean los que no
        existan, y los que ya existen solo reciben el logo. Las estaciones no se crean: su logo se aplica a las que ya
        existan con el mismo nombre.
      </p>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={inputId} className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Paquete
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }}
            className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
          />
        </div>
        <button
          type="button"
          onClick={exportPackage}
          disabled={exporting || busy}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
        >
          <Download size={16} aria-hidden="true" />
          {exporting ? "Exportando…" : "Exportar todos los logos (.zip)"}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
        >
          {busy ? "Importando…" : "Importar"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {report && (
        <div role="status" className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">
            {applied} logo{applied === 1 ? "" : "s"} importado{applied === 1 ? "" : "s"}
            {report.skipped.length > 0 && ` · ${report.skipped.length} omitido${report.skipped.length === 1 ? "" : "s"}`}
          </p>
          {(report.created?.types.length ?? 0) > 0 && <p>Tipos creados: {report.created!.types.join(", ")}</p>}
          {(report.created?.operators.length ?? 0) > 0 && <p>Operadores creados: {report.created!.operators.join(", ")}</p>}
          {report.types.length > 0 && <p>Logos de tipos: {report.types.join(", ")}</p>}
          {report.lines.length > 0 && <p>Iconos de línea: {report.lines.join(", ")}</p>}
          {report.operators.length > 0 && <p>Operadores: {report.operators.join(", ")}</p>}
          {(report.stations?.length ?? 0) > 0 && <p>Estaciones: {report.stations!.join(", ")}</p>}
          {(report.places?.length ?? 0) > 0 && <p>Destinos: {report.places!.join(", ")}</p>}
          {(report.icons?.length ?? 0) > 0 && <p>Iconos: {report.icons!.join(", ")}</p>}
          {report.skipped.length > 0 && (
            <details>
              <summary className="cursor-pointer text-slate-600">Ver omitidos</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
                {report.skipped.map((s, i) => (
                  <li key={i}><code className="text-slate-800">{s.file}</code>: {s.reason}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
