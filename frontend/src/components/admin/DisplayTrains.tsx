import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Search, Trash2, Volume2, X } from "lucide-react";
import type { Config, Train } from "../../lib/api";
import { displayTimeFor } from "../../lib/simClock";
import { isFinalStatus } from "../../lib/trainStatus";
import { signedMinutesFrom } from "../../lib/boardOrder";
import { delayPatch, filterOptions, filterTrains, NO_FILTERS, type TrainView } from "../../lib/trainFilters";
import { platformLabel } from "../../lib/trainOptions";

const STATUS: Record<string, { label: string; className: string }> = {
  Scheduled: { label: "Programado", className: "bg-blue-50 text-blue-900" },
  NextDeparture: { label: "Próxima salida", className: "bg-sky-50 text-sky-800" },
  ImminentDeparture: { label: "Salida inmediata", className: "bg-orange-100 text-orange-800" },
  Arriving: { label: "Entrando en vía", className: "bg-emerald-50 text-emerald-800" },
  Boarding: { label: "Embarque", className: "bg-teal-50 text-teal-800" },
  Delayed: { label: "Retrasado", className: "bg-amber-100 text-amber-800" },
  Cancelled: { label: "Cancelado", className: "bg-red-100 text-red-800" },
  Departed: { label: "Salido", className: "bg-slate-100 text-slate-500" },
  Arrived: { label: "Llegado", className: "bg-slate-100 text-slate-500" },
};
const QUICK = ["Scheduled", "Boarding", "ImminentDeparture", "Departed", "Cancelled"];
const VIEWS: [TrainView, string][] = [["pending", "Pendientes"], ["departed", "Salidos"], ["all", "Todos"]];

const field = "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base sm:text-sm text-slate-900 focus:border-blue-900 focus:outline-none";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

interface Props {
  trains: Train[];
  clock?: Config | null;
  platforms: string[];
  types: { id: number; code: string; name: string }[];
  operators: { id: number; name: string }[];
  busy?: boolean;
  onQuick: (train: Train, patch: Partial<Train>) => Promise<void> | void;
  onEdit: (train: Train) => void;
  onDelete: (train: Train) => void;
  onAnnounce?: (train: Train) => void;
  /** Con el formulario completo abierto la ficha se aparta, y vuelve al mismo tren al cerrarlo. */
  paused?: boolean;
}

/** Trenes de un display: filtros, los salidos aparte y los cambios del día a día a un toque. */
export default function DisplayTrains({ trains, clock, platforms, types, operators, busy, onQuick, onEdit, onDelete, onAnnounce, paused }: Props) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [openId, setOpenId] = useState<number | null>(null);
  // Orden de la lista al abrir: un cambio de hora o de estado no mueve las flechas de sitio.
  const [order, setOrder] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ id: number; error?: string } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const now = displayTimeFor(clock, Date.now());
  const shown = filterTrains(trains, filters, now);
  const options = filterOptions(trains);
  const departed = trains.filter((t) => isFinalStatus(t.status)).length;
  const filtered = Boolean(filters.text || filters.type || filters.operator || filters.platform);
  const open = trains.find((t) => t.id === openId) ?? null;
  const path = order.filter((id) => trains.some((t) => t.id === id));
  const position = open ? path.indexOf(open.id) : -1;
  const previous = position > 0 ? path[position - 1] : null;
  const next = position >= 0 && position < path.length - 1 ? path[position + 1] : null;

  useEffect(() => {
    if (!open || paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      if (e.key === "ArrowLeft" && previous != null) setOpenId(previous);
      if (e.key === "ArrowRight" && next != null) setOpenId(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, previous, next, paused]);

  const apply = async (patch: Partial<Train>) => {
    if (!open) return;
    setSaving(true);
    setResult(null);
    try {
      await onQuick(open, patch);
      setResult({ id: open.id });
    } catch (err: any) {
      setResult({ id: open.id, error: err?.message || "No se pudo guardar el cambio" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" />
          <input type="search" aria-label="Buscar tren" placeholder="Número, destino, operador…" className={`${field} pl-9`}
            value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
        </div>
        <select aria-label="Tipo" className={`${field} !w-auto flex-1 sm:flex-none`} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
          <option value="">Todos los tipos</option>
          {options.types.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select aria-label="Operador" className={`${field} !w-auto flex-1 sm:flex-none`} value={filters.operator} onChange={(e) => setFilters({ ...filters, operator: e.target.value })}>
          <option value="">Todos los operadores</option>
          {options.operators.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select aria-label="Vía" className={`${field} !w-auto flex-1 sm:flex-none`} value={filters.platform} onChange={(e) => setFilters({ ...filters, platform: e.target.value })}>
          <option value="">Todas las vías</option>
          {options.platforms.map((v) => <option key={v} value={v}>{platformLabel(v)}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Qué trenes ver">
        {VIEWS.map(([view, label]) => (
          <button key={view} type="button" aria-pressed={filters.view === view} onClick={() => setFilters({ ...filters, view })}
            className={filters.view === view ? "min-h-10 rounded-full bg-blue-900 px-4 text-sm font-semibold text-white" : "min-h-10 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"}>
            {label} {view === "pending" ? trains.length - departed : view === "departed" ? departed : trains.length}
          </button>
        ))}
        {filtered && <button type="button" className="min-h-10 px-2 text-sm font-semibold text-blue-900 underline" onClick={() => setFilters({ ...NO_FILTERS, view: filters.view })}>Limpiar filtros ({shown.length})</button>}
      </div>

      {shown.length === 0 ? (
        <div className="py-6 text-center text-sm text-slate-500">
          <p>{!trains.length ? "No hay trenes para este display." : filtered ? "Ningún tren coincide con los filtros." : filters.view === "pending" ? "Todos los trenes han salido." : "No hay trenes en esta vista."}</p>
          {!filtered && filters.view === "pending" && departed > 0 && <button type="button" className={`${button} mt-3`} onClick={() => setFilters({ ...filters, view: "departed" })}>Ver salidos</button>}
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {shown.map((train) => {
            const status = STATUS[train.status] ?? { label: train.status, className: "bg-slate-100 text-slate-700" };
            const platform = train.platform && train.platform !== "-" ? train.platform : "";
            return (
              <li key={train.id}>
                <button type="button" onClick={() => { setOrder(shown.map((t) => t.id)); setOpenId(train.id); }} aria-haspopup="dialog" className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50">
                  <span className="w-14 shrink-0 font-mono">
                    <span className="block text-base font-bold text-slate-900">{train.scheduled_time}</span>
                    {train.expected_time !== train.scheduled_time && <span className="block text-xs font-semibold text-amber-700">{train.expected_time}</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{train.destination}</span>
                    <span className="block truncate text-xs text-slate-500">{[train.type_code, train.number, train.operator_name].filter(Boolean).join(" · ")}</span>
                    <span className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
                  </span>
                  <span className="w-12 shrink-0 text-center">
                    <span className="block text-[10px] uppercase tracking-wide text-slate-500">Vía</span>
                    <span className="block text-xl font-bold text-slate-900">{platform || "—"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && !paused && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) setOpenId(null); }}>
          <div role="dialog" aria-modal="true" aria-label={`Cambios rápidos del tren ${open.number}`} className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
            style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" className={`${button} !w-14`} aria-label="Tren anterior" disabled={saving || previous == null} onClick={() => setOpenId(previous)}><ChevronLeft size={20} aria-hidden="true" /></button>
              <span className="text-sm font-semibold text-slate-500" aria-live="polite">{position + 1} de {path.length}</span>
              <button type="button" className={`${button} !w-14`} aria-label="Tren siguiente" disabled={saving || next == null} onClick={() => setOpenId(next)}><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold text-slate-900">{open.destination}</h3>
                <p className="text-sm text-slate-500">
                  {open.number} · {open.scheduled_time}{open.expected_time !== open.scheduled_time ? ` → ${open.expected_time}` : ""} · {STATUS[open.status]?.label ?? open.status}
                </p>
              </div>
              <button type="button" className={`${button} !w-11 shrink-0 !px-0`} aria-label="Cerrar" onClick={() => setOpenId(null)}><X size={18} aria-hidden="true" /></button>
            </div>

            <p role="status" className={`mt-2 min-h-5 text-sm font-semibold ${result?.error ? "text-red-700" : "text-teal-700"}`}>
              {saving ? "Guardando…" : result?.id === open.id ? result.error ?? "Guardado" : ""}
            </p>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="min-w-0">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Tipo</span>
                <select className={field} disabled={saving} value={open.train_type_id ?? ""} onChange={(e) => apply({ train_type_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">— Sin tipo —</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
                </select>
              </label>
              <label className="min-w-0">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Operador</span>
                <select className={field} disabled={saving} value={open.operator_id ?? ""} onChange={(e) => apply({ operator_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">— Sin operador —</option>
                  {operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            </div>

            {/* Un tren salido solo vuelve con una hora nueva: con la antigua saldría otra vez a los segundos. */}
            {!isFinalStatus(open.status) && (<>
            <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Estado</p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK.map((value) => (
                <button key={value} type="button" disabled={saving} aria-pressed={open.status === value}
                  className={open.status === value ? "min-h-11 rounded-lg bg-blue-900 px-2 text-sm font-semibold text-white" : button}
                  onClick={() => apply({ status: value as Train["status"], ...(value === "Scheduled" && signedMinutesFrom(open.scheduled_time, displayTimeFor(clock, Date.now())) > 0 ? { expected_time: open.scheduled_time } : {}) })}>
                  {STATUS[value].label}
                </button>
              ))}
            </div>

            </>)}

            <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">{isFinalStatus(open.status) ? "Recuperar: sale dentro de" : "Retraso"}</p>
            <div className="grid grid-cols-4 gap-2">
              {(isFinalStatus(open.status) ? [5, 10, 15, 30] : [-5, 5, 10, 15]).map((n) => (
                <button key={n} type="button" disabled={saving || (n < 0 && open.expected_time === open.scheduled_time)} className={button} onClick={() => apply(delayPatch(open, n, displayTimeFor(clock, Date.now())))}>
                  {isFinalStatus(open.status) ? `${n} min` : n > 0 ? `+${n}` : n}
                </button>
              ))}
            </div>

            <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Vía</p>
            <div className="flex flex-wrap gap-2">
              {platforms.filter(Boolean).map((value) => (
                <button key={value} type="button" disabled={saving} aria-pressed={open.platform === value}
                  className={open.platform === value ? "min-h-11 min-w-11 rounded-lg bg-blue-900 px-3 text-base font-bold text-white" : `${button} min-w-11 !text-base`}
                  onClick={() => apply({ platform: value })}>
                  {value}
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" disabled={busy} className={`${button} flex-1`} onClick={() => onEdit(open)}><Pencil size={16} aria-hidden="true" /> Editar todo</button>
              {onAnnounce && <button type="button" className={button} onClick={() => { setOpenId(null); onAnnounce(open); }} aria-label="Anunciar"><Volume2 size={16} aria-hidden="true" /></button>}
              <button type="button" disabled={busy} className={`${button} !text-red-700`} onClick={() => { setOpenId(null); onDelete(open); }} aria-label="Eliminar"><Trash2 size={16} aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
