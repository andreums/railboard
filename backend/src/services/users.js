import crypto from "crypto";
import { db } from "../db.js";

export const ROLES = ["admin", "viewer"];
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const MIN_PASSWORD = 8;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password, stored) {
  const [scheme, n, saltB64, hashB64] = String(stored || "").split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n), r: SCRYPT.r, p: SCRYPT.p,
  });
  return crypto.timingSafeEqual(actual, expected);
}

/** Valida datos de usuario. Devuelve un mensaje de error o null. */
export function validateUserInput({ username, password, role }, { requirePassword = true } = {}) {
  if (username !== undefined && !USERNAME_RE.test(String(username))) {
    return "El usuario debe tener 3-32 caracteres: letras, números, punto, guion o guion bajo.";
  }
  if (requirePassword || password !== undefined) {
    if (typeof password !== "string" || password.length < MIN_PASSWORD) {
      return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
    }
  }
  if (role !== undefined && !ROLES.includes(role)) return "Rol no válido.";
  return null;
}

const toPublic = (row) => row && ({
  id: row.id,
  username: row.username,
  role: row.role,
  active: row.active === 1,
  created_at: row.created_at,
});

export function listUsers() {
  return db.prepare("SELECT * FROM users ORDER BY username COLLATE NOCASE").all().map(toPublic);
}

export function getUser(id) {
  return toPublic(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

export function findUserRowByName(username) {
  return db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
}

export function countActiveAdmins(excludeId = null) {
  return db.prepare(
    "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id IS NOT ?"
  ).get(excludeId).n;
}

export function createUser({ username, password, role }) {
  const info = db.prepare(
    "INSERT INTO users (username, password_hash, role, active) VALUES (?, ?, ?, 1)"
  ).run(username, hashPassword(password), role);
  return getUser(info.lastInsertRowid);
}

/** Actualiza campos. Devuelve el usuario actualizado o null si no existe. */
export function updateUser(id, { role, active, password }) {
  const current = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!current) return null;
  db.prepare("UPDATE users SET role = ?, active = ?, password_hash = ? WHERE id = ?").run(
    role ?? current.role,
    active === undefined ? current.active : (active ? 1 : 0),
    password !== undefined ? hashPassword(password) : current.password_hash,
    id,
  );
  return getUser(id);
}

export function deleteUser(id) {
  return db.prepare("DELETE FROM users WHERE id = ?").run(id).changes > 0;
}

/**
 * Primer arranque: si no hay usuarios, crea «admin» con ADMIN_PASSWORD.
 * En desarrollo sin variable usa la contraseña de ejemplo «railboard».
 * Después, las contraseñas se gestionan desde el panel (Usuarios).
 */
export function ensureBootstrapAdmin() {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users").get();
  if (n > 0) return;
  const password = process.env.ADMIN_PASSWORD || "railboard";
  createUser({ username: "admin", password: password.length >= MIN_PASSWORD ? password : "railboard", role: "admin" });
}

// Caché de credenciales verificadas: scrypt cuesta ~50 ms por petición y el
// panel hace muchas. Se invalida al cambiar cualquier usuario.
const CACHE_TTL_MS = 60_000;
const credentialCache = new Map();

export function clearCredentialCache() {
  credentialCache.clear();
}

/** Devuelve el usuario (público) si las credenciales Basic son válidas y está activo. */
export function authenticateBasic(header) {
  if (!header || !header.startsWith("Basic ")) return null;
  const key = crypto.createHash("sha256").update(header).digest("hex");
  const hit = credentialCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.user;

  let decoded;
  try { decoded = Buffer.from(header.slice(6), "base64").toString("utf8"); } catch { return null; }
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  const row = findUserRowByName(decoded.slice(0, idx));
  if (!row || row.active !== 1) return null;
  if (!verifyPassword(decoded.slice(idx + 1), row.password_hash)) return null;

  const user = toPublic(row);
  credentialCache.set(key, { user, expires: Date.now() + CACHE_TTL_MS });
  return user;
}
