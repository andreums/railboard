import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { usersApi, type AdminRole, type AdminUser } from "../../lib/api";
import { confirmDialog, promptDialog } from "./dialogs";

const ROLE_LABEL: Record<AdminRole, string> = {
  admin: "Administrador",
  viewer: "Solo lectura",
};

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Alta, roles, activación, contraseñas y borrado de usuarios del panel. */
export default function UsersPanel() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [me, setMe] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ username: string; password: string; role: AdminRole }>({
    username: "", password: "", role: "viewer",
  });

  const load = async () => {
    try {
      const [list, self] = await Promise.all([usersApi.list(), usersApi.me()]);
      setUsers(list);
      setMe(self);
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
      await usersApi.create({ ...form, username: form.username.trim() });
      setForm({ username: "", password: "", role: "viewer" });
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

  const remove = async (u: AdminUser) => {
    const ok = await confirmDialog({
      title: `Eliminar a ${u.username}`,
      message: "El usuario dejará de poder entrar al panel. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (ok) run(() => usersApi.remove(u.id));
  };

  const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Usuarios del panel</h2>
        <p className="mb-4 text-sm text-slate-500">
          Los administradores pueden modificar todo y gestionar usuarios. Los usuarios de solo lectura pueden ver el panel pero no guardar cambios.
        </p>

        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-semibold">Usuario</th>
                <th className="py-2 pr-4 font-semibold">Rol</th>
                <th className="py-2 pr-4 font-semibold">Estado</th>
                <th className="py-2 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isMe = me?.id === u.id;
                return (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {u.username}{isMe && <span className="ml-2 text-xs text-slate-400">(tú)</span>}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        aria-label={`Rol de ${u.username}`}
                        value={u.role}
                        disabled={busy || isMe}
                        onChange={(e) => run(() => usersApi.update(u.id, { role: e.target.value as AdminRole }))}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm disabled:opacity-60"
                      >
                        {(Object.keys(ROLE_LABEL) as AdminRole[]).map((r) => (
                          <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                        ))}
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
        <form onSubmit={create} className="grid gap-4 md:grid-cols-4 md:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Usuario</span>
            <input
              className={inputClass}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              autoComplete="off"
              required
              minLength={3}
              maxLength={32}
              pattern="[A-Za-z0-9._\-]{3,32}"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Contraseña</span>
            <input
              type="password"
              className={inputClass}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Rol</span>
            <select
              className={inputClass}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as AdminRole })}
            >
              {(Object.keys(ROLE_LABEL) as AdminRole[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABEL[r]}</option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
          >
            Crear usuario
          </button>
        </form>
      </section>
    </div>
  );
}
