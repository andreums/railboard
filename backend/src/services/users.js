import crypto from "crypto";
import { db } from "../db.js";
import { getDefaultOrganization, setMembership } from "./organizations.js";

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
export function validateUserInput({ username, password }, { requirePassword = true } = {}) {
  if (username !== undefined && !USERNAME_RE.test(String(username))) {
    return "El usuario debe tener 3-32 caracteres: letras, números, punto, guion o guion bajo.";
  }
  if (requirePassword || password !== undefined) {
    if (typeof password !== "string" || password.length < MIN_PASSWORD) {
      return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
    }
  }
  return null;
}

const toPublic = (row) => row && ({
  id: row.id,
  username: row.username,
  is_platform_admin: row.is_platform_admin === 1,
  active: row.active === 1,
  email: row.email ?? null,
  last_login_at: row.last_login_at ?? null,
  created_at: row.created_at,
});

export function listUsers() {
  const orgs = db.prepare(`
    SELECT m.user_id, o.id, o.name, m.role
    FROM organization_members m JOIN organizations o ON o.id = m.organization_id
    ORDER BY o.name COLLATE NOCASE
  `).all();
  const byUser = new Map();
  for (const o of orgs) {
    if (!byUser.has(o.user_id)) byUser.set(o.user_id, []);
    byUser.get(o.user_id).push({ id: o.id, name: o.name, role: o.role });
  }
  return db.prepare("SELECT * FROM users ORDER BY username COLLATE NOCASE").all()
    .map((row) => ({ ...toPublic(row), organizations: byUser.get(row.id) ?? [] }));
}

export function getUser(id) {
  return toPublic(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

export function findUserRowByName(username) {
  return db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
}

export function countActivePlatformAdmins(excludeId = null) {
  return db.prepare(
    "SELECT COUNT(*) AS n FROM users WHERE is_platform_admin = 1 AND active = 1 AND id IS NOT ?"
  ).get(excludeId).n;
}

/** Crea un usuario. El campo `role` heredado se mantiene como espejo del rol de plataforma. */
export function createUser({ username, password, isPlatformAdmin = false }) {
  const info = db.prepare(
    "INSERT INTO users (username, password_hash, role, active, is_platform_admin) VALUES (?, ?, ?, 1, ?)"
  ).run(username, hashPassword(password), isPlatformAdmin ? "admin" : "viewer", isPlatformAdmin ? 1 : 0);
  return getUser(info.lastInsertRowid);
}

/** Actualiza campos. Devuelve el usuario actualizado o null si no existe. */
export function updateUser(id, { active, password, isPlatformAdmin, username }) {
  const current = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!current) return null;
  const platform = isPlatformAdmin === undefined ? current.is_platform_admin : (isPlatformAdmin ? 1 : 0);
  db.prepare("UPDATE users SET username = ?, active = ?, password_hash = ?, is_platform_admin = ?, role = ? WHERE id = ?").run(
    username === undefined ? current.username : username,
    active === undefined ? current.active : (active ? 1 : 0),
    password !== undefined ? hashPassword(password) : current.password_hash,
    platform,
    platform ? "admin" : "viewer",
    id,
  );
  return getUser(id);
}

export function deleteUser(id) {
  return db.prepare("DELETE FROM users WHERE id = ?").run(id).changes > 0;
}

/**
 * Primer arranque: si no hay usuarios, crea «admin» con ADMIN_PASSWORD (o
 * «railboard» en desarrollo), como administrador de plataforma y owner de la
 * organización por defecto. Así nunca queda una instalación sin acceso.
 */
export function ensureBootstrapAdmin() {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users").get();
  if (n > 0) return;
  const password = process.env.ADMIN_PASSWORD || "railboard";
  const user = createUser({
    username: "admin",
    password: password.length >= MIN_PASSWORD ? password : "railboard",
    isPlatformAdmin: true,
  });
  const def = getDefaultOrganization();
  if (def) setMembership(def.id, user.id, "owner");
}

// Caché de contraseñas verificadas (scrypt cuesta ~50 ms). Solo guarda el id
// del usuario; el usuario, su estado y sus membresías se leen en cada petición.
const CACHE_TTL_MS = 60_000;
const credentialCache = new Map();

export function clearCredentialCache() {
  credentialCache.clear();
}

// Intentos fallidos por IP y usuario: tras LOGIN_MAX_FAILURES en LOGIN_WINDOW_MS
// se rechazan las peticiones de esa pareja hasta que caduque la ventana.
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 10;
const MAX_TRACKED = 10_000;
const failures = new Map();

export function loginBlocked(key, max = LOGIN_MAX_FAILURES) {
  const f = failures.get(key);
  if (!f) return false;
  if (Date.now() - f.first > LOGIN_WINDOW_MS) { failures.delete(key); return false; }
  return f.count >= max;
}

export function recordLoginFailure(key) {
  if (failures.size >= MAX_TRACKED) failures.clear(); // evita crecer sin límite bajo ataque
  const now = Date.now();
  const f = failures.get(key);
  if (!f || now - f.first > LOGIN_WINDOW_MS) failures.set(key, { count: 1, first: now });
  else f.count += 1;
}

export function clearLoginFailures(key) {
  failures.delete(key);
}

/** Usuario (en minúsculas) de una cabecera Basic, sin validar la contraseña. */
export function usernameFromBasic(header) {
  if (!header || !header.startsWith("Basic ")) return "";
  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const idx = decoded.indexOf(":");
    return (idx < 0 ? decoded : decoded.slice(0, idx)).toLowerCase();
  } catch { return ""; }
}

/** Devuelve el usuario activo si las credenciales Basic son válidas. */
export function authenticateBasic(header) {
  if (!header || !header.startsWith("Basic ")) return null;
  const key = crypto.createHash("sha256").update(header).digest("hex");
  const hit = credentialCache.get(key);
  if (hit && hit.expires > Date.now()) return getUser(hit.userId)?.active ? getUser(hit.userId) : null;

  let decoded;
  try { decoded = Buffer.from(header.slice(6), "base64").toString("utf8"); } catch { return null; }
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  const row = findUserRowByName(decoded.slice(0, idx));
  if (!row || row.active !== 1) return null;
  if (!verifyPassword(decoded.slice(idx + 1), row.password_hash)) return null;

  credentialCache.set(key, { userId: row.id, expires: Date.now() + CACHE_TTL_MS });
  // Solo en verificaciones reales (no en aciertos de caché): como mucho una escritura por minuto y credencial.
  db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
  return toPublic({ ...row, last_login_at: new Date().toISOString() });
}

// ----- correo y restablecimiento de contraseña -----
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RESET_TTL_MS = 60 * 60_000;

/** Normaliza y valida un correo. Devuelve { value } o { error }. Vacío = sin correo. */
export function normalizeEmail(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return { value: null };
  const value = String(raw).trim().toLowerCase();
  if (value.length > 254 || !EMAIL_RE.test(value)) return { error: "El correo no es válido." };
  return { value };
}

/** Usuario activo con correo a partir de su nombre o su correo (para «olvidé mi contraseña»). */
export function findUserForReset(identifier) {
  const value = String(identifier ?? "").trim();
  if (!value || value.length > 254) return null;
  return db.prepare(
    "SELECT id, username, email, active FROM users WHERE (username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE) AND active = 1 AND email IS NOT NULL LIMIT 1"
  ).get(value, value) ?? null;
}

export function setUserEmail(id, email) {
  db.prepare("UPDATE users SET email = ? WHERE id = ?").run(email, id);
}

export function getUserEmailRow(id) {
  return db.prepare("SELECT id, username, email, active FROM users WHERE id = ?").get(id);
}

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

/** Crea un token de un solo uso (válido 1 hora) y devuelve el token en claro. Invalida los anteriores. */
export function createPasswordReset(userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(userId);
  db.prepare("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)")
    .run(userId, sha256(token), new Date(Date.now() + RESET_TTL_MS).toISOString());
  return token;
}

/** Cambia la contraseña con un token válido. Devuelve true si se aplicó. */
export function consumePasswordReset(token, password) {
  const row = db.prepare(
    "SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?"
  ).get(sha256(String(token)), new Date().toISOString());
  if (!row) return false;
  db.transaction(() => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), row.user_id);
    db.prepare("UPDATE password_resets SET used_at = ? WHERE user_id = ?").run(new Date().toISOString(), row.user_id);
  })();
  clearCredentialCache();
  return true;
}
