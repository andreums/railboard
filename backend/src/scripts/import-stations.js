/**
 * Carga el catálogo de estaciones de Renfe (src/data/estaciones.json) como
 * estaciones con display. No duplica: una estación ya existente con el mismo
 * código o el mismo nombre solo recibe el código y las coordenadas que le falten.
 *
 * Uso: npm run import:stations
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { db, stations } from "../db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/estaciones.json"), "utf8"));

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function importStations(list = catalog.stations) {
  const existing = stations.list();
  const byCode = new Map(existing.filter((s) => s.code).map((s) => [s.code, s]));
  const byName = new Map(existing.map((s) => [fold(s.name), s]));
  let created = 0;
  let updated = 0;
  const setGeo = db.prepare("UPDATE stations SET code = COALESCE(code, ?), lat = COALESCE(lat, ?), lon = COALESCE(lon, ?) WHERE id = ?");
  db.transaction(() => {
    for (const st of list) {
      const match = byCode.get(st.code) || byName.get(fold(st.name));
      if (match) {
        setGeo.run(st.code, st.lat, st.lon, match.id);
        updated++;
        continue;
      }
      stations.create({ name: st.name, short: st.name, code: st.code, lat: st.lat, lon: st.lon });
      created++;
    }
  })();
  return { created, updated, total: list.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = importStations();
  console.log(`[estaciones] ${r.created} creadas, ${r.updated} ya existían, ${r.total} en el catálogo`);
}
