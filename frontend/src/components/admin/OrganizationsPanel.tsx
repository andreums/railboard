import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, Pencil, LogIn } from "lucide-react";
import { adminSession, orgsApi, usersApi, ORG_ROLE_LABEL, type OrgMember, type OrgRole, type Organization } from "../../lib/api";
import { confirmDialog, promptDialog } from "./dialogs";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";
const ROLES: OrgRole[] = ["owner", "admin", "editor", "viewer"];

/** Organizaciones de la plataforma (solo administradores de plataforma). */
export function OrganizationsPanel() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [mine, setMine] = useState<Set<number>>(new Set());
  const [meName, setMeName] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [list, session] = await Promise.all([orgsApi.list(), usersApi.session()]);
      setOrgs(list);
      setMine(new Set(session.memberships.map((m) => m.id)));
      setMeName(session.user.username);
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
    run(async () => { await orgsApi.create(name.trim()); setName(""); });
  };

  /** Un administrador de plataforma se añade como owner para poder elegir la organización y verla. */
  const joinAsOwner = (o: Organization) =>
    run(async () => {
      await orgsApi.addMember(o.id, { username: meName, role: "owner" });
      adminSession.setOrg(o.id);
      window.location.reload();
    });

  const rename = async (o: Organization) => {
    const values = await promptDialog({
      title: `Renombrar «${o.name}»`,
      confirmLabel: "Guardar",
      fields: [{ name: "name", label: "Nombre (3-80 caracteres)", defaultValue: o.name, required: true, maxLength: 80 }],
    });
    if (values?.name) run(() => orgsApi.rename(o.id, values.name));
  };

  const remove = async (o: Organization) => {
    const values = await promptDialog({
      title: `Eliminar «${o.name}»`,
      message: `Se borrarán sus trenes y displays. Escribe el nombre exacto para confirmar: ${o.name}`,
      confirmLabel: "Eliminar organización",
      fields: [{ name: "confirm", label: "Nombre de la organización", required: true, maxLength: 80 }],
    });
    if (!values) return;
    if (values.confirm !== o.name) { setError("El nombre no coincide: no se ha borrado nada."); return; }
    const ok = await confirmDialog({ title: "¿Confirmas el borrado?", message: "Esta acción no se puede deshacer.", confirmLabel: "Borrar", danger: true });
    if (ok) run(() => orgsApi.remove(o.id, values.confirm));
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="mb-2 text-lg font-bold text-slate-900">Organizaciones</h2>
        <p className="text-sm text-slate-500">Cada organización tiene sus propios trenes, displays y miembros.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-4 font-semibold">Nombre</th>
              <th className="py-2 pr-4 font-semibold">Miembros</th>
              <th className="py-2 pr-4 font-semibold">Trenes</th>
              <th className="py-2 pr-4 font-semibold">Displays</th>
              <th className="py-2 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orgs.map((o) => (
              <tr key={o.id}>
                <td className="py-3 pr-4 font-medium text-slate-900">
                  {o.name}{o.is_default && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">por defecto</span>}
                </td>
                <td className="py-3 pr-4">{o.member_count ?? 0}</td>
                <td className="py-3 pr-4">{o.train_count ?? 0}</td>
                <td className="py-3 pr-4">{o.display_count ?? 0}</td>
                <td className="py-3 text-right">
                  <div className="inline-flex gap-2">
                    {!mine.has(o.id) && (
                      <button type="button" disabled={busy || !meName} onClick={() => joinAsOwner(o)}
                        title="Te añade como owner y cambia a esta organización"
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-60">
                        <LogIn size={14} aria-hidden="true" /> Unirme
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => rename(o)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                      <Pencil size={14} aria-hidden="true" /> Renombrar
                    </button>
                    <button type="button" disabled={busy || o.is_default} onClick={() => remove(o)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
                      <Trash2 size={14} aria-hidden="true" /> Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={create} className="grid gap-4 md:grid-cols-3 md:items-end">
        <label className="block md:col-span-2">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Nueva organización</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={80} />
        </label>
        <button type="submit" disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
          <Plus size={16} aria-hidden="true" /> Crear organización
        </button>
      </form>
    </section>
  );
}

/** Miembros de la organización activa (owner y admin). */
export function MembersPanel() {
  const orgId = adminSession.org();
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ username: string; password: string; role: OrgRole }>({ username: "", password: "", role: "viewer" });

  const load = async () => {
    if (orgId == null) return;
    try {
      setMembers(await orgsApi.members(orgId));
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  };
  useEffect(() => { load(); }, [orgId]);

  if (orgId == null) {
    return <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No perteneces a ninguna organización.</p>;
  }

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

  const add = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await orgsApi.addMember(orgId, {
        username: form.username.trim(),
        // La contraseña solo hace falta si el usuario aún no existe.
        ...(form.password ? { password: form.password } : {}),
        role: form.role,
      });
      setForm({ username: "", password: "", role: "viewer" });
    });
  };

  const remove = async (m: OrgMember) => {
    const ok = await confirmDialog({
      title: `Quitar a ${m.username}`,
      message: "Dejará de ver y gestionar los datos de esta organización.",
      confirmLabel: "Quitar",
      danger: true,
    });
    if (ok) run(() => orgsApi.removeMember(orgId, m.id));
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="mb-2 text-lg font-bold text-slate-900">Miembros de la organización</h2>
        <p className="text-sm text-slate-500">
          Owner: todo. Administrador: gestiona displays y miembros (no owners). Editor: trenes y configuración de displays. Solo lectura: ver.
        </p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-4 font-semibold">Usuario</th>
              <th className="py-2 pr-4 font-semibold">Rol</th>
              <th className="py-2 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((m) => (
              <tr key={m.id}>
                <td className="py-3 pr-4 font-medium text-slate-900">{m.username}{!m.active && <span className="ml-2 text-xs text-slate-400">(desactivado)</span>}</td>
                <td className="py-3 pr-4">
                  <select aria-label={`Rol de ${m.username}`} value={m.role} disabled={busy}
                    onChange={(e) => run(() => orgsApi.setMemberRole(orgId, m.id, e.target.value as OrgRole))}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm disabled:opacity-60">
                    {ROLES.map((r) => <option key={r} value={r}>{ORG_ROLE_LABEL[r]}</option>)}
                  </select>
                </td>
                <td className="py-3 text-right">
                  <button type="button" disabled={busy} onClick={() => remove(m)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
                    <Trash2 size={14} aria-hidden="true" /> Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={add} className="grid gap-4 md:grid-cols-4 md:items-end">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Usuario</span>
          <input className={inputClass} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required minLength={3} maxLength={32} autoComplete="off" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Contraseña (solo usuarios nuevos)</span>
          <input type="password" className={inputClass} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" minLength={8} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Rol</span>
          <select className={inputClass} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as OrgRole })}>
            {ROLES.map((r) => <option key={r} value={r}>{ORG_ROLE_LABEL[r]}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
          <Plus size={16} aria-hidden="true" /> Añadir miembro
        </button>
      </form>
    </section>
  );
}
