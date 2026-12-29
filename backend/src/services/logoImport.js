/**
 * Importador de paquetes de logos (.zip).
 *
 * Estructura del paquete (manifest.json es opcional):
 *
 *   types/<CÓDIGO>.<ext>       logo de producto del tipo de tren   (types/R15.png)
 *   lines/<CÓDIGO>.<ext>       icono pequeño de línea (destino)    (lines/MA-C1.svg)
 *   operators/<Nombre>.<ext>   logo de operador                    (operators/Renfe.png)
 *   stations/<Nombre>.<ext>    logo de estación (solo existentes)  (stations/Tarragona.png)
 *   places/<Nombre>.<ext>      logo de destino                     (places/Aeropuerto.svg)
 *   icons/<Nombre>.<ext>       icono de la biblioteca de iconos    (icons/Avión.svg)
 *
 *   manifest.json: {
 *     "types":     { "R15": { "logo": "files/x.png", "destination_icon": "files/y.svg" } },
 *     "operators": { "Renfe": "files/renfe.png" },
 *     "stations":  { "Tarragona": "stations/Tarragona.png" },
 *     "places":    { "Aeropuerto": "places/Aeropuerto.svg" },
 *     "icons":     { "Avión": "icons/Avión.svg" }
 *   }
 *
 * Formatos: PNG, JPEG, GIF, WebP (comprobados por su contenido) y SVG saneado.
 * Los archivos se guardan en uploads/ con nombre generado por el servidor (nunca
 * se usan las rutas del zip). Los tipos, operadores, destinos e iconos que no existan
 * se crean; las estaciones solo reciben el logo si ya existen (con ese nombre).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import AdmZip from "adm-zip";
import { fileTypeFromBuffer } from "file-type";
import { trainTypes, operators, stations, places, trainIcons } from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Configurable para los tests (por defecto, la carpeta uploads/ del backend)
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.resolve(__dirname, "../../uploads");

export const LIMITS = {
  zipBytes: 25 * 1024 * 1024,
  entries: 600,
  entryBytes: 3 * 1024 * 1024,
  totalBytes: 80 * 1024 * 1024,
};

const RASTER = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** SVG aceptable: es un <svg> y no contiene nada ejecutable ni recursos externos. */
export function isSafeSvg(text) {
  const t = String(text);
  if (!/^\s*(<\?xml[^>]*>\s*)?(<!--(?:[^-]|-(?!->))*-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(t)) return false;
  if (/<script|<foreignObject|<iframe|<embed|<object|<!ENTITY/i.test(t)) return false;
  if (/\son[a-z]+\s*=/i.test(t)) return false;
  if (/javascript:|vbscript:/i.test(t)) return false;
  // Solo referencias internas (#id) o imágenes incrustadas (data:image/…)
  const hrefs = t.match(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi) || [];
  for (const h of hrefs) {
    const v = h.replace(/^[^=]*=\s*["']|["']$/g, "");
    if (!(v.startsWith("#") || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v))) return false;
  }
  if (/url\(\s*["']?(?!#|data:image\/)/i.test(t)) return false;
  return true;
}

/** Devuelve la extensión segura del contenido o null si no es una imagen admitida. */
async function detectImage(buffer) {
  const type = await fileTypeFromBuffer(buffer);
  if (type && RASTER.has(type.mime)) return type.ext === "jpg" ? "jpg" : type.ext;
  if (!type || type.mime === "application/xml") {
    const text = buffer.toString("utf8");
    if (isSafeSvg(text)) return "svg";
  }
  return null;
}

const slugify = (value) =>
  String(value || "logo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "logo";

function saveImport(kind, key, ext, buffer) {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const filename = `import-${kind}-${slugify(key)}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
  return `/uploads/${filename}`;
}

const stem = (entryName) => path.basename(entryName).replace(/\.[^.]+$/, "");

/**
 * Importa un paquete. Devuelve un informe con lo aplicado y lo omitido.
 * @param {Buffer} zipBuffer
 */
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const MAX_DEFINITIONS = 1000;

/** Crea los tipos de tren y operadores del paquete que todavía no existen. */
function createMissingDefinitions(definitions, report) {
  const types = Array.isArray(definitions?.types) ? definitions.types.slice(0, MAX_DEFINITIONS) : [];
  const ops = Array.isArray(definitions?.operators) ? definitions.operators.slice(0, MAX_DEFINITIONS) : [];
  const haveTypes = new Set(trainTypes.list().map((t) => t.code.toLowerCase()));
  const haveOps = new Set(operators.list().map((o) => o.name.toLowerCase()));

  for (const t of types) {
    const code = String(t?.code ?? "").trim();
    const name = String(t?.name ?? "").trim() || code;
    if (!code || code.length > 40 || name.length > 120) {
      report.skipped.push({ file: `tipo ${JSON.stringify(t?.code ?? "")}`, reason: "Código o nombre no válido" });
      continue;
    }
    if (haveTypes.has(code.toLowerCase())) continue;
    const color = HEX_COLOR.test(String(t?.color ?? "")) ? String(t.color) : undefined;
    trainTypes.create({ code, name, color });
    haveTypes.add(code.toLowerCase());
    report.created.types.push(code);
  }
  for (const raw of ops) {
    const name = String(raw ?? "").trim();
    if (!name || name.length > 120) {
      report.skipped.push({ file: `operador ${JSON.stringify(raw)}`, reason: "Nombre no válido" });
      continue;
    }
    if (haveOps.has(name.toLowerCase())) continue;
    operators.create({ name });
    haveOps.add(name.toLowerCase());
    report.created.operators.push(name);
  }
}

export async function importLogoPackage(zipBuffer) {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0) throw new Error("Paquete vacío");
  if (zipBuffer.length > LIMITS.zipBytes) throw new Error("El paquete supera el tamaño máximo (25 MB)");

  let zip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    throw new Error("El archivo no es un .zip válido");
  }
  const entries = zip.getEntries().filter((e) => !e.isDirectory && !e.entryName.startsWith("__MACOSX/") && !path.basename(e.entryName).startsWith("."));
  if (entries.length > LIMITS.entries) throw new Error(`Demasiados archivos en el paquete (máximo ${LIMITS.entries})`);
  let total = 0;
  for (const e of entries) {
    const size = e.header.size;
    if (size > LIMITS.entryBytes) throw new Error(`"${e.entryName}" supera 3 MB`);
    total += size;
  }
  if (total > LIMITS.totalBytes) throw new Error("El contenido descomprimido es demasiado grande");

  const byName = new Map(entries.map((e) => [e.entryName.replace(/^\.?\//, ""), e]));
  const report = { types: [], lines: [], operators: [], stations: [], places: [], icons: [], created: { types: [], operators: [], places: [], icons: [] }, skipped: [] };

  // Peticiones: { kind: "types"|"lines"|"operators", key, entryName }
  const requests = [];
  const manifestEntry = byName.get("manifest.json");
  let definitions = null;
  if (manifestEntry) {
    let manifest;
    try {
      manifest = JSON.parse(manifestEntry.getData().toString("utf8"));
    } catch {
      throw new Error("manifest.json no es JSON válido");
    }
    definitions = manifest?.definitions ?? null;
    for (const [code, spec] of Object.entries(manifest?.types || {})) {
      if (spec?.logo) requests.push({ kind: "types", key: code, entryName: String(spec.logo) });
      if (spec?.destination_icon) requests.push({ kind: "lines", key: code, entryName: String(spec.destination_icon) });
    }
    for (const kind of ["operators", "stations", "places", "icons"]) {
      for (const [name, file] of Object.entries(manifest?.[kind] || {})) {
        requests.push({ kind, key: name, entryName: String(file) });
      }
    }
  }
  for (const [name] of byName) {
    const m = name.match(/^(types|lines|operators|stations|places|icons)\/([^/]+)$/);
    if (m) requests.push({ kind: m[1], key: stem(m[2]), entryName: name });
  }

  // Definiciones (paquetes exportados por RailBoard): se crean los tipos y operadores que no existan.
  // Los que ya existen no se tocan (ni nombre ni color).
  if (definitions) createMissingDefinitions(definitions, report);

  const typeList = trainTypes.list();
  const opList = operators.list();
  const findType = (code) => typeList.find((t) => t.code.toLowerCase() === String(code).toLowerCase());
  const findOperator = (name) => opList.find((o) => o.name.toLowerCase() === String(name).toLowerCase());
  const findByName = (list, name) => list.find((x) => String(x.name).toLowerCase() === String(name).toLowerCase());
  const stationList = stations.list();
  const findStations = (name) => stationList.filter((s) => String(s.name).toLowerCase() === String(name).toLowerCase());
  const done = new Set();

  for (const req of requests) {
    const id = `${req.kind}:${req.key.toLowerCase()}`;
    if (done.has(id)) continue; // el manifest manda sobre la convención
    const entry = byName.get(req.entryName.replace(/^\.?\//, ""));
    if (!entry) {
      report.skipped.push({ file: req.entryName, reason: "No está en el paquete" });
      continue;
    }
    const key = String(req.key).trim();
    if (["stations", "places", "icons"].includes(req.kind) && (!key || key.length > 120)) {
      report.skipped.push({ file: req.entryName, reason: "Nombre no válido" });
      continue;
    }
    const target =
      req.kind === "operators" ? findOperator(key)
        : req.kind === "stations" ? findStations(key)[0]
          : req.kind === "places" ? findByName(places.list(), key) ?? "new"
            : req.kind === "icons" ? findByName(trainIcons.list(), key) ?? "new"
              : findType(key);
    if (!target) {
      const what = req.kind === "operators" ? "el operador" : req.kind === "stations" ? "la estación" : "el tipo";
      report.skipped.push({ file: req.entryName, reason: `No existe ${what} "${key}"` });
      continue;
    }
    const buffer = entry.getData();
    const ext = await detectImage(buffer);
    if (!ext) {
      report.skipped.push({ file: req.entryName, reason: "No es una imagen admitida (PNG, JPEG, GIF, WebP o SVG sin scripts)" });
      continue;
    }
    const url = saveImport(req.kind, key, ext, buffer);
    if (req.kind === "stations") {
      // Todas las estaciones con ese nombre (una por organización, si las hay).
      for (const st of findStations(key)) stations.update(st.id, { logo_url: url });
      report.stations.push(target.name);
    } else if (req.kind === "places") {
      if (target === "new") { places.create({ name: key, logo_url: url }); report.created.places.push(key); }
      else places.update(target.id, { name: target.name, logo_url: url });
      report.places.push(target === "new" ? key : target.name);
    } else if (req.kind === "icons") {
      if (target === "new") { trainIcons.create({ name: key, icon_url: url }); report.created.icons.push(key); }
      else trainIcons.update(target.id, { name: target.name, icon_url: url });
      report.icons.push(target === "new" ? key : target.name);
    } else if (req.kind === "operators") {
      operators.update(target.id, { logo_url: url });
      report.operators.push(target.name);
    } else if (req.kind === "types") {
      trainTypes.update(target.id, { logo_url: url });
      report.types.push(target.code);
    } else {
      trainTypes.update(target.id, { destination_icon_url: url });
      report.lines.push(target.code);
    }
    done.add(id);
  }
  return report;
}

// ── Exportación ─────────────────────────────────────────────────────────────

/** Nombre de archivo seguro dentro del zip (sin separadores ni caracteres raros). */
const zipName = (value) =>
  String(value || "sin-nombre").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim().slice(0, 80) || "sin-nombre";

/** Ruta local de un logo propio (/uploads/…) o null si es externo o no existe. */
function localUpload(url) {
  const m = String(url || "").match(/^\/uploads\/([\w.-]+)$/);
  if (!m) return null;
  const file = path.join(UPLOADS_DIR, m[1]);
  return fs.existsSync(file) ? file : null;
}

const README = `Paquete de logos de RailBoard
=============================

Estructura (la misma que acepta Admin → Importación de datos → Importar logos):

  types/<CÓDIGO>.<ext>       logo de producto del tipo de tren
  lines/<CÓDIGO>.<ext>       icono pequeño de línea (delante del destino)
  operators/<Nombre>.<ext>   logo de operador
  stations/<Nombre>.<ext>    logo de estación (solo se aplica si la estación ya existe)
  places/<Nombre>.<ext>      logo de destino (se crea el destino si no existe)
  icons/<Nombre>.<ext>       icono de la biblioteca de iconos (se crea si no existe)

manifest.json     tipos de tren (código, nombre, color) y operadores con sus logos.
                  Al importar en otra instalación se CREAN los tipos y operadores que
                  no existan; los que ya existen solo reciben el logo (no se cambia
                  su nombre ni su color).

Para cambiar un logo, sustituye el archivo manteniendo su nombre (puede cambiar
la extensión: PNG, JPEG, GIF, WebP o SVG sin scripts) y vuelve a importar el zip.
Los archivos que borres del paquete no se modifican al importar.
`;

/**
 * Empaqueta los logos actuales en un zip compatible con importLogoPackage.
 * Solo incluye archivos propios (/uploads/…); los logos externos (http…) se omiten.
 * @returns {{ buffer: Buffer, counts: Record<string, number> }}
 */
export function exportLogoPackage() {
  const zip = new AdmZip();
  const counts = { types: 0, lines: 0, operators: 0, stations: 0, places: 0, icons: 0 };
  // Devuelve el nombre del archivo dentro del zip, o null si el logo no es un archivo propio.
  const add = (folder, key, url) => {
    const file = localUpload(url);
    if (!file) return null;
    const entry = `${folder}/${zipName(key)}${path.extname(file).toLowerCase()}`;
    zip.addFile(entry, fs.readFileSync(file));
    counts[folder]++;
    return entry;
  };
  const manifest = { format: 1, definitions: { types: [], operators: [] }, types: {}, operators: {}, stations: {}, places: {}, icons: {} };
  for (const t of trainTypes.list()) {
    manifest.definitions.types.push({ code: t.code, name: t.name, color: t.color });
    const logo = add("types", t.code, t.logo_url);
    const icon = add("lines", t.code, t.destination_icon_url);
    if (logo || icon) manifest.types[t.code] = { ...(logo && { logo }), ...(icon && { destination_icon: icon }) };
  }
  for (const o of operators.list()) {
    manifest.definitions.operators.push(o.name);
    const logo = add("operators", o.name, o.logo_url);
    if (logo) manifest.operators[o.name] = logo;
  }
  // Estaciones: una vez por nombre (si hay varias con el mismo, la primera con logo).
  for (const s of stations.list()) {
    if (manifest.stations[s.name]) continue;
    const logo = add("stations", s.name, s.logo_url);
    if (logo) manifest.stations[s.name] = logo;
  }
  for (const p of places.list()) {
    const logo = add("places", p.name, p.logo_url);
    if (logo) manifest.places[p.name] = logo;
  }
  for (const i of trainIcons.list()) {
    const logo = add("icons", i.name, i.icon_url);
    if (logo) manifest.icons[i.name] = logo;
  }
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2), "utf8"));
  zip.addFile("LEEME.txt", Buffer.from(README, "utf8"));
  return { buffer: zip.toBuffer(), counts };
}
