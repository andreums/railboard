/**
 * De los trenes de railboard a las filas del tablero LED de la alta velocidad
 * Madrid-Barcelona (Lleida Pirineus). Sustituye al presenter.ts de
 * destinoteca; comparte con el tablero de ADIF la hora, el lugar y las
 * observaciones.
 */
import type { Train } from "../api";
import { byServiceTime } from "../solari/railboard";
import { delayOf, placeText, plain } from "../adifled/railboard";
import { remarkWords } from "../adifled/labels";
import { mpElectronicsAdif as font } from "../adifled/font";
import type { AveFrame, AveOptions, AveRow } from "./def";
import { CELLS, ROWS } from "./geometry";
import { idleText, type Mode } from "./labels";
import { productLabel } from "../productNames";
import { displayNow } from "../simClock";

export { ROWS };
const SHOW_DELAY = 3;

export { plain };
const blankRow: AveRow = { time: "", place: "", train: "", platform: "", remarks: "" };
const clean = (v?: string | null): string => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};
const hhmm = (v?: string | null): string => (/^\d{1,2}[:.]\d{2}/.test(clean(v)) ? clean(v).slice(0, 5).replace(".", ":").padStart(5, "0") : "");

/**
 * El producto y el número en 8 celdas: «AVE 3123», «R 15624». El número
 * conserva los ceros a la izquierda si cabe y los pierde si no; el producto se
 * corta si aun así no cabe (destinoteca).
 */
export function trainFor(train: Pick<Train, "type_code" | "type_name" | "number">, cells = CELLS.train): string {
  const raw = clean(train.number);
  const padded = /^\d+$/.test(raw) && raw.length < 5 ? raw.padStart(5, "0") : raw;
  const unpadded = /^\d+$/.test(raw) ? String(Number(raw)) : raw;
  // El nombre entero («EUROMED») solo si cabe junto al número más corto; si no, la sigla.
  const product = font.fold(plain(productLabel(clean(train.type_code), clean(train.type_name), unpadded ? cells - unpadded.length - 1 : cells))).trim();
  const number = product.length + 1 + padded.length <= cells || !product ? padded : unpadded;
  const room = cells - number.length - 1;
  return [product.slice(0, Math.max(0, room)).trim(), number].filter(Boolean).join(" ").slice(0, cells);
}

/** Con la cara de ADIF, el producto a la izquierda y el número a la derecha («R  15624», 2023). */
export function trainCells(value: string, cells = CELLS.train): string {
  const folded = font.fold(value).slice(0, cells).trim();
  const words = folded.split(/\s+/).filter(Boolean);
  if (words.length < 2) return folded.padEnd(cells);
  const number = words.pop()!;
  const product = words.join(" ").slice(0, Math.max(0, cells - number.length - 1));
  return product.padEnd(cells - number.length) + number;
}

function remarks(train: Train, options: Pick<AveOptions, "regional">): string {
  const words = remarkWords(options.regional);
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

export function aveRow(train: Train, options: Pick<AveOptions, "mode" | "face" | "regional">): AveRow {
  const value = trainFor(train);
  return {
    time: hhmm(train.scheduled_time) || hhmm(train.expected_time),
    place: placeText(plain(options.mode === "arrivals" ? train.origin : train.destination)),
    train: options.face === "adif" ? trainCells(value).trimEnd() : value,
    platform: clean(train.platform).match(/^\d{1,3}[A-Z]?/i)?.[0] ?? "",
    remarks: remarks(train, options),
  };
}

export function aveFrame(
  rows: Train[],
  options: Pick<AveOptions, "mode" | "face" | "regional">,
  extra: { notices?: string[]; now?: number } = {},
): AveFrame {
  // Por hora programada, como los paneles de paletas (ver solari/railboard.ts).
  const out = byServiceTime(rows, extra.now !== undefined ? new Date(extra.now) : displayNow())
    .filter((r) => r.status !== "Departed" && r.status !== "Arrived")
    .slice(0, ROWS)
    .map((r) => aveRow(r, options));
  while (out.length < ROWS) out.push(blankRow);
  const notices = (extra.notices ?? []).filter(Boolean);
  return {
    rows: out,
    wide: notices.length ? plain(notices.join(" - ")) : idleText(options.mode as Mode, options.face, options.regional),
    ...(extra.now !== undefined ? { clock: extra.now, zone: "Europe/Madrid" } : {}),
  };
}
