/**
 * Indicadores de andén LED de ADIF, de una sola vía y un solo tren:
 *
 * - `lleida` (Lleida-Pirineus): reloj de agujas a la izquierda; «Hora»,
 *   «Tren» y «Destino» en LED ámbar; las paradas en una fila roja que se
 *   desplaza; «Vía» con el número grande y una franja verde a la derecha.
 *   Rótulos en castellano, la lengua de la comunidad si la hay e inglés.
 * - `cercanias` (Cercanías Madrid): franja verde y «VÍA» con el número a la
 *   izquierda; los minutos que faltan («1 min»), «CERCANIAS C7», el destino
 *   y las paradas, todo en LED naranja.
 */
import type { Train } from "../api";
import { plain } from "../adifled/railboard";
import { callsAfter } from "../destinoteca/railboard";
import { caseGlyph, minutesLeft } from "../aesys/board";
import { productLabel } from "../productNames";

export type AndenModel = "lleida" | "cercanias";

export const andenModelOf = (value: unknown): AndenModel =>
  String(value ?? "").trim().toLowerCase() === "lleida" ? "lleida" : "cercanias";

/** Hora del tren: la prevista si va con retraso. */
export function timeText(train: Train): string {
  const late = train.expected_time && train.expected_time !== train.scheduled_time;
  return String((late ? train.expected_time : train.scheduled_time) || train.expected_time || "").slice(0, 5);
}

/** En el de Cercanías, los minutos que faltan si son menos de una hora; si no, la hora. */
export function cercaniasTime(train: Train, now: Date): string {
  const min = minutesLeft(train, now);
  return min < 60 ? `${min} min` : timeText(train);
}

/** Solo la línea para Cercanías («C7»); si no, producto y número: «REG.EXP 15521», «EUROMED 01071». */
export function trainText(train: Train): string {
  const code = plain(String(train.type_code ?? "").trim());
  const line = code.match(/^C-?(\d+[A-Z]?)$/);
  if (line) return `C${line[1]}`;
  const product = plain(productLabel(code, String(train.type_name ?? "").trim(), 15));
  return [product, plain(String(train.number ?? "").trim())].filter(Boolean).join(" ");
}

export const destinationText = (train: Train) => plain(String(train.destination ?? "")).replace(/\s+/g, " ").trim();

/** Fila de las paradas: las que quedan hasta el destino («LA SECA, REUS, ...»); sin paradas, las observaciones. */
export function stopsText(train: Train, station: string, model: AndenModel): string {
  const names = callsAfter(train, station).map((c) => plain(c.place.name).trim()).filter(Boolean);
  if (names.length) return names.join(model === "lleida" ? ", " : " - ");
  return plain(String(train.observations ?? "")).replace(/\s+/g, " ").trim();
}

/** Columnas de 7 puntos de un texto (5 por carácter y 1 de separación), con minúsculas. */
export function strip(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) out.push(...caseGlyph(ch), 0);
  return out;
}
