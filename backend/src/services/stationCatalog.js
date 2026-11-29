/**
 * Catálogo de estaciones de Renfe (src/data/estaciones.json). Es solo una
 * lista de referencia: no crea displays. Sirve para sugerir nombres al crear
 * un display y para rellenar su código y coordenadas.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cache = null;

export const foldName = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function stationCatalog() {
  if (!cache) {
    cache = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/estaciones.json"), "utf8")).stations;
  }
  return cache;
}

/** Entrada del catálogo por código o, si no, por nombre (sin tildes ni signos). */
export function findCatalogStation({ code, name } = {}, list = stationCatalog()) {
  if (code) {
    const byCode = list.find((s) => s.code === String(code));
    if (byCode) return byCode;
  }
  const key = foldName(name);
  return key ? list.find((s) => foldName(s.name) === key) || null : null;
}
