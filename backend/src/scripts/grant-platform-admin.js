// Recuperación explícita: concede acceso de plataforma a un usuario activo y lo
// añade como owner de la organización por defecto.
// Uso (en el contenedor): node src/scripts/grant-platform-admin.js <usuario>
import { db } from "../db.js";
import { getDefaultOrganization, setMembership } from "../services/organizations.js";

const username = process.argv[2];
if (!username) {
  console.error("Uso: node src/scripts/grant-platform-admin.js <usuario>");
  process.exit(1);
}
const user = db.prepare("SELECT id, username, active FROM users WHERE username = ? COLLATE NOCASE").get(username);
if (!user || user.active !== 1) {
  console.error(`No existe un usuario activo llamado «${username}».`);
  process.exit(1);
}
db.prepare("UPDATE users SET is_platform_admin = 1, role = 'admin' WHERE id = ?").run(user.id);
const def = getDefaultOrganization();
if (def) setMembership(def.id, user.id, "owner");
console.log(`«${user.username}» es ahora administrador de plataforma y owner de «${def?.name}».`);
