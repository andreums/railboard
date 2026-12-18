/**
 * Importación de horarios desde CSV.
 *
 * Una fila = un tren pasando por una estación a una hora. Columnas (cabecera
 * obligatoria, separador «;», «,» o tabulador, sin distinguir mayúsculas ni tildes):
 *
 *   estacion   · obligatoria  (alias: station, parada)
 *   hora       · obligatoria  HH:MM (alias: time, salida)
 *   numero     · obligatoria  (alias: numero_cv, cv, tren, number)
 *   origen, destino           (si faltan: primera y última estación del recorrido)
 *   tipo                      código o nombre de un tipo de tren (alias: tipo_material, material)
 *   orden_parada              posición en el recorrido (alias: orden)
 *   ciclo, sentido            solo para agrupar recorridos
 *   via, observaciones, operador
 *
 * Si el número viene en una columna «numero_cv» o «cv» (dirección DCC de una
 * maqueta), además se anota en las observaciones del tren («CV 90»).
 *
 * Las filas con el mismo ciclo, sentido, número, origen y destino y orden
 * creciente forman un recorrido: de él salen las paradas de cada tren. En un
 * panel de salidas no se crea el paso por la estación de destino (ahí el tren
 * llega, no sale); en uno de llegadas, el paso por la de origen. En uno mixto
 * (llegadas y salidas) entran todos: el paso por el destino es una llegada.
 *
 * Es el formato de ciclo2_21oct_horarios.csv (ciclos de maqueta).
 */

const ALIASES = {
  estacion: ["estacion", "station", "parada"],
  hora: ["hora", "time", "salida"],
  numero: ["numero", "numero_cv", "cv", "tren", "number", "num"],
  origen: ["origen", "origin"],
  destino: ["destino", "destination"],
  tipo: ["tipo", "tipo_material", "material", "type"],
  orden: ["orden_parada", "orden", "order"],
  ciclo: ["ciclo", "cycle", "variante"],
  sentido: ["sentido", "direction"],
  via: ["via", "platform", "anden"],
  observaciones: ["observaciones", "notas", "notes"],
  operador: ["operador", "operator"],
};

export const MAX_ROWS = 5000;

export const norm = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();

const headerKey = (h) => norm(h).replace(/ /g, "_");

/** CSV → array de arrays. Admite comillas dobles ("a;b", "" escapado). */
export function parseCsv(text) {
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", "\t", ","].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const HHMM = /^(\d{1,2})[:.h](\d{2})(?::\d{2})?$/;
const toHHMM = (value) => {
  const m = HHMM.exec(String(value ?? "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
};

/**
 * Lee el CSV y lo convierte en pasos por estación con sus paradas.
 * Devuelve { passes, errors }; cada paso: { line, station, time, number, origin,
 * destination, type, platform, observations, operator, before, after }
 * (`before`/`after`: estaciones intermedias del recorrido antes/después de esta).
 */
export function readSchedule(text) {
  const table = parseCsv(text);
  const errors = [];
  if (table.length < 2) return { passes: [], errors: ["El CSV no tiene filas de datos (la primera fila debe ser la cabecera)."] };
  if (table.length - 1 > MAX_ROWS) return { passes: [], errors: [`Demasiadas filas (máximo ${MAX_ROWS}).`] };

  const header = table[0].map(headerKey);
  const col = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    const idx = header.findIndex((h) => names.includes(h));
    if (idx >= 0) col[field] = idx;
  }
  const missing = ["estacion", "hora", "numero"].filter((f) => col[f] === undefined);
  const numberIsCv = ["numero_cv", "cv"].includes(header[col.numero]);
  if (missing.length) return { passes: [], errors: [`Faltan columnas obligatorias: ${missing.join(", ")}.`] };

  const get = (row, field) => (col[field] === undefined ? "" : String(row[col[field]] ?? "").trim());

  // 1) Filas válidas, en orden.
  const rows = [];
  table.slice(1).forEach((row, i) => {
    const line = i + 2;
    const station = get(row, "estacion");
    const time = toHHMM(get(row, "hora"));
    const number = get(row, "numero");
    if (!station || !number) return errors.push(`Línea ${line}: falta la estación o el número.`);
    if (!time) return errors.push(`Línea ${line}: hora no válida («${get(row, "hora")}»), se espera HH:MM.`);
    const orden = Number(get(row, "orden"));
    rows.push({
      line, station, time, number,
      origin: get(row, "origen"), destination: get(row, "destino"),
      type: get(row, "tipo"), platform: get(row, "via"),
      observations: get(row, "observaciones"), operator: get(row, "operador"),
      cv: numberIsCv ? number : "",
      orden: Number.isFinite(orden) && get(row, "orden") !== "" ? orden : null,
      group: [get(row, "ciclo"), get(row, "sentido"), number, get(row, "origen"), get(row, "destino")].map(norm).join("|"),
    });
  });

  // 2) Recorridos: filas consecutivas del mismo grupo con orden creciente.
  const runs = [];
  let current = null;
  for (const r of rows) {
    const continues = current && r.orden !== null && current.group === r.group && r.orden > current.rows[current.rows.length - 1].orden;
    if (!continues) {
      current = { group: r.group, rows: [] };
      runs.push(current);
    }
    current.rows.push(r);
  }

  // 3) Un paso por fila, con las estaciones del recorrido antes y después.
  const passes = [];
  for (const run of runs) {
    const names = run.rows.map((r) => r.station);
    run.rows.forEach((r, i) => {
      const origin = r.origin || names[0];
      const destination = r.destination || names[names.length - 1];
      const intermediate = (list) => list.filter((s) => norm(s) !== norm(origin) && norm(s) !== norm(destination));
      passes.push({
        ...r,
        origin,
        destination,
        before: intermediate(names.slice(0, i)),
        after: intermediate(names.slice(i + 1)),
      });
    });
  }
  return { passes, errors };
}

/**
 * Plan de importación contra las estaciones de la organización.
 * `stationModeOf(id)` → "departures" | "arrivals" | "mixed" del display de esa
 * estación; `newStationMode`, el de las estaciones que se crearán.
 */
export function planImport(passes, { stations, trainTypes, stationModeOf, newStationMode = "departures" }) {
  const stationByName = new Map(stations.map((s) => [norm(s.name), s]));
  for (const s of stations) if (s.short && !stationByName.has(norm(s.short))) stationByName.set(norm(s.short), s);
  const typeOf = (value) => {
    const v = norm(value);
    if (!v) return null;
    return trainTypes.find((t) => norm(t.code) === v) || trainTypes.find((t) => norm(t.name) === v) || null;
  };

  const perStation = new Map();
  const unknownTypes = new Set();
  const trains = [];
  let skippedTerminus = 0;
  for (const p of passes) {
    const station = stationByName.get(norm(p.station)) || null;
    const key = station ? `id:${station.id}` : `new:${norm(p.station)}`;
    if (!perStation.has(key)) perStation.set(key, { name: station?.name || p.station, station_id: station?.id ?? null, trains: 0, skipped: 0 });
    const entry = perStation.get(key);

    const mode = station ? stationModeOf(station.id) : newStationMode;
    // Mixto: el paso por el destino es una llegada; los demás, salidas.
    const arrivals = mode === "arrivals" || (mode === "mixed" && norm(p.station) === norm(p.destination));
    // Salidas: en el destino el tren llega, no sale. Llegadas: en el origen sale, no llega.
    const end = mode === "mixed" ? null : arrivals ? p.origin : p.destination;
    if (end !== null && norm(p.station) === norm(end)) {
      entry.skipped++;
      skippedTerminus++;
      continue;
    }
    const type = typeOf(p.type);
    if (p.type && !type) unknownTypes.add(p.type);
    entry.trains++;
    trains.push({
      stationKey: key,
      stationName: p.station,
      number: p.number,
      train_type_id: type?.id ?? null,
      origin: p.origin,
      destination: p.destination,
      stops: arrivals ? p.before : p.after,
      scheduled_time: p.time,
      expected_time: p.time,
      platform: p.platform || "-",
      status: "Scheduled",
      // Sin tipo de tren que coincida, el material queda a la vista en observaciones.
      observations: [p.cv ? `CV ${p.cv}` : "", p.observations, p.type && !type ? `Material: ${p.type}` : ""].filter(Boolean).join(" · "),
      operator: p.operator,
    });
  }
  return {
    trains,
    stations: [...perStation.values()],
    missingStations: [...perStation.values()].filter((s) => s.station_id === null).map((s) => s.name),
    unknownTypes: [...unknownTypes],
    skippedTerminus,
  };
}
