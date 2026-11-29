/**
 * Completa las estaciones (displays) que YA existen con el código y las
 * coordenadas del catálogo de Renfe (src/data/estaciones.json), buscando por
 * código o por nombre. Nunca crea displays: esos los creas tú desde el admin.
 *
 * Uso: npm run import:stations
 */
import path from "path";
import { fileURLToPath } from "url";
import { db, stations } from "../db.js";
import { findCatalogStation, stationCatalog } from "../services/stationCatalog.js";

export function importStations(list = stationCatalog()) {
  const setGeo = db.prepare("UPDATE stations SET code = COALESCE(code, ?), lat = COALESCE(lat, ?), lon = COALESCE(lon, ?) WHERE id = ?");
  let updated = 0;
  db.transaction(() => {
    for (const st of stations.list()) {
      const match = findCatalogStation({ code: st.code, name: st.name }, list);
      if (!match) continue;
      setGeo.run(match.code, match.lat, match.lon, st.id);
      updated++;
    }
  })();
  return { created: 0, updated, total: list.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = importStations();
  console.log(`[estaciones] ${r.updated} display(s) completados con código y coordenadas (no se crea ninguno)`);
}
