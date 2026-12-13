import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { AUTH_REQUIRED_EVENT, adminSession, usersApi, verifyAdminCredentials } from "../../lib/api";
import { adminRootClass, useAdminTheme } from "./AdminShell";

/**
 * Acceso al panel de administración. Muestra un formulario de contraseña si no
 * hay sesión o si el servidor rechaza las credenciales (401). Tras entrar, el
 * contenido se vuelve a montar para cargar los datos con la sesión nueva.
 */
export default function AdminAuthGate({ children }: { children: ReactNode }) {
  const { dark } = useAdminTheme();
  const [authed, setAuthed] = useState<boolean>(() => Boolean(adminSession.token()));
  const [session, setSession] = useState(0);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [forgotErr, setForgotErr] = useState<string | null>(null);

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault();
    setForgotErr(null);
    setForgotMsg(null);
    if (!identifier.trim()) return setForgotErr("Indica tu usuario o tu correo.");
    setChecking(true);
    try {
      setForgotMsg(await usersApi.requestReset(identifier.trim()));
    } catch (err) {
      setForgotErr(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const onAuthRequired = () => setAuthed(false);
    window.addEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
  }, []);

  useEffect(() => {
    if (!authed) document.getElementById("admin-username")?.focus();
  }, [authed]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Introduce usuario y contraseña.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      if (await verifyAdminCredentials(username.trim(), password)) {
        adminSession.save(username.trim(), password);
        // Organización activa: la primera a la que pertenece el usuario.
        const session = await usersApi.session();
        adminSession.setOrg(session.memberships[0]?.id ?? null);
        setPassword("");
        setSession((n) => n + 1);
        setAuthed(true);
      } else {
        setError("Usuario o contraseña incorrectos.");
      }
    } catch {
      setError("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      setChecking(false);
    }
  };

  if (authed) return <div key={session} className="contents">{children}</div>;

  if (forgot) {
    return (
      <div className={`${adminRootClass(dark)} min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4`}>
        <form onSubmit={submitForgot} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Restablecer contraseña</h1>
          <p className="mb-4 mt-1 text-sm text-slate-500">Te enviaremos un enlace al correo de tu cuenta.</p>
          <label htmlFor="forgot-id" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Usuario o correo
          </label>
          <input id="forgot-id" type="text" autoComplete="username" value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" />
          {forgotErr && <p role="alert" className="mt-2 text-sm text-red-700">{forgotErr}</p>}
          {forgotMsg && <p role="status" className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{forgotMsg}</p>}
          <button type="submit" disabled={checking}
            className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
            {checking ? "Enviando…" : "Enviar enlace"}
          </button>
          <button type="button" onClick={() => { setForgot(false); setForgotMsg(null); setForgotErr(null); }}
            className="mt-3 w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-800">
            Volver
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`${adminRootClass(dark)} min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4`}>
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        aria-labelledby="admin-login-title"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-900 text-white">
            <Lock size={18} aria-hidden="true" />
          </div>
          <div>
            <h1 id="admin-login-title" className="text-lg font-bold text-slate-900">RailBoard · Administración</h1>
            <p className="text-sm text-slate-500">Introduce tu usuario y contraseña.</p>
          </div>
        </div>

        <label htmlFor="admin-username" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Usuario
        </label>
        <input
          id="admin-username"
          type="text"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="mb-4 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
        />
        <label htmlFor="admin-password" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Contraseña
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "admin-login-error" : undefined}
          className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none ${
            error ? "border-red-300 focus:border-red-500" : "border-slate-200 focus:border-blue-900"
          }`}
        />
        {error && (
          <p id="admin-login-error" role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={checking}
          className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
        >
          {checking ? "Comprobando…" : "Entrar"}
        </button>
        <button type="button" onClick={() => setForgot(true)}
          className="mt-3 w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-800">
          ¿Has olvidado tu contraseña?
        </button>
      </form>
    </div>
  );
}
