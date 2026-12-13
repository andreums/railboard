import { useState, type FormEvent } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { usersApi } from "../lib/api";

/** /admin/reset?token=… — el usuario elige una contraseña nueva desde el enlace del correo. */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (password !== confirm) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    try {
      await usersApi.completeReset(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";

  return (
    <main className="mx-auto mt-16 max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="mb-4 text-lg font-bold text-slate-900">Restablecer contraseña</h1>
      {!token && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">El enlace no es válido.</p>}
      {token && done && (
        <div className="space-y-3">
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Contraseña actualizada.</p>
          <Link to="/admin" className="text-sm font-semibold text-blue-900 hover:underline">Ir al panel</Link>
        </div>
      )}
      {token && !done && (
        <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Nueva contraseña</span>
            <div className="relative">
              <input type={show ? "text" : "password"} className={`${input} pr-16`} value={password}
                onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show}
                aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800">
                {show ? "Ocultar" : "Ver"}
              </button>
            </div>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Repetir contraseña</span>
            <input type={show ? "text" : "password"} className={input} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required minLength={8} />
          </label>
          <button type="submit" disabled={busy}
            className="w-full rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
            {busy ? "Guardando…" : "Guardar contraseña"}
          </button>
        </form>
      )}
    </main>
  );
}
