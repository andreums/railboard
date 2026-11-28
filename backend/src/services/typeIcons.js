/**
 * Icono pequeño de línea (el que va delante del destino en el panel, p. ej. "R15").
 *
 * Todo tipo de tren debe tenerlo. Si no se ha subido ninguno, se genera un SVG
 * propio: el código en blanco sobre el color del tipo. El ancho crece con la
 * longitud del código para que "C-1" y "AM-C1" se lean igual de bien.
 * Un icono subido por el usuario siempre tiene prioridad.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { trainTypes } from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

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

export function lineBadgeSvg(code, color) {
  const label = String(code || "").trim().toUpperCase() || "?";
  const width = Math.max(120, 40 + label.length * 34);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" role="img" aria-label="${escapeXml(label)}">
  <rect width="${width}" height="100" rx="8" fill="${safeColor(color)}"/>
  <text x="${width / 2}" y="52" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="56" font-weight="700" fill="#ffffff">${escapeXml(label)}</text>
</svg>
`;
}

/** Escribe el icono de línea y devuelve su URL pública. */
export function writeLineBadge(code, color) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `line-${slugify(code)}.svg`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), lineBadgeSvg(code, color));
  return `/uploads/${filename}`;
}

/** Asigna icono de línea a todos los tipos que no tienen. Devuelve cuántos ha completado. */
export function ensureTypeIcons() {
  let filled = 0;
  for (const type of trainTypes.list()) {
    if (type.destination_icon_url) continue;
    trainTypes.update(type.id, { destination_icon_url: writeLineBadge(type.code, type.color) });
    filled++;
  }
  return filled;
}
