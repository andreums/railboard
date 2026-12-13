/**
 * Variedad en los trenes generados al azar. Sin esto, un display se llenaba de
 * trenes parecidos: el reparto solo penalizaba el tipo de tren (y contando los
 * de todas las estaciones), el sentido en una estación intermedia se echaba a
 * cara o cruz y la vía salía al azar entre las de la línea. Así acababan tres
 * trenes a León y casi todos en las vías 2 y 3.
 *
 * Todo se cuenta sobre los trenes pendientes del display donde se añade.
 */

const norm = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Cuántas veces aparece cada valor normalizado. */
function tally(values) {
  const counts = new Map();
  for (const value of values) {
    const key = norm(value);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

/** Elige un índice con probabilidad proporcional a su peso. */
export function weightedIndex(weights, rand = Math.random) {
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (!(total > 0)) return Math.floor(rand() * weights.length);
  let pick = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    pick -= Math.max(0, weights[i]);
    if (pick <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Peso de cada ruta, para que el display no se llene de trenes al mismo sitio:
 *
 * - Solo cuentan los extremos que no son la propia estación (antes contaba
 *   también Madrid-Chamartín en un display de Chamartín, o un extremo sin usar
 *   de una ruta que pasa por la estación, y el destino repetido no pesaba).
 * - Cada destino pesa lo mismo tenga las rutas que tenga: si cuatro rutas (AVE,
 *   AVLO, iryo, OUIGO) van a València, se reparten el peso de un destino.
 * - Un destino ya repetido pesa mucho menos (al cuadrado); un tipo repetido,
 *   algo menos.
 */
export function routeWeights(routes, existingHere, typeCodeOf, station = "", operatorOf = null) {
  const here = norm(station);
  const types = tally(existingHere.map((t) => t.type_code));
  // Liberalización: con varios operadores en el pool, cada ruta pesa 1/√(rutas de su operador).
  // Así Iryo y Ouigo (pocas rutas) no desaparecen frente a las decenas de Renfe, pero tampoco
  // la igualan: con 100 rutas de Renfe y 5 de cada rival salen ≈ 70 / 15 / 15 %.
  const operators = operatorOf ? tally(routes.map((r) => operatorOf(r))) : null;
  const operatorsHere = operatorOf ? tally(existingHere.map((t) => t.operator_name)) : null;
  const places = tally(existingHere.flatMap((t) => [t.destination, t.origin]).filter((name) => norm(name) !== here));
  const farEnds = (route) => {
    const stations = route.stations || [];
    const ends = [stations[0], stations[stations.length - 1]].filter((name) => norm(name) && norm(name) !== here);
    return ends.length ? ends : [stations[0]];
  };
  const destinationKey = (route) => farEnds(route).map(norm).sort().join("|");
  const routesPerDestination = tally(routes.map(destinationKey));
  return routes.map((route) => {
    const endUse = Math.min(...farEnds(route).map((name) => places.get(norm(name)) || 0));
    const typeUse = types.get(norm(typeCodeOf(route))) || 0;
    const share = 1 / (routesPerDestination.get(destinationKey(route)) || 1);
    let operatorFactor = 1;
    if (operatorOf && operators.size > 1) {
      const op = norm(operatorOf(route));
      operatorFactor = 1 / Math.sqrt(operators.get(op) || 1) / (1 + 0.1 * (operatorsHere.get(op) || 0));
    }
    return (share * operatorFactor) / ((1 + 0.5 * typeUse) * (1 + 2 * endUse) ** 2);
  });
}

/**
 * Sentido en una estación intermedia: el que lleva a un extremo menos repetido
 * en el display; si empatan, al azar.
 */
export function pickDirection({ stations, currentIndex, existingHere, mode = "departures", rand = Math.random }) {
  const last = stations.length - 1;
  if (currentIndex <= 0) return 1;
  if (currentIndex >= last) return -1;
  // En llegadas cuenta la procedencia; en salidas, el destino.
  const field = mode === "arrivals" ? "origin" : "destination";
  const used = tally(existingHere.map((t) => t[field]));
  const forward = used.get(norm(stations[last])) || 0;
  const backward = used.get(norm(stations[0])) || 0;
  if (forward === backward) return rand() < 0.5 ? 1 : -1;
  return forward < backward ? 1 : -1;
}

const minutesOf = (hhmm) => {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(String(hhmm ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const gap = (a, b) => {
  const d = Math.abs(a - b) % 1440;
  return Math.min(d, 1440 - d);
};

/**
 * Vía para un tren a `scheduled`: entre las posibles, una que no use ningún
 * tren del display en ±`windowMin` minutos; si todas están ocupadas, la que
 * menos trenes tenga en total. Con una sola vía posible, esa.
 */
export function pickPlatform({ options, scheduled, existingHere, windowMin = 15, rand = Math.random }) {
  const list = [...new Set((options || []).map((o) => String(o ?? "")))];
  if (list.length <= 1) return list[0] ?? "";
  const at = minutesOf(scheduled);
  const busy = new Set(
    existingHere
      .filter((t) => at !== null && minutesOf(t.scheduled_time) !== null && gap(minutesOf(t.scheduled_time), at) <= windowMin)
      .map((t) => String(t.platform ?? "")),
  );
  const free = list.filter((p) => !busy.has(p));
  if (free.length) return free[Math.floor(rand() * free.length)];
  const uses = tally(existingHere.map((t) => t.platform));
  const least = Math.min(...list.map((p) => uses.get(norm(p)) || 0));
  const quiet = list.filter((p) => (uses.get(norm(p)) || 0) === least);
  return quiet[Math.floor(rand() * quiet.length)];
}

// ----- Variedad dentro de cada ruta -----

const FAST_TYPES = /^(AVE|AVLO|IRYO|OUIGO|AVANT|EMD|ALVIA|INOUI|TGV|EUROMED|ARCO|ALARIS|TALGO)$/i;
const MIDDLE_TYPES = /^(MD|IC|REG|REGIONAL|INTERCITY|R1[1-7]|RG\d|RL\d|RT\d|ER\d*|SE-MDHU)$/i;

/** Alta velocidad/larga distancia, Media Distancia o cercanías (todo lo demás). */
export const serviceClass = (typeCode) => {
  const code = String(typeCode ?? "").trim();
  if (FAST_TYPES.test(code)) return "fast";
  if (MIDDLE_TYPES.test(code)) return "middle";
  return "commuter";
};

/**
 * Paradas de este tren: no todos los trenes de una línea paran en todas las estaciones.
 * Los AVE/Avant/Iryo/Ouigo suelen ser semidirectos (se queda entre el 30 y el 75 %), Media
 * Distancia y Intercity a veces, y las Cercanías paran siempre en todas. Conserva el orden.
 */
export function pickStopPattern({ stops, typeCode, rand = Math.random }) {
  const list = stops || [];
  if (list.length < 3) return list;
  const kind = serviceClass(typeCode);
  if (kind === "commuter") return list;
  const [chance, lo, hi] = kind === "fast" ? [0.7, 0.3, 0.75] : [0.4, 0.5, 0.9];
  if (rand() >= chance) return list;
  const keep = Math.max(1, Math.round(list.length * (lo + rand() * (hi - lo))));
  const chosen = new Set();
  while (chosen.size < Math.min(keep, list.length)) chosen.add(Math.floor(rand() * list.length));
  return list.filter((_, i) => chosen.has(i));
}

/**
 * Estación donde acaba el tren. Ya había terminales intermedios definidos en la ruta
 * (`turnbacks`); además, a veces el servicio es parcial y acaba en una estación intermedia
 * cualquiera (un Madrid–Sevilla que llega solo hasta Córdoba). Devuelve un índice de `stations`.
 */
export function pickEndIndex({ currentIndex, terminalIndex, turnbackIndexes = [], turnbackChance = 0.45, typeCode, rand = Math.random }) {
  const dir = terminalIndex > currentIndex ? 1 : -1;
  if (turnbackIndexes.length && rand() < turnbackChance) return turnbackIndexes[Math.floor(rand() * turnbackIndexes.length)];
  const remaining = Math.abs(terminalIndex - currentIndex);
  const [minRemaining, chance] = serviceClass(typeCode) === "commuter" ? [6, 0.12] : serviceClass(typeCode) === "fast" ? [4, 0.2] : [4, 0.3];
  if (remaining >= minRemaining && rand() < chance) {
    const steps = 2 + Math.floor(rand() * (remaining - 2)); // al menos 2 estaciones más allá y nunca el final
    return currentIndex + dir * steps;
  }
  return terminalIndex;
}

/**
 * Estación del display dentro de la ruta cuando su nombre no es una estación real (p. ej. el
 * «Display 2» por defecto): una al azar, de las de la región si se ha pedido una. Antes se
 * tomaba siempre la primera de la ruta, así que todos los trenes salían de su cabecera.
 */
export function pickBoardIndex({ stationCount, regionIndexes = null, rand = Math.random }) {
  const pool = regionIndexes && regionIndexes.length ? regionIndexes : Array.from({ length: stationCount }, (_, i) => i);
  return pool[Math.floor(rand() * pool.length)];
}
