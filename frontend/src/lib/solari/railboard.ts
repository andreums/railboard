/**
 * De los trenes de railboard a las filas del panel de paletas de Cercanías de
 * Solari (Madrid Chamartín). Sustituye al presenter.ts de destinoteca: aquí
 * cada tren trae una sola hora, que va a «llegada» en modo llegadas o cuando
 * el tren termina en la estación, y a «salida» en los demás casos; la otra
 * columna queda en blanco.
 */
import type { Train } from "../api";
import { ALTERNATING, type SolariFrame, type SolariRow } from "./def";
import { DEFAULT_ROWS } from "./geometry";
import { cp437 } from "./svg";
import { logoCard } from "./drum";
import { productLabel } from "../productNames";
import { displayNow } from "../simClock";

export const ROWS = DEFAULT_ROWS.cercanias;
const PLACE_FLAPS = 12;
/** Antelación con la que parpadean las luces: elección, no medida (destinoteca). */
const IMMINENT_MIN = 3;

/** Filas del panel: 1, 2 u 8 (por defecto). Cualquier otro valor, las 8 de las fotografías. */
export const rowCount = (value: unknown): number => {
  const n = Math.round(Number(value));
  return n === 1 || n === 2 ? n : ROWS;
};

const fold = cp437.fold;
const blankDash = (v?: string | null): string => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};

/** Un lugar en doce paletas: entero si cabe; si no, cortado en la última palabra completa. */
export function placeText(name?: string | null): string {
  const value = fold(blankDash(name)).replace(/\s+/g, " ");
  if (value.length <= PLACE_FLAPS) return value;
  const cut = value.slice(0, PLACE_FLAPS);
  if (/[\s\-/]/.test(value[PLACE_FLAPS] ?? " ")) return cut.trim();
  const end = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("-"), cut.lastIndexOf("/"));
  return end > 0 ? cut.slice(0, end).trim() : cut;
}

/** "HH:MM" tal cual (las paletas aceptan ":" o "."); "—" o vacío, en blanco. */
const timeText = (t?: string | null): string => (/^\d{1,2}[:.]\d{2}/.test(blankDash(t)) ? blankDash(t).slice(0, 5) : "");

/** La paleta de vía va de 1 a 30. */
function platformText(p?: string | null): string {
  const digits = blankDash(p).match(/^\d{1,2}/)?.[0] ?? "";
  const n = Number(digits);
  return n >= 1 && n <= 30 ? String(n) : "";
}

/** Minutos hasta "HH:MM", contando el paso de medianoche. */
export function minutesUntil(hhmm: string, now: Date): number {
  const [h, m] = hhmm.split(/[:.]/).map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = (target.getTime() - now.getTime()) / 60000;
  if (diff < -12 * 60) diff += 24 * 60;
  if (diff > 12 * 60) diff -= 24 * 60;
  return diff;
}

/** Las dos luces parpadean alternas con el tren en el andén o a punto de salir. */
function lamps(train: Train, now: Date): string {
  if (train.status === "Boarding" || train.status === "ImminentDeparture") return ALTERNATING;
  const at = timeText(train.expected_time) || timeText(train.scheduled_time);
  if (!at) return "";
  const left = minutesUntil(at, now);
  return left <= IMMINENT_MIN && left >= -1 ? ALTERNATING : "";
}

/**
 * La paleta de tren lleva el producto, no la línea: en la época del panel
 * (años 70-90) no había C-1, C-8…, solo Cercanías. Las fotografías de este
 * panel muestran la tarjeta «TRANVIA» (destinoteca); «CERC» es la otra forma
 * elegible. Cualquier línea o tipo de Cercanías/Rodalies se rotula así; los
 * demás productos, por su nombre.
 */
export type CommuterWord = "TRANVIA" | "CERC";
export const COMMUTER_WORDS: CommuterWord[] = ["TRANVIA", "CERC"];
export const commuterWordOf = (value: unknown): CommuterWord =>
  String(value ?? "").trim().toUpperCase() === "CERC" ? "CERC" : "TRANVIA";

const COMMUTER = /^(C|R|S|RT|T|CERC|TRANVIA)[-\s]?\d*[A-Z]?$/;
export function trainWord(train: Pick<Train, "type_code" | "type_name">, word: CommuterWord = "TRANVIA"): string {
  const code = fold(blankDash(train.type_code)).trim();
  const name = fold(blankDash(train.type_name)).trim();
  if ((code && COMMUTER.test(code)) || /CERCANIAS|RODALIES|ROD\.?/.test(name)) return word;
  return fold(productLabel(code, name)).trim();
}

const same = (a: string, b: string) => !!a && !!b && fold(a).trim() === fold(b).trim();

export function trainRow(train: Train, opts: { mode: "departures" | "arrivals" | "mixed"; station?: string | null; now: Date; word?: CommuterWord }): SolariRow {
  const time = timeText(train.scheduled_time) || timeText(train.expected_time);
  const origin = blankDash(train.origin);
  const destination = blankDash(train.destination);
  const station = opts.station ?? "";
  // Un tren que sale de aquí no tiene procedencia; uno que acaba aquí, destino.
  const starts = same(origin, station);
  const ends = same(destination, station);
  // La hora va a «llegada» en modo llegadas o si el tren termina aquí; si no, a «salida».
  const arrivals = opts.mode === "arrivals" || ends;
  return {
    t: trainWord(train, opts.word),
    o: starts ? "" : placeText(origin),
    a: arrivals ? time : "",
    d: ends ? "" : placeText(destination),
    s: arrivals ? "" : time,
    v: platformText(train.platform),
    l: lamps(train, opts.now),
  };
}

/**
 * Orden de los paneles de paletas: por hora programada, sin más. Un tren sigue
 * en su puesto hasta que sale, aunque vaya con retraso o haya pasado su hora;
 * solo una hora pasada hace más de 6 h (un 05:58 a media tarde) se toma como
 * del día siguiente y va al final.
 */
const TOMORROW_AFTER_MIN = 6 * 60;
export function serviceOrderKey(train: Pick<Train, "scheduled_time" | "expected_time">, now: Date): number {
  const at = timeText(train.scheduled_time) || timeText(train.expected_time);
  if (!at) return Number.POSITIVE_INFINITY;
  const diff = minutesUntil(at, now);
  return diff < -TOMORROW_AFTER_MIN ? diff + 24 * 60 : diff;
}
export function byServiceTime<T extends Pick<Train, "scheduled_time" | "expected_time">>(rows: T[], now: Date): T[] {
  return rows
    .map((row, i) => ({ row, i, key: serviceOrderKey(row, now) }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.row);
}

/** Los ocho primeros trenes, sin cancelados; las filas sobrantes, en blanco. */
export function boardFrame(
  rows: Train[],
  opts: { mode: "departures" | "arrivals" | "mixed"; station?: string | null; now?: Date; word?: CommuterWord; rows?: number },
): SolariFrame {
  const now = opts.now ?? displayNow();
  const count = rowCount(opts.rows);
  const out = byServiceTime(rows, now)
    .filter((r) => r.status !== "Cancelled" && r.status !== "Departed" && r.status !== "Arrived")
    .slice(0, count)
    .map((r) => trainRow(r, { ...opts, now }));
  while (out.length < count) out.push({});
  return { rows: out };
}

// ── Salidas de largo recorrido (instalación del vestíbulo de Chamartín) ──────

/**
 * Un tablero de salidas de largo recorrido: tren, destino, «por», salida, vía
 * y luces. Solo salidas, sea cual sea el modo del display; un tren que termina
 * aquí no se anuncia. La columna «por» queda en blanco: en las fotografías casi
 * siempre lo está, y railboard no sabe qué parada destacaría el panel.
 *
 * `skip` es la serie de destinoteca: en un par de paneles, el segundo sigue
 * con los trenes del primero (skip = 8).
 */
/**
 * La columna «tren»: rotulada (años 80), placas con el logo del tipo (años 2000) o
 * número + tipo (maquetas: la dirección DCC y el material, «90 1900»).
 */
export type TrainCards = "text" | "image" | "number";
export const trainCardsOf = (value: unknown): TrainCards => {
  const v = String(value ?? "").trim().toLowerCase();
  if (v === "image" || v === "imagen" || v === "imagenes" || v === "imágenes") return "image";
  if (v === "number" || v === "numero" || v === "número" || v === "cv") return "number";
  return "text";
};

/** La tarjeta de tren de un largo recorrido: el tipo rotulado, su logo si lo tiene o el número y el tipo. */
export function longDistanceCard(train: Pick<Train, "type_code" | "type_name" | "type_logo"> & Partial<Pick<Train, "number" | "observations">>, cards: TrainCards = "text", logoUrl: (path: string) => string = (p) => p): string {
  const text = fold(productLabel(blankDash(train.type_code), blankDash(train.type_name))).trim().replace(/\s+/g, " ");
  if (cards === "number") {
    // Sin tipo de tren, el material que dejó la importación en observaciones (no el «Tren» genérico).
    const material = blankDash(train.type_code) ? text : fold(/Material:\s*([^·]+)/i.exec(train.observations ?? "")?.[1] ?? "").trim();
    return [fold(blankDash(train.number ?? "")).trim(), material].filter(Boolean).join(" ");
  }
  const logo = blankDash(train.type_logo);
  return cards === "image" && logo ? logoCard(text, logoUrl(logo)) : text;
}

export function departuresFrame(
  rows: Train[],
  opts: { station?: string | null; now?: Date; skip?: number; cards?: TrainCards; logoUrl?: (path: string) => string; rows?: number; arrivals?: boolean; mixed?: boolean },
): SolariFrame {
  const now = opts.now ?? displayNow();
  const station = opts.station ?? "";
  const count = rowCount(opts.rows);
  // Mixto (llegadas y salidas): un tren que termina aquí es una llegada; los demás, salidas.
  const isArrival = (r: Train) => (opts.mixed ? same(blankDash(r.destination), station) : !!opts.arrivals);
  // Llegadas: la columna «destino» pasa a ser la procedencia y la hora, la de llegada.
  const place = (r: Train) => (isArrival(r) ? r.origin : r.destination);
  const out: SolariRow[] = byServiceTime(rows, now)
    .filter((r) => r.status !== "Cancelled" && r.status !== "Departed" && r.status !== "Arrived")
    .filter((r) => !same(blankDash(place(r)), station))
    .slice(opts.skip ?? 0, (opts.skip ?? 0) + count)
    .map((r) => ({
      t: longDistanceCard(r, opts.cards, opts.logoUrl),
      d: placeText(place(r)),
      // En mixto, la columna «por» dice si es llegada o salida.
      p: opts.mixed ? (isArrival(r) ? "LLEGADA" : "SALIDA") : "",
      h: timeText(r.scheduled_time) || timeText(r.expected_time),
      v: platformText(r.platform),
      l: lamps(r, now),
    }));
  while (out.length < count) out.push({});
  return { rows: out };
}
