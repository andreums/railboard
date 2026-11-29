/**
 * Icono pequeño de línea (el que va delante del destino en el panel, p. ej. "R15").
 *
 * Todo tipo de tren debe tenerlo. Si no se ha subido ninguno, se genera un SVG
 * propio en uno de tres estilos, siempre con el color de la línea:
 *  - Cercanías (fuera de Catalunya): pastilla redondeada con una "C" circular
 *    abierta, un guion y el número de línea ("C-7").
 *  - Rodalies de Catalunya (R1…R17, RG1, RL4, RT1…): cuadrado con el código.
 *  - Resto: rectángulo con el código.
 * Son dibujos propios hechos con primitivas SVG; no reutilizan trazados ni
 * tipografías de ningún logotipo comercial.
 * Un icono subido por el usuario siempre tiene prioridad y nunca se sustituye.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { trainTypes } from "../db.js";
import { getAllRoutes } from "./routeService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.resolve(__dirname, "../../uploads");

const slugify = (value) =>
  String(value || "tipo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "tipo";

const escapeXml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const safeColor = (color) =>
  /^#[0-9a-f]{3,8}$/i.test(String(color || "").trim()) ? String(color).trim() : "#2E4DA7";

/** Código visible: sin el prefijo de núcleo ("MA-C4A" → "C4A"). */
const visibleCode = (code) => {
  const c = String(code || "").trim().toUpperCase();
  const m = c.match(/^[A-Z]{2}-(.+)$/);
  return m ? m[1] : c;
};

/** Estilo genérico: el código en blanco sobre un rectángulo del color del tipo. */
export function lineBadgeSvg(code, color) {
  const label = String(code || "").trim().toUpperCase() || "?";
  const width = Math.max(120, 40 + label.length * 34);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" role="img" aria-label="${escapeXml(label)}">
  <rect width="${width}" height="100" rx="8" fill="${safeColor(color)}"/>
  <text x="${width / 2}" y="52" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="56" font-weight="700" fill="#ffffff">${escapeXml(label)}</text>
</svg>
`;
}

/**
 * Estilo Cercanías: pastilla con "C" circular abierta + guion + número.
 * Si el código no sigue el patrón C<n> (p. ej. "CIVIS"), se escribe tal cual.
 */
export function cercaniasBadgeSvg(code, color) {
  const fill = safeColor(color);
  const label = visibleCode(code) || "?";
  const m = label.match(/^C-?(\d+[A-Z]?)$/);
  if (!m) {
    const width = Math.max(183, 60 + label.length * 40);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" role="img" aria-label="${escapeXml(label)}">
  <rect width="${width}" height="100" rx="50" fill="${fill}"/>
  <text x="${width / 2}" y="53" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="56" font-weight="800" fill="#ffffff">${escapeXml(label)}</text>
</svg>
`;
  }
  // "4A" → "4a": la letra de ramal va en minúscula, como en los planos.
  const number = m[1].replace(/([A-Z])$/, (l) => l.toLowerCase());
  const width = Math.max(183, 118 + number.length * 42 + 34);
  // "C": anillo de radio 24 abierto a la derecha (de -40° a 40°).
  const r = 24;
  const cx = 50;
  const cy = 50;
  const a = (40 * Math.PI) / 180;
  const x1 = (cx + r * Math.cos(a)).toFixed(2);
  const y1 = (cy - r * Math.sin(a)).toFixed(2);
  const y2 = (cy + r * Math.sin(a)).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" role="img" aria-label="C-${escapeXml(number)}">
  <rect width="${width}" height="100" rx="50" fill="${fill}"/>
  <path d="M${x1} ${y1}A${r} ${r} 0 1 0 ${x1} ${y2}" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="butt"/>
  <rect x="82" y="44" width="26" height="12" fill="#ffffff"/>
  <text x="114" y="53" dominant-baseline="central" font-family="Inter, Arial, sans-serif" font-size="70" font-weight="800" fill="#ffffff">${escapeXml(number)}</text>
</svg>
`;
}

/** Estilo Rodalies: cuadrado del color de la línea con el código en blanco. */
export function rodaliesBadgeSvg(code, color) {
  const label = visibleCode(code) || "?";
  // R2 Nord / R2 Sud: "R2" grande y el ramal en pequeño debajo, como en el plano.
  const branch = label.match(/^(R\d+)([NS])$/);
  if (branch) {
    const word = branch[2] === "N" ? "Nord" : "Sud";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="${escapeXml(`${branch[1]} ${word}`)}">
  <rect width="100" height="100" fill="${safeColor(color)}"/>
  <text x="50" y="42" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="58" font-weight="800" letter-spacing="-1" fill="#ffffff">${escapeXml(branch[1])}</text>
  <text x="50" y="82" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="700" fill="#ffffff">${word}</text>
</svg>
`;
  }
  const width = label.length <= 3 ? 100 : 30 + label.length * 26;
  const size = label.length <= 2 ? 66 : 48;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" role="img" aria-label="${escapeXml(label)}">
  <rect width="${width}" height="100" fill="${safeColor(color)}"/>
  <text x="${width / 2}" y="53" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="${size}" font-weight="800" letter-spacing="-1" fill="#ffffff">${escapeXml(label)}</text>
</svg>
`;
}

/** Ruta del dataset que define este tipo (por código o por typeCode). */
function routeForType(type, routes) {
  const code = String(type.code || "").toUpperCase();
  return (
    routes.find((r) => String(r.code).toUpperCase() === code) ||
    routes.find((r) => String(r.typeCode || "").toUpperCase() === code) ||
    null
  );
}

/** "cercanias" | "rodalies" | "generic" */
export function badgeStyleOf(type, route = null) {
  const code = visibleCode(type.code);
  const network = String(route?.network || "");
  const name = String(type.name || "").toLowerCase();
  if (/^rodalies de catalunya/i.test(network) || /^R(G|L|T)?\d+[NS]?$/.test(code) || name.includes("rodalies")) {
    return "rodalies";
  }
  // Cercanías: el nombre lo dice, o la red es de cercanías y el código es C<n>.
  // Así un "Media Distancia ER02" de la red "Cercanías / Media Distancia" no entra.
  if (name.includes("cercan") || (/^cercan/i.test(network) && /^C/.test(code))) {
    // Los tranvías (Trambahía T-1) mantienen el estilo genérico.
    return /^T-?\d/.test(code) ? "generic" : "cercanias";
  }
  return "generic";
}

/** SVG del icono de línea para un tipo, con el color de su línea en el dataset. */
export function badgeSvgForType(type, route = null) {
  const color = route?.color || type.color;
  const style = badgeStyleOf(type, route);
  if (style === "cercanias") return cercaniasBadgeSvg(type.code, color);
  if (style === "rodalies") return rodaliesBadgeSvg(type.code, color);
  return lineBadgeSvg(type.code, color);
}

function writeSvg(code, svg) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `line-${slugify(code)}.svg`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), svg);
  return `/uploads/${filename}`;
}

/** Escribe el icono de línea generado para un tipo (estilo y color de su línea). */
export function writeTypeIcon(type, routes = null) {
  let list = routes;
  if (!list) {
    try {
      list = getAllRoutes();
    } catch {
      list = [];
    }
  }
  return writeSvg(type.code, badgeSvgForType(type, routeForType(type, list)));
}

/** Escribe el icono de línea genérico y devuelve su URL pública. */
export function writeLineBadge(code, color) {
  return writeSvg(code, lineBadgeSvg(code, color));
}

/** ¿Icono generado por RailBoard (y por tanto sustituible)? */
export const isGeneratedLineIcon = (url) => /^\/uploads\/(line-|tgn-line-)/.test(String(url || ""));

/**
 * Asigna icono de línea a los tipos sin icono y renueva los generados con el
 * estilo y el color de su línea. Devuelve cuántos ha escrito.
 */
export function ensureTypeIcons() {
  let routes = [];
  try {
    routes = getAllRoutes();
  } catch {
    routes = [];
  }
  let written = 0;
  for (const type of trainTypes.list()) {
    // "" = quitado a propósito desde el admin: no se regenera.
    if (type.destination_icon_url === "") continue;
    if (type.destination_icon_url && !isGeneratedLineIcon(type.destination_icon_url)) continue;
    const url = writeSvg(type.code, badgeSvgForType(type, routeForType(type, routes)));
    if (url !== type.destination_icon_url) trainTypes.update(type.id, { destination_icon_url: url });
    written++;
  }
  return written;
}

export { routeForType };
