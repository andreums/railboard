/**
 * Logos de producto generados (el que va junto al número de tren).
 *
 * Diseño propio de RailBoard, no copia ningún logotipo comercial: pastilla con
 * el color de la familia de servicio, el código en grande a la izquierda y el
 * nombre del servicio en dos líneas a la derecha. Proporción 265:80, la misma
 * caja que usa el panel para todos los logos de producto.
 *
 * Solo se aplica a tipos sin logo o con un logo generado por RailBoard; un
 * logo subido por el usuario nunca se sustituye.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { trainTypes } from "../db.js";
import { getAllRoutes } from "./routeService.js";
import { badgeStyleOf, badgeSvgForType, routeForType } from "./typeIcons.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.resolve(__dirname, "../../uploads");

/** Familias de servicio: color propio y rótulo en dos líneas. */
export const FAMILIES = {
  highSpeed: { color: "#4C1D95", lines: ["Alta", "Velocidad"] },
  longDistance: { color: "#0F766E", lines: ["Larga", "Distancia"] },
  midDistance: { color: "#B45309", lines: ["Media", "Distancia"] },
  regionalExpress: { color: "#C2410C", lines: ["Regional", "Exprés"] },
  regional: { color: "#7E22CE", lines: ["Regional", ""] },
  commuter: { color: "#9F1239", lines: ["Cercanías", ""] },
  rodalies: { color: "#BE123C", lines: ["Rodalies", ""] },
  tram: { color: "#0369A1", lines: ["Tranvía", ""] },
  other: { color: "#334155", lines: ["Servicio", "ferroviario"] },
};

/** Clasifica un tipo de tren en su familia de servicio. */
export function familyOf({ code = "", name = "" } = {}) {
  const c = String(code).toUpperCase().trim();
  const n = String(name).toLowerCase();
  if (/^(AVE|AVLO|IRYO|OUIGO|INOUI|EMD)$/.test(c) || n.includes("alta velocidad") || n.includes("euromed")) return "highSpeed";
  if (c === "AVANT" || n.includes("avant")) return "highSpeed";
  if (/^(ALVIA|IC|INTERCITY|LD|TRENHOTEL|ESTRELLA|DIURNO|EXPRESO|TALGO|TER|ELECTROTREN|RAPIDO)$/.test(c) || n.includes("intercity") || n.includes("larga distancia")) return "longDistance";
  if (n.includes("regional exprés") || n.includes("regional expres")) return "regionalExpress";
  if (n.includes("rodalies") || /^R[1-8][NS]?$/.test(c)) return "rodalies";
  if (n.includes("tranv") || n.includes("trambah") || /(^|-)T\d/.test(c)) return "tram";
  if (n.includes("cercan") || /(^|-)C-?\d/.test(c)) return "commuter";
  if (/^(MD|ER\d*|REX)$/.test(c) || n.includes("media distancia")) return "midDistance";
  if (/^(REG|RT\d*|R\d{2}|OMNIBUS|FERROBUS|SEMIDIRECTO|TRANVIA)$/.test(c) || n.includes("regional") || n.includes("ómnibus") || n.includes("ferrobús") || n.includes("semidirecto")) return "regional";
  return "other";
}

/** Código visible: sin el prefijo de núcleo ("MA-C4A" → "C4A"). */
export function displayCode(code = "") {
  const c = String(code).toUpperCase().trim();
  const m = c.match(/^[A-Z]{2}-(.+)$/);
  return (m ? m[1] : c) || "?";
}

/** Segunda línea para cercanías/rodalies: el núcleo sacado del nombre ("Cercanías Madrid C-1" → "Madrid"). */
function regionFromName(name = "") {
  const m = String(name).match(/(?:Cercanías|Rodalies)\s+(.+?)(?:\s+[A-Z]{1,2}-?\d+[A-Za-z]?)?$/);
  return m ? m[1].trim() : "";
}

const escapeXml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function productLogoSvg(type) {
  const family = FAMILIES[familyOf(type)];
  const code = displayCode(type.code);
  let [line1, line2] = family.lines;
  if ((familyOf(type) === "commuter" || familyOf(type) === "rodalies") && !line2) {
    line2 = regionFromName(type.name);
  }

  // Bloque del código: ancho según su longitud; el resto, para el rótulo.
  const codeSize = code.length > 4 ? 30 : code.length > 3 ? 34 : 40;
  const codeWidth = Math.min(130, Math.max(70, 26 + code.length * codeSize * 0.62));
  const textX = codeWidth + 14;
  const textWidth = 265 - textX - 12;
  const fit = (s, size) => (s.length * size * 0.55 > textWidth ? ` textLength="${textWidth}" lengthAdjust="spacingAndGlyphs"` : "");
  const label = line2
    ? `<text x="${textX}" y="34" font-size="22" font-weight="600" fill="#ffffff"${fit(line1, 22)}>${escapeXml(line1)}</text>
  <text x="${textX}" y="60" font-size="22" font-weight="600" fill="#ffffff" fill-opacity="0.85"${fit(line2, 22)}>${escapeXml(line2)}</text>`
    : `<text x="${textX}" y="40" dominant-baseline="central" font-size="24" font-weight="700" fill="#ffffff"${fit(line1, 24)}>${escapeXml(line1)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 265 80" role="img" aria-label="${escapeXml(`${code} ${line1} ${line2}`.trim())}" font-family="Inter, Arial, sans-serif">
  <rect width="265" height="80" rx="12" fill="${family.color}"/>
  <text x="${codeWidth / 2 + 6}" y="40" dominant-baseline="central" text-anchor="middle" font-size="${codeSize}" font-weight="800" letter-spacing="-0.5" fill="#ffffff">${escapeXml(code)}</text>
  <line x1="${codeWidth + 2}" y1="16" x2="${codeWidth + 2}" y2="64" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2"/>
  ${label}
</svg>
`;
}

const slugify = (value) =>
  String(value || "tipo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "tipo";

/**
 * SVG de producto para un tipo. Cercanías (fuera de Catalunya) y Rodalies usan
 * el mismo distintivo de línea, con su color; el resto, la pastilla de familia.
 */
export function productSvgForType(type, route = null) {
  return badgeStyleOf(type, route) === "generic" ? productLogoSvg(type) : badgeSvgForType(type, route);
}

export function writeProductLogo(type, route = null) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `product-${slugify(type.code)}.svg`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), productSvgForType(type, route));
  return `/uploads/${filename}`;
}

/** ¿Logo generado por RailBoard (y por tanto sustituible)? Los subidos llevan nombre con marca de tiempo. */
const isGeneratedLogo = (url) => /^\/uploads\/(product-|tgn-product-)/.test(String(url || ""));

/**
 * Asigna logo de producto a los tipos sin logo y renueva los generados.
 * Devuelve cuántos ha escrito.
 */
export function ensureProductLogos() {
  let routes = [];
  try {
    routes = getAllRoutes();
  } catch {
    routes = [];
  }
  let written = 0;
  for (const type of trainTypes.list()) {
    // "" = quitado a propósito desde el admin: no se regenera.
    if (type.logo_url === "") continue;
    if (type.logo_url && !isGeneratedLogo(type.logo_url)) continue;
    trainTypes.update(type.id, { logo_url: writeProductLogo(type, routeForType(type, routes)) });
    written++;
  }
  return written;
}
