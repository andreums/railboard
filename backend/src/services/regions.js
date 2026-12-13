/**
 * Regiones geográficas (comunidades autónomas) para filtrar los trenes aleatorios.
 *
 * Antes la «región» de un display era la red de la ruta ("Cercanías València"), así que
 * «Comunitat Valenciana» no traía ningún AVE, Iryo, Ouigo ni Media Distancia. Ahora una ruta
 * pertenece a una región si pasa por alguna de sus estaciones, sea cual sea su producto.
 *
 * La provincia de cada estación sale de data/estaciones.json. Las estaciones que no están
 * en ese archivo (sobre todo Cercanías) heredan la región de su vecina en la línea.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATIONS_JSON = path.resolve(__dirname, "../data/estaciones.json");

const norm = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Los nombres coinciden con los que ya usaba la lista de regiones cuando existían.
const PROVINCE_TO_REGION = {
  "Almería": "Andalucía", "Cádiz": "Andalucía", "Córdoba": "Andalucía", "Granada": "Andalucía", "Huelva": "Andalucía",
  "Jaén": "Andalucía", "Málaga": "Andalucía", "Sevilla": "Andalucía",
  "Huesca": "Aragón", "Teruel": "Aragón", "Zaragoza": "Aragón",
  "Asturias": "Asturias",
  "Cantabria": "Cantabria",
  "Ávila": "Castilla y León", "Burgos": "Castilla y León", "León": "Castilla y León", "Palencia": "Castilla y León",
  "Salamanca": "Castilla y León", "Segovia": "Castilla y León", "Soria": "Castilla y León", "Valladolid": "Castilla y León",
  "Zamora": "Castilla y León",
  "Albacete": "Castilla-La Mancha", "Ciudad Real": "Castilla-La Mancha", "Cuenca": "Castilla-La Mancha",
  "Guadalajara": "Castilla-La Mancha", "Toledo": "Castilla-La Mancha",
  "Barcelona": "Catalunya", "Girona": "Catalunya", "Lleida": "Catalunya", "Tarragona": "Catalunya",
  "Madrid": "Comunidad de Madrid",
  "Alicante/Alacant": "Comunitat Valenciana", "Castellón/Castelló": "Comunitat Valenciana", "Valencia/València": "Comunitat Valenciana",
  "Badajoz": "Extremadura", "Cáceres": "Extremadura",
  "Coruña, a": "Galicia", "Lugo": "Galicia", "Ourense": "Galicia", "Pontevedra": "Galicia",
  "Rioja, la": "La Rioja",
  "Murcia": "Región de Murcia",
  "Navarra": "Navarra",
  "Araba/Álava": "País Vasco", "Bizkaia": "País Vasco", "Gipuzkoa": "País Vasco",
};

export const GEO_REGIONS = [...new Set(Object.values(PROVINCE_TO_REGION))].sort((a, b) => a.localeCompare(b, "es"));
const GEO_SET = new Set(GEO_REGIONS);
export const isGeoRegion = (name) => GEO_SET.has(String(name ?? "").trim());

// Estaciones que faltan en el catálogo o se llaman distinto en las rutas.
const ALIASES = {
  "madrid puerta de atocha": "Comunidad de Madrid",
  "atocha cercanias": "Comunidad de Madrid",
  "madrid chamartin clara campoamor": "Comunidad de Madrid",
  "utiel": "Comunitat Valenciana",
};

// Estaciones de Portugal y Francia que aparecen en las rutas internacionales: no tienen región y
// tampoco la heredan de su vecina (Viana do Castelo no es Galicia aunque la línea salga de Vigo).
const FOREIGN = new Set([
  "valenca do minho", "viana do castelo", "barcelos", "nine", "porto campanha o porto campana", "porto campanha",
  "perpignan", "narbonne", "montpellier saint roch", "nimes", "avignon tgv", "aix en provence tgv", "valence tgv",
  "marseille st charles", "lyon part dieu", "cerbere", "paris", "toulouse",
]);
const isForeign = (name) => FOREIGN.has(norm(name));

/** Mismas palabras en cualquier orden: «Alacant/Alicante Terminal» = «Alicante/Alacant-Terminal». */
const tokenKey = (value) => norm(value).split(" ").filter(Boolean).sort().join(" ");

let stationIndex = null;
function loadIndex() {
  if (stationIndex) return stationIndex;
  stationIndex = { exact: new Map(), tokens: new Map() };
  try {
    const raw = JSON.parse(fs.readFileSync(STATIONS_JSON, "utf8"));
    for (const s of raw.stations || []) {
      const region = PROVINCE_TO_REGION[s.province];
      if (!region) continue;
      const key = norm(s.name);
      if (key && !stationIndex.exact.has(key)) stationIndex.exact.set(key, region);
      const tokens = tokenKey(s.name);
      if (tokens && !stationIndex.tokens.has(tokens)) stationIndex.tokens.set(tokens, region);
    }
  } catch {
    // Sin archivo, todo se infiere por vecindad o se queda sin región.
  }
  return stationIndex;
}

/** Región de una estación por su nombre, o null si no está en el catálogo. */
export const regionOfStation = (name) => {
  const index = loadIndex();
  return index.exact.get(norm(name)) ?? index.tokens.get(tokenKey(name)) ?? ALIASES[norm(name)] ?? null;
};

const FOREIGN_MARK = "\u0000extranjera";
const cache = new WeakMap();

/**
 * Región de cada estación de la ruta (mismo orden). Las desconocidas toman la de la vecina
 * conocida más cercana en la línea (primero hacia delante, si no hacia atrás).
 */
export function routeStationRegions(route) {
  if (route && typeof route === "object" && cache.has(route)) return cache.get(route);
  const stations = Array.isArray(route?.stations) ? route.stations : [];
  const own = stations.map((name) => (isForeign(name) ? FOREIGN_MARK : regionOfStation(name)));
  const known = (v) => typeof v === "string" && v !== FOREIGN_MARK;
  const out = own.map((region, i) => {
    if (region === FOREIGN_MARK) return null;
    if (region) return region;
    for (let d = 1; d < stations.length; d++) {
      if (known(own[i + d])) return own[i + d];
      if (known(own[i - d])) return own[i - d];
    }
    return null;
  });
  if (route && typeof route === "object") cache.set(route, out);
  return out;
}

export const routeRegionSet = (route) => new Set(routeStationRegions(route).filter(Boolean));
export const routeTouchesRegion = (route, region) => routeStationRegions(route).includes(region);

/** Posiciones de la ruta que están dentro de la región. */
export const indexesInRegion = (route, region) =>
  routeStationRegions(route).flatMap((r, i) => (r === region ? [i] : []));

/** Regiones geográficas que tienen al menos una ruta. */
export function availableGeoRegions(routes) {
  const seen = new Set();
  for (const route of routes) for (const r of routeRegionSet(route)) seen.add(r);
  return GEO_REGIONS.filter((r) => seen.has(r));
}
