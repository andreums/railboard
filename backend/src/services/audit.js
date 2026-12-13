import { db } from "../db.js";

/** Registra una acción administrativa. Nunca guarda contraseñas ni hashes. */
export function audit(req, action, { organizationId = null, target = null, detail = null } = {}) {
  db.prepare(
    "INSERT INTO audit_log (actor_id, actor, organization_id, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    req.user?.id ?? null,
    req.user?.username ?? null,
    organizationId,
    action,
    target,
    detail ? JSON.stringify(detail) : null,
  );
}

export function listAudit(limit = 200) {
  return db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?").all(Math.min(Number(limit) || 200, 1000));
}
