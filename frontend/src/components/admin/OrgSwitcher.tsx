import { useEffect, useState } from "react";
import { adminSession, usersApi, type Organization, type OrgRole } from "../../lib/api";

/** Selector de la organización activa. Cambiarla recarga el panel con los datos de esa organización. */
export default function OrgSwitcher() {
  const [memberships, setMemberships] = useState<Organization[]>([]);
  const current = adminSession.org();

  useEffect(() => {
    usersApi.session().then((s) => {
      setMemberships(s.memberships);
      // Si no hay organización activa o ya no es accesible, se elige la primera disponible.
      if (!s.memberships.some((m) => m.id === current)) adminSession.setOrg(s.memberships[0]?.id ?? null);
    }).catch(() => { /* el panel mostrará el error de sesión */ });
  }, []);

  if (memberships.length === 0) return null;

  return (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      <span className="hidden md:inline">Organización</span>
      <select
        aria-label="Organización activa"
        value={current ?? ""}
        onChange={(e) => {
          adminSession.setOrg(Number(e.target.value));
          window.location.reload();
        }}
        className="max-w-[12rem] truncate rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900"
      >
        {memberships.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </label>
  );
}

/** Rol del usuario en la organización activa (null si no se conoce todavía). */
export function useActiveOrgRole(): OrgRole | null {
  const [role, setRole] = useState<OrgRole | null>(null);
  useEffect(() => {
    const orgId = adminSession.org();
    usersApi.session()
      .then((s) => setRole(s.memberships.find((m) => m.id === orgId)?.role ?? null))
      .catch(() => setRole(null));
  }, []);
  return role;
}
