/**
 * Coordenadas de las paradas de cada ruta, a partir del catálogo de estaciones
 * de Renfe (src/data/estaciones.json), para dibujar las rutas en un mapa.
 *
 * Los nombres del dataset y del catálogo no siempre coinciden ("Madrid Puerta
 * de Atocha" / "Madrid-Puerta de Atocha-Almudena Grandes"), así que se compara
 * por palabras y, si hay varios candidatos, se elige el más cercano a la
 * parada anterior ya situada.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let catalogCache = null;

const STOP = new Set(["de", "del", "la", "las", "los", "el", "i", "y", "d", "l", "les", "estacio", "estacion", "apeadero", "apd"]);
export const tokens = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOP.has(t));

export function loadCatalog() {
  if (!catalogCache) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/estaciones.json"), "utf8"));
    // Paradas de los GTFS de Renfe: completan las de Cercanías que no están en el catálogo.
    const gtfs = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/station_coords.json"), "utf8"));
    catalogCache = [...raw.stations, ...gtfs.stops]
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
      .map((s) => ({ ...s, toks: tokens(s.name) }));
  }
  return catalogCache;
}

const dist2 = (a, b) => (a.lat - b.lat) ** 2 + (a.lon - b.lon) ** 2;

/** Candidatos del catálogo para un nombre: mismas palabras (todas las del nombre). */
export function candidatesFor(name, catalog = loadCatalog()) {
  const want = tokens(name);
  if (!want.length) return [];
  const key = want.join(" ");
  const exact = catalog.filter((s) => s.toks.join(" ") === key);
  if (exact.length) return exact;
  return catalog.filter((s) => want.every((t) => s.toks.includes(t)));
}

/**
 * Sitúa las paradas de una ruta. Devuelve [{ name, lat, lon }] solo para las
 * que se han podido situar, en orden.
 */
export function geocodeStations(names, catalog = loadCatalog()) {
  const placed = new Array(names.length).fill(null);
  const cands = names.map((n) => candidatesFor(n, catalog));
  // Primero las inequívocas; luego el resto, junto a la vecina ya situada.
  cands.forEach((c, i) => {
    if (c.length === 1) placed[i] = c[0];
  });
  for (let pass = 0; pass < 2; pass++) {
    cands.forEach((c, i) => {
      if (placed[i] || c.length === 0) return;
      const neighbour = placed.slice(0, i).reverse().find(Boolean) || placed.slice(i + 1).find(Boolean);
      if (!neighbour) {
        if (pass === 1) placed[i] = [...c].sort((a, b) => a.toks.length - b.toks.length)[0];
        return;
      }
      placed[i] = [...c].sort((a, b) => dist2(a, neighbour) - dist2(b, neighbour))[0];
    });
  }
  // Descarta saltos absurdos (> ~300 km respecto a las dos vecinas): coincidencia equivocada.
  return names
    .map((name, i) => (placed[i] ? { name, lat: placed[i].lat, lon: placed[i].lon } : null))
    .filter(Boolean)
    .filter((p, i, arr) => {
      const prev = arr[i - 1];
      const next = arr[i + 1];
      if (!prev || !next) return true;
      const far = (q) => dist2(p, q) > 9; // ~3º ≈ 300 km
      return !(far(prev) && far(next));
    });
}

/** Rutas con su trazado para el mapa. */
export function routesGeo(routes) {
  const catalog = loadCatalog();
  return routes.map((r) => {
    const points = geocodeStations(r.stations, catalog);
    return {
      code: r.code,
      name: r.name,
      network: r.network,
      operator: r.operator,
      color: r.color,
      stations: r.stations.length,
      located: points.length,
      points,
    };
  });
}
