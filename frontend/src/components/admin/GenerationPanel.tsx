import { useId, useState } from "react";
import { Zap, Play, Square, Database, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { confirmDialog, noticeDialog } from "./dialogs";

type Props = {
  onRefresh: () => Promise<void>;
  autoGen: boolean;
  setAutoGen: (v: boolean) => void;
  autoInterval: number;
  setAutoInterval: (n: number) => void;
};

const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60";
const danger = "inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-60";

export default function GenerationPanel({ onRefresh, autoGen, setAutoGen, autoInterval, setAutoInterval }: Props) {
  const intervalId = useId();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, errorTitle: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await onRefresh();
    } catch (err: any) {
      await noticeDialog(errorTitle, err?.message || "Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const generateOne = () => run(() => api.generateRandomTrain().then(() => undefined), "No se pudo generar el tren");

  const seedTrains = async () => {
    const ok = await confirmDialog({
      title: "¿Cargar trenes ficticios?",
      message: "Se eliminarán TODOS los trenes actuales de todos los displays y se cargarán los de ejemplo.",
      confirmLabel: "Sustituir trenes",
      danger: true,
    });
    if (ok) await run(() => api.seedTrains().then(() => undefined), "No se pudieron cargar los trenes");
  };

  const clearTrains = async () => {
    const ok = await confirmDialog({
      title: "¿Borrar los trenes de TODOS los displays?",
      message: "Esta acción no se puede deshacer.",
      confirmLabel: "Borrar todos",
      danger: true,
    });
    if (ok) await run(() => api.clearTrains().then(() => undefined), "No se pudieron borrar los trenes");
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" onClick={generateOne} disabled={busy} className={primary}>
          <Zap size={16} aria-hidden="true" /> Generar 1 tren
        </button>
        <button type="button" onClick={() => setAutoGen(!autoGen)} aria-pressed={autoGen} className={autoGen ? danger : secondary}>
          {autoGen ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {autoGen ? "Detener generación automática" : "Generación automática"}
        </button>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={intervalId} className="text-sm text-slate-600">Intervalo (segundos)</label>
        <input
          id={intervalId}
          type="number"
          min={1}
          max={3600}
          value={autoInterval}
          onChange={(e) => setAutoInterval(Math.max(1, Number(e.target.value) || 1))}
          className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
        />
      </div>
      <div className="grid grid-cols-1 gap-2">
        <button type="button" onClick={seedTrains} disabled={busy} className={secondary}>
          <Database size={16} aria-hidden="true" /> Cargar trenes ficticios
        </button>
        <button type="button" onClick={clearTrains} disabled={busy} className={danger}>
          <Trash2 size={16} aria-hidden="true" /> Borrar los trenes de todos los displays
        </button>
      </div>
    </div>
  );
}
