import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Diálogos del panel (sustituyen a window.confirm / prompt / alert).
 *
 *   if (!(await confirmDialog({ title: "¿Eliminar tren?", danger: true }))) return;
 *   const values = await promptDialog({ title: "Nuevo display", fields: [...] });
 *
 * Son accesibles (role="alertdialog"/"dialog", foco inicial, Escape para
 * cancelar) y siguen el sistema de diseño. <DialogHost/> los pinta; lo monta
 * AdminShell, así que funcionan en cualquier página del panel.
 */

type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acción destructiva: botón rojo. */
  danger?: boolean;
  /** Solo informativo: un único botón. */
  notice?: boolean;
};

export type PromptField = {
  name: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  maxLength?: number;
  /** Sugerencias al escribir (datalist); el valor sigue siendo libre. */
  suggestions?: string[];
  /** Campo de contraseña: no muestra el texto ni sugiere valores. */
  secret?: boolean;
};

type PromptOptions = {
  title: string;
  message?: string;
  fields: PromptField[];
  confirmLabel?: string;
};

type DialogRequest =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (values: Record<string, string> | null) => void };

let enqueue: ((req: DialogRequest) => void) | null = null;

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Sin host montado (no debería ocurrir en el panel): mejor no ejecutar la acción.
    if (!enqueue) return resolve(false);
    enqueue({ kind: "confirm", options, resolve });
  });
}

/** Aviso informativo con un solo botón (sustituye a window.alert). */
export function noticeDialog(title: string, message?: string): Promise<void> {
  return confirmDialog({ title, message, notice: true, confirmLabel: "Entendido" }).then(() => undefined);
}

export function promptDialog(options: PromptOptions): Promise<Record<string, string> | null> {
  return new Promise((resolve) => {
    if (!enqueue) return resolve(null);
    enqueue({ kind: "prompt", options, resolve });
  });
}

export function DialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([]);

  useEffect(() => {
    enqueue = (req) => setQueue((q) => [...q, req]);
    return () => { enqueue = null; };
  }, []);

  const current = queue[0];
  const close = () => setQueue((q) => q.slice(1));
  if (!current) return null;

  return current.kind === "confirm" ? (
    <ConfirmView
      key={queue.length}
      options={current.options}
      onDone={(ok) => { current.resolve(ok); close(); }}
    />
  ) : (
    <PromptView
      key={queue.length}
      options={current.options}
      onDone={(values) => { current.resolve(values); close(); }}
    />
  );
}

function useEscape(onEscape: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onEscape(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
}

const overlay = "fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4";
const panel = "w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl";
const secondaryBtn = "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50";

function ConfirmView({ options, onDone }: { options: ConfirmOptions; onDone: (ok: boolean) => void }) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEscape(() => onDone(false));
  // En acciones destructivas el foco empieza en "Cancelar" para evitar un Enter accidental.
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { (options.notice ? confirmRef : cancelRef).current?.focus(); }, []);

  return (
    <div className={overlay}>
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={options.message ? descId : undefined} className={panel}>
        <div className="flex items-start gap-3">
          {options.danger && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
              <AlertTriangle size={18} aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-900">{options.title}</h2>
            {options.message && <p id={descId} className="mt-1 text-sm text-slate-600">{options.message}</p>}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          {!options.notice && (
            <button ref={cancelRef} type="button" onClick={() => onDone(false)} className={secondaryBtn}>
              {options.cancelLabel || "Cancelar"}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onDone(true)}
            className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm ${
              options.danger ? "bg-red-600 hover:bg-red-700" : "bg-blue-900 hover:bg-blue-800"
            }`}
          >
            {options.confirmLabel || (options.danger ? "Eliminar" : "Aceptar")}
          </button>
        </div>
      </div>
    </div>
  );
}

function PromptView({ options, onDone }: { options: PromptOptions; onDone: (values: Record<string, string> | null) => void }) {
  const titleId = useId();
  const baseId = useId();
  const [values, setValues] = useState<Record<string, string>>(
    () => Object.fromEntries(options.fields.map((f) => [f.name, f.defaultValue ?? ""])),
  );
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const firstRef = useRef<HTMLInputElement>(null);
  useEscape(() => onDone(null));
  useEffect(() => { firstRef.current?.focus(); firstRef.current?.select(); }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const missing = options.fields.find((f) => f.required && !values[f.name]?.trim());
    if (missing) {
      setError(`${missing.label} es obligatorio.`);
      return;
    }
    onDone(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])));
  };

  return (
    <div className={overlay}>
      <form role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit} className={panel}>
        <h2 id={titleId} className="text-base font-semibold text-slate-900">{options.title}</h2>
        {options.message && <p className="mt-1 text-sm text-slate-600">{options.message}</p>}
        <div className="mt-4 space-y-3">
          {options.fields.map((field, i) => (
            <div key={field.name}>
              <label htmlFor={`${baseId}-${field.name}`} className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                {field.label}
              </label>
              <div className="relative">
              <input
                ref={i === 0 ? firstRef : undefined}
                id={`${baseId}-${field.name}`}
                type={field.secret && !revealed[field.name] ? "password" : "text"}
                autoComplete={field.secret ? "new-password" : undefined}
                value={values[field.name]}
                maxLength={field.maxLength}
                list={field.suggestions?.length && !field.secret ? `${baseId}-${field.name}-list` : undefined}
                onChange={(e) => setValues((v) => ({ ...v, [field.name]: e.target.value }))}
                className={`w-full rounded-lg border border-slate-200 bg-white py-2 pl-3 text-sm text-slate-900 focus:border-blue-900 focus:outline-none ${field.secret ? "pr-16" : "pr-3"}`}
              />
              {field.secret && (
                <button
                  type="button"
                  onClick={() => setRevealed((r) => ({ ...r, [field.name]: !r[field.name] }))}
                  aria-pressed={!!revealed[field.name]}
                  aria-label={revealed[field.name] ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  {revealed[field.name] ? "Ocultar" : "Ver"}
                </button>
              )}
              </div>
              {field.suggestions?.length ? (
                <datalist id={`${baseId}-${field.name}-list`}>
                  {field.suggestions.map((s) => <option key={s} value={s} />)}
                </datalist>
              ) : null}
            </div>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => onDone(null)} className={secondaryBtn}>Cancelar</button>
          <button type="submit" className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800">
            {options.confirmLabel || "Aceptar"}
          </button>
        </div>
      </form>
    </div>
  );
}
