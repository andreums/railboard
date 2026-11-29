/**
 * Piezas para filtrar y revisar catálogos del admin (tipos de tren, operadores).
 */
import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { fileUrl } from "../../lib/api";
import { LOGO_ORIGIN_LABEL, logoOrigin, type LogoOrigin } from "../../lib/catalogFilters";

const ORIGINS: LogoOrigin[] = ["none", "generated", "imported", "uploaded", "external"];

const ORIGIN_TONE: Record<LogoOrigin, string> = {
  none: "border-amber-200 bg-amber-50 text-amber-800",
  generated: "border-slate-200 bg-slate-50 text-slate-600",
  imported: "border-emerald-200 bg-emerald-50 text-emerald-800",
  uploaded: "border-blue-200 bg-blue-50 text-blue-800",
  external: "border-violet-200 bg-violet-50 text-violet-800",
};

export function OriginTag({ url }: { url: string | null | undefined }) {
  const origin = logoOrigin(url);
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${ORIGIN_TONE[origin]}`}>
      {LOGO_ORIGIN_LABEL[origin]}
    </span>
  );
}

/** Vista previa sobre fondo de panel (oscuro), como se verá en pantalla. */
export function LogoPreview({ url, alt, label, wide = false, actions }: { url: string | null | undefined; alt: string; label: string; wide?: boolean; actions?: ReactNode }) {
  return (
    <figure className="flex flex-col items-start gap-1">
      <div
        className={`flex items-center justify-center rounded-md bg-[#0f2140] p-1.5 ${wide ? "h-12 w-32" : "h-12 w-20"}`}
        title={url || "Sin imagen"}
      >
        {url ? (
          <img src={fileUrl(url)!} alt={alt} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[11px] text-slate-400">—</span>
        )}
      </div>
      <figcaption className="flex items-center gap-1 text-[11px] text-slate-500">
        {label} <OriginTag url={url} />
      </figcaption>
      {actions && <div className="flex gap-2 text-[11px]">{actions}</div>}
    </figure>
  );
}

type Option = { value: string; label: string };

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Option[] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-blue-900 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Botones "Quitar" / "Restaurar" bajo una vista previa. */
export function LogoActions({ url, busy, onRemove, onRestore }: { url: string | null | undefined; busy: boolean; onRemove: () => void; onRestore: () => void }) {
  const origin = logoOrigin(url);
  return (
    <>
      {origin !== "none" && (
        <button type="button" disabled={busy} onClick={onRemove} className="font-medium text-red-700 hover:underline disabled:opacity-50">
          Quitar
        </button>
      )}
      {origin !== "generated" && (
        <button type="button" disabled={busy} onClick={onRestore} className="font-medium text-blue-900 hover:underline disabled:opacity-50">
          Restaurar
        </button>
      )}
    </>
  );
}

export const originOptions = (allLabel: string): Option[] => [
  { value: "", label: allLabel },
  ...ORIGINS.map((o) => ({ value: o, label: LOGO_ORIGIN_LABEL[o] })),
];

export function CatalogFilterBar({
  query,
  onQuery,
  placeholder,
  selects,
  shown,
  total,
  onClear,
}: {
  query: string;
  onQuery: (v: string) => void;
  placeholder: string;
  selects: { label: string; value: string; onChange: (v: string) => void; options: Option[] }[];
  shown: number;
  total: number;
  onClear: () => void;
}) {
  const active = query !== "" || selects.some((s) => s.value !== "");
  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Buscar
          <span className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-blue-900 focus:outline-none"
            />
          </span>
        </label>
        {selects.map((s) => (
          <Select key={s.label} {...s} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span aria-live="polite">
          {shown === total ? `${total} en total` : `${shown} de ${total}`}
        </span>
        {active && (
          <button type="button" onClick={onClear} className="inline-flex items-center gap-1 font-medium text-blue-900 hover:underline">
            <X size={12} aria-hidden="true" /> Quitar filtros
          </button>
        )}
      </div>
    </div>
  );
}
