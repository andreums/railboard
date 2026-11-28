/**
 * Logos de operador generados.
 *
 * Todo operador debe tener logo. Si no se ha subido ninguno, se genera un SVG
 * propio y genérico (nombre en blanco sobre una pastilla de color, proporción
 * 265:80 como el resto de logos de producto). No reproduce logotipos oficiales.
 * Un logo subido por el usuario siempre tiene prioridad.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { operators } from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

/** Colores para operadores conocidos; el resto se deriva del nombre. */
const KNOWN_COLORS = {
  renfe: "#7C1D2E",
  avlo: "#5B1FB8",
  iryo: "#B3123B",
  ouigo: "#D9278C",
  sncf: "#2E3A87",
  fgc: "#E2652E",
  euskotren: "#1F7A4D",
};

const slugify = (name) =>
  String(name || "operador")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "operador";

/** Color estable a partir del nombre (tono por hash, saturación/luz legibles con texto blanco). */
export function colorForOperator(name) {
  const key = slugify(name);
  if (KNOWN_COLORS[key]) return KNOWN_COLORS[key];
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 55% 38%)`;
}

const escapeXml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function operatorLogoSvg(name) {
  const label = String(name || "").trim().toUpperCase() || "OPERADOR";
  const fontSize = label.length > 10 ? 30 : label.length > 6 ? 38 : 46;
  const fit = label.length > 12 ? ` textLength="235" lengthAdjust="spacingAndGlyphs"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 265 80" role="img" aria-label="${escapeXml(label)}">
  <rect width="265" height="80" rx="10" fill="${colorForOperator(name)}"/>
  <text x="132.5" y="40" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="1" fill="#ffffff"${fit}>${escapeXml(label)}</text>
</svg>
`;
}

/** Escribe el SVG del operador en uploads y devuelve su URL pública. */
export function writeOperatorLogo(name) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `operator-${slugify(name)}.svg`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), operatorLogoSvg(name));
  return `/uploads/${filename}`;
}

/** Asigna logo generado a todos los operadores que no tienen. Devuelve cuántos ha completado. */
export function ensureOperatorLogos() {
  let filled = 0;
  for (const op of operators.list()) {
    if (op.logo_url) continue;
    operators.update(op.id, { logo_url: writeOperatorLogo(op.name) });
    filled++;
  }
  return filled;
}
