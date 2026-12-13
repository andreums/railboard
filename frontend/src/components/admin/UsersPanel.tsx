import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Mail, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { usersApi, ORG_ROLE_LABEL, type AdminUser, type SessionInfo } from "../../lib/api";
import { confirmDialog, promptDialog } from "./dialogs";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const formatLogin = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "Nunca";

/** Usuarios de la plataforma: alta, acceso de plataforma, activación, contraseñas y borrado. */
export default function UsersPanel() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [me, setMe] = useState<SessionInfo["user"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [platformFilter, setPlatformFilter] = useState<"all" | "yes" | "no">("all");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ username: "", password: "", email: "", isPlatformAdmin: false, sendInvite: false });
  const [showNewPassword, setShowNewPassword] = useState(false);

  const load = async () => {
    try {
      const [list, session] = await Promise.all([usersApi.list(), usersApi.session()]);
      setUsers(list);
      setMe(session.user);
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const email = form.email.trim() || undefined;
      const created = await usersApi.create({ ...form, username: form.username.trim(), email, sendInvite: Boolean(email) && form.sendInvite });
      setNotice(
        created.invite === "sent" ? `Usuario creado e invitación enviada a ${email}.`
        : created.invite === "failed" ? "Usuario creado, pero no se pudo enviar la invitación. Revisa la configuración SMTP."
        : "Usuario creado.",
      );
      setForm({ username: "", password: "", email: "", isPlatformAdmin: false, sendInvite: false });
    });
  };

  const resetPassword = async (u: AdminUser) => {
    const values = await promptDialog({
      title: `Nueva contraseña para ${u.username}`,
      confirmLabel: "Cambiar contraseña",
      fields: [{ name: "password", label: "Contraseña (mín. 8 caracteres)", required: true, maxLength: 200, secret: true }],
    });
    if (!values?.password) return;
    run(() => usersApi.update(u.id, { password: values.password }));
  };

  const rename = async (u: AdminUser) => {
    const values = await promptDialog({
      title: `Renombrar a ${u.username}`,
      message: "Tendrá que entrar con el nombre nuevo. Su contraseña no cambia.",
      confirmLabel: "Renombrar",
      fields: [{ name: "username", label: "Nuevo usuario (3-32 caracteres)", defaultValue: u.username, required: true, maxLength: 32 }],
    });
    const next = values?.username.trim();
    if (!next || next === u.username) return;
    run(() => usersApi.update(u.id, { username: next }));
  };

  const needle = query.trim().toLowerCase();
  const visible = users.filter((u) => {
    if (statusFilter === "active" && !u.active) return false;
    if (statusFilter === "inactive" && u.active) return false;
    if (platformFilter === "yes" && !u.is_platform_admin) return false;
    if (platformFilter === "no" && u.is_platform_admin) return false;
    if (!needle) return true;
    return u.username.toLowerCase().includes(needle)
      || (u.email ?? "").toLowerCase().includes(needle)
      || (u.organizations ?? []).some((o) => o.name.toLowerCase().includes(needle));
  });

  const editEmail = async (u: AdminUser) => {
    const values = await promptDialog({
      title: `Correo de ${u.username}`,
      message: "Se usa para enviar el enlace de restablecimiento. Déjalo vacío para quitarlo.",
      confirmLabel: "Guardar",
      fields: [{ name: "email", label: "Correo", defaultValue: u.email ?? "", maxLength: 254 }],
    });
    if (values === null) return;
    run(() => usersApi.update(u.id, { email: values.email.trim() || null }));
  };

  const sendReset = async (u: AdminUser) => {
    const ok = await confirmDialog({
      title: `Enviar restablecimiento a ${u.username}`,
      message: `Se enviará un enlace de un solo uso (válido 1 hora) a ${u.email}.`,
      confirmLabel: "Enviar",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await usersApi.sendReset(u.id);
      setNotice(`Enlace enviado a ${res.email}.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u: AdminUser) => {
    const ok = await confirmDialog({
      title: `Eliminar a ${u.username}`,
      message: "El usuario dejará de poder entrar y se quitará de todas sus organizaciones. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (ok) run(() => usersApi.remove(u.id));
  };

  const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-bold text-slate-900">Usuarios</h2>
        <p className="mb-4 text-sm text-slate-500">
          Los administradores de plataforma gestionan organizaciones y el catálogo común. El acceso a los trenes y displays de cada organización se asigna en la sección «Miembros».
        </p>

        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[14rem] flex-1">
            <Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por usuario, correo u organización"
              aria-label="Buscar usuarios"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" />
          </div>
          <select aria-label="Filtrar por estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm">
            <option value="all">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Desactivados</option>
          </select>
          <select aria-label="Filtrar por acceso de plataforma" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value as typeof platformFilter)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm">
            <option value="all">Todos los accesos</option>
            <option value="yes">Administradores de plataforma</option>
            <option value="no">Sin acceso de plataforma</option>
          </select>
          <span className="text-xs text-slate-500">{visible.length} de {users.length}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-semibold">Usuario</th>
                <th className="py-2 pr-4 font-semibold">Correo</th>
                <th className="py-2 pr-4 font-semibold">Organizaciones</th>
                <th className="py-2 pr-4 font-semibold">Último acceso</th>
                <th className="py-2 pr-4 font-semibold">Plataforma</th>
                <th className="py-2 pr-4 font-semibold">Estado</th>
                <th className="py-2 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-slate-500">Ningún usuario coincide con el filtro.</td></tr>
              )}
              {visible.map((u) => {
                const isMe = me?.id === u.id;
                return (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {u.username}{isMe && <span className="ml-2 text-xs text-slate-400">(tú)</span>}
                    </td>
                    <td className="py-3 pr-4">
                      <button type="button" onClick={() => editEmail(u)} disabled={busy}
                        className="text-left text-sm text-slate-700 hover:underline disabled:opacity-60">
                        {u.email ?? <span className="text-slate-400">Sin correo</span>}
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      {(u.organizations ?? []).length === 0 ? (
                        <span className="text-slate-400">Ninguna</span>
                      ) : (
                        <ul className="flex flex-wrap gap-1">
                          {(u.organizations ?? []).map((o) => (
                            <li key={o.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                              {o.name} · {ORG_ROLE_LABEL[o.role]}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-slate-600">{formatLogin(u.last_login_at)}</td>
                    <td className="py-3 pr-4">
                      <select
                        aria-label={`Acceso de plataforma de ${u.username}`}
                        value={u.is_platform_admin ? "yes" : "no"}
                        disabled={busy || isMe}
                        onChange={(e) => run(() => usersApi.update(u.id, { isPlatformAdmin: e.target.value === "yes" }))}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm disabled:opacity-60"
                      >
                        <option value="yes">Administrador de plataforma</option>
                        <option value="no">Sin acceso de plataforma</option>
                      </select>
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        disabled={busy || isMe}
                        onClick={() => run(() => usersApi.update(u.id, { active: !u.active }))}
                        className={`rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-60 ${
                          u.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {u.active ? "Activo" : "Desactivado"}
                      </button>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => rename(u)}
                          disabled={busy || isMe}
                          title={isMe ? "No puedes renombrarte a ti mismo" : "Cambiar el nombre de usuario"}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Pencil size={14} aria-hidden="true" /> Renombrar
                        </button>
                        <button
                          type="button"
                          onClick={() => sendReset(u)}
                          disabled={busy || !u.email || !u.active}
                          title={!u.email ? "Añade un correo primero" : "Enviar enlace de restablecimiento"}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Mail size={14} aria-hidden="true" /> Restablecer
                        </button>
                        <button
                          type="button"
                          onClick={() => resetPassword(u)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <KeyRound size={14} aria-hidden="true" /> Contraseña
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(u)}
                          disabled={busy || isMe}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
          <Plus size={16} aria-hidden="true" /> Nuevo usuario
        </h3>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-5 md:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Usuario</span>
            <input className={inputClass} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}
              autoComplete="off" required minLength={3} maxLength={32} pattern="[A-Za-z0-9._\-]{3,32}" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Contraseña</span>
            <div className="relative">
              <input type={showNewPassword ? "text" : "password"} className={`${inputClass} pr-16`} value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                autoComplete="new-password" required minLength={8} />
              <button type="button" onClick={() => setShowNewPassword((v) => !v)} aria-pressed={showNewPassword}
                aria-label={showNewPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800">
                {showNewPassword ? "Ocultar" : "Ver"}
              </button>
            </div>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Correo (opcional)</span>
            <input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              autoComplete="off" maxLength={254} />
            <span className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" aria-label="Enviar invitación por correo" checked={form.sendInvite} disabled={!form.email.trim()}
                onChange={(e) => setForm({ ...form, sendInvite: e.target.checked })} />
              <span>Enviar invitación por correo</span>
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Acceso</span>
            <select className={inputClass} value={form.isPlatformAdmin ? "yes" : "no"}
              onChange={(e) => setForm({ ...form, isPlatformAdmin: e.target.value === "yes" })}>
              <option value="no">Sin acceso de plataforma</option>
              <option value="yes">Administrador de plataforma</option>
            </select>
          </label>
          <button type="submit" disabled={busy}
            className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
            Crear usuario
          </button>
        </form>
      </section>
    </div>
  );
}
