/**
 * De los trenes de railboard a las filas del tablero LED de MP Electronics
 * para ADIF. Sustituye al presenter.ts de destinoteca.
 */
import type { Train } from "../api";
import { byServiceTime } from "../solari/railboard";
import type { AdifFrame, AdifRow } from "./def";
import { mpElectronicsAdif as font } from "./font";
import { CELLS, ROWS } from "./geometry";
import { idleText, remarkWords, type Mode, type Regional } from "./labels";
import { productLabel } from "../productNames";
import { displayNow } from "../simClock";

export { ROWS };
const fold = font.fold;
/** Por debajo de estos minutos de retraso el tablero no dice nada (destinoteca). */
const SHOW_DELAY = 3;
const blankRow: AdifRow = { time: "", place: "", train: "", platform: "", remarks: "" };

const clean = (v?: string | null): string => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};
const hhmm = (v?: string | null): string => (/^\d{1,2}[:.]\d{2}/.test(clean(v)) ? clean(v).slice(0, 5).replace(".", ":").padStart(5, "0") : "");
const minutes = (t: string): number => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
/** Minutos de retraso de la estimada sobre la programada, contando el paso de medianoche. */
export function delayOf(scheduled: string, expected: string): number {
  if (!scheduled || !expected) return 0;
  let d = minutes(expected) - minutes(scheduled);
  if (d < -720) d += 1440;
  if (d > 720) d -= 1440;
  return d;
}

/** Un nombre en las 18 celdas: entero si cabe; si no, cortado en la última palabra completa. */
export function placeText(name?: string | null): string {
  const value = fold(clean(name)).replace(/\s+/g, " ");
  if (value.length <= CELLS.place) return value;
  const cut = value.slice(0, CELLS.place);
  if (/[\s\-/]/.test(value[CELLS.place] ?? " ")) return cut.trim();
  const end = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("-"), cut.lastIndexOf("/"));
  return end > 0 ? cut.slice(0, end).trim() : cut;
}

/** «AVE 03073»: el producto y el número; si el número es largo, solo cabe el principio del producto. */
export function trainText(train: Pick<Train, "type_code" | "type_name" | "number">): string {
  const raw = clean(train.number);
  const number = /^\d+$/.test(raw) && raw.length < 5 ? raw.padStart(5, "0") : raw;
  const room = CELLS.train - number.length - 1;
  const product = fold(plain(productLabel(clean(train.type_code), clean(train.type_name), room))).trim();
  return [product.slice(0, Math.max(0, room)).trim(), number].filter(Boolean).join(" ");
}

/**
 * Los teleindicadores LED escriben todo en mayúsculas y sin acentos
 * («SAN SEBASTIAN», «LEON», «A CORUNA»): fuera tildes, diéresis y la eñe.
 */
export const plain = (value?: string | null): string =>
  String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

function remarks(train: Train, regional: Regional): string {
  const words = remarkWords(regional);
  if (train.status === "Cancelled") return words.cancelled;
  const scheduled = hhmm(train.scheduled_time);
  const expected = hhmm(train.expected_time);
  if (delayOf(scheduled, expected) >= SHOW_DELAY) return `${words.estimated} ${expected}`;
  if (train.status === "Delayed") return words.delayed;
  if (train.status === "ImminentDeparture") return words.imminent;
  if (train.status === "Arriving") return words.arriving;
  // Sin nada que avisar del horario, las observaciones del tren; si no caben, se desplazan.
  return plain(clean(train.observations)).replace(/\s+/g, " ").trim();
}

export function adifRow(train: Train, mode: Mode, regional: Regional = ""): AdifRow {
  return {
    time: hhmm(train.scheduled_time) || hhmm(train.expected_time),
    place: placeText(plain(mode === "arrivals" ? train.origin : train.destination)),
    train: trainText(train),
    platform: clean(train.platform).match(/^\d{1,4}/)?.[0] ?? "-",
    remarks: remarks(train, regional),
  };
}

/**
 * Siete trenes, por hora programada. Se muestran los
 * cancelados, con «CANCELADO»; la fila ancha lleva los avisos o, sin avisos,
 * el título del tablero.
 */
export function adifFrame(rows: Train[], opts: { mode: Mode; regional?: Regional; notices?: string[]; skip?: number; now?: Date }): AdifFrame {
  const skip = opts.skip ?? 0;
  // Por hora programada, como los paneles de paletas (ver solari/railboard.ts).
  const out = byServiceTime(rows, opts.now ?? displayNow())
    .filter((r) => r.status !== "Departed" && r.status !== "Arrived")
    .slice(skip, skip + ROWS)
    .map((r) => adifRow(r, opts.mode, opts.regional ?? ""));
  while (out.length < ROWS) out.push(blankRow);
  const notices = (opts.notices ?? []).filter(Boolean);
  return { rows: out, wide: notices.length ? plain(notices.join(" - ")) : idleText(opts.mode) };
}
