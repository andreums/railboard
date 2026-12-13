import { db } from "../db.js";

export const ORG_ROLES = ["owner", "admin", "editor", "viewer"];
const RANK = { viewer: 1, editor: 2, admin: 3, owner: 4 };
export const DEFAULT_ORG_NAME = "Por defecto";
const NAME_MIN = 3;
const NAME_MAX = 80;

/** true si `role` alcanza al menos `min` (viewer < editor < admin < owner). */
export const roleAtLeast = (role, min) => (RANK[role] || 0) >= RANK[min];

export function validateOrgName(name) {
  const n = String(name ?? "").trim();
  if (n.length < NAME_MIN || n.length > NAME_MAX) return `El nombre debe tener entre ${NAME_MIN} y ${NAME_MAX} caracteres.`;
  return null;
}

export function getOrganization(id) {
  return db.prepare("SELECT * FROM organizations WHERE id = ?").get(id) || null;
}

export function findOrganizationByName(name) {
  return db.prepare("SELECT * FROM organizations WHERE name = ? COLLATE NOCASE").get(String(name).trim()) || null;
}

export function getDefaultOrganization() {
  return db.prepare("SELECT * FROM organizations WHERE is_default = 1 ORDER BY id LIMIT 1").get() || null;
}

/** Organización con conteos, para el panel de plataforma. */
export function listOrganizations() {
  return db.prepare(`
    SELECT o.*,
      (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id) AS member_count,
      (SELECT COUNT(*) FROM trains t WHERE t.organization_id = o.id) AS train_count,
      (SELECT COUNT(*) FROM stations s WHERE s.organization_id = o.id) AS display_count
    FROM organizations o
    ORDER BY o.name COLLATE NOCASE
  `).all().map((o) => ({ ...o, is_default: o.is_default === 1 }));
}

/** Organizaciones en las que un usuario tiene membresía, con su rol. */
export function listMembershipsForUser(userId) {
  return db.prepare(`
    SELECT o.id, o.name, o.is_default, m.role
    FROM organization_members m JOIN organizations o ON o.id = m.organization_id
    WHERE m.user_id = ?
    ORDER BY o.name COLLATE NOCASE
  `).all(userId).map((o) => ({ ...o, is_default: o.is_default === 1 }));
}

export function getMembership(organizationId, userId) {
  return db.prepare("SELECT role FROM organization_members WHERE organization_id = ? AND user_id = ?")
    .get(organizationId, userId)?.role ?? null;
}

export function listMembers(organizationId) {
  return db.prepare(`
    SELECT u.id, u.username, u.active, m.role
    FROM organization_members m JOIN users u ON u.id = m.user_id
    WHERE m.organization_id = ?
    ORDER BY u.username COLLATE NOCASE
  `).all(organizationId).map((m) => ({ ...m, active: m.active === 1 }));
}

export function countOwners(organizationId, excludeUserId = null) {
  return db.prepare(`
    SELECT COUNT(*) AS n FROM organization_members m JOIN users u ON u.id = m.user_id
    WHERE m.organization_id = ? AND m.role = 'owner' AND u.active = 1 AND m.user_id IS NOT ?
  `).get(organizationId, excludeUserId).n;
}

export function setMembership(organizationId, userId, role) {
  db.prepare(`
    INSERT INTO organization_members (organization_id, user_id, role) VALUES (?, ?, ?)
    ON CONFLICT(organization_id, user_id) DO UPDATE SET role = excluded.role
  `).run(organizationId, userId, role);
}

export function removeMembership(organizationId, userId) {
  return db.prepare("DELETE FROM organization_members WHERE organization_id = ? AND user_id = ?")
    .run(organizationId, userId).changes > 0;
}

export function createOrganization(name) {
  const info = db.prepare("INSERT INTO organizations (name, is_default) VALUES (?, 0)").run(String(name).trim());
  return getOrganization(info.lastInsertRowid);
}

export function renameOrganization(id, name) {
  db.prepare("UPDATE organizations SET name = ? WHERE id = ?").run(String(name).trim(), id);
  return getOrganization(id);
}

/**
 * Borra una organización con sus trenes y displays. Lanza `OrgError` si es la
 * organización por defecto o si algún display tiene paradas de servicio (RESTRICT).
 */
export class OrgError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function deleteOrganization(id) {
  const org = getOrganization(id);
  if (!org) throw new OrgError(404, "Organización no encontrada.");
  if (org.is_default) throw new OrgError(409, "La organización por defecto no se puede borrar.");
  try {
    db.transaction(() => {
      db.prepare("DELETE FROM trains WHERE organization_id = ?").run(id);
      db.prepare("DELETE FROM stations WHERE organization_id = ?").run(id);
      db.prepare("DELETE FROM organizations WHERE id = ?").run(id);
    })();
  } catch (e) {
    if (String(e.message).includes("FOREIGN KEY")) {
      throw new OrgError(409, "Alguno de sus displays tiene paradas de servicio asociadas. Elimínalas antes.");
    }
    throw e;
  }
}

/**
 * Arranque: garantiza la organización por defecto, asigna a ella los trenes y
 * displays sin propietario (datos de seeds o de instalaciones antiguas) y
 * asegura que exista al menos un administrador de plataforma activo.
 */
export function ensureOrganizationData() {
  let def = getDefaultOrganization();
  if (!def) {
    db.prepare("INSERT INTO organizations (name, is_default) VALUES (?, 1)").run(DEFAULT_ORG_NAME);
    def = getDefaultOrganization();
  }
  db.prepare("UPDATE trains SET organization_id = ? WHERE organization_id IS NULL").run(def.id);
  db.prepare("UPDATE stations SET organization_id = ? WHERE organization_id IS NULL").run(def.id);

  // No se promociona a nadie automáticamente: sin administrador de plataforma
  // activo se avisa y la recuperación es una acción explícita del operador.
  const hasPlatformAdmin = db.prepare(
    "SELECT 1 FROM users WHERE is_platform_admin = 1 AND active = 1 LIMIT 1"
  ).get();
  if (!hasPlatformAdmin) {
    console.warn("[seguridad] No hay ningún administrador de plataforma activo. Recupéralo con: node src/scripts/grant-platform-admin.js <usuario>");
  }
}
