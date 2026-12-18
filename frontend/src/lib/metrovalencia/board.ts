/**
 * Teleindicador de andén de Metrovalencia (FGV): reloj LED rojo arriba,
 * «Hores · Destinació · Via» en amarillo y dos trenes, cada uno en una línea
 * de 20 caracteres: «10:51 5 MARITIM    2» (hora, línea, destino, vía).
 *
 * Dos tipos, según las fotos de las estaciones subterráneas:
 * - `lcd`: módulos de cristal líquido, un carácter amarillo por celda, con
 *   una fila LED magenta de avisos debajo y el rótulo de FGV.
 * - `led`: una matriz LED naranja continua y el reloj con «:».
 * - `rojo`: el de los andenes de superficie, todo de LED rojos: cuatro trenes
 *   («21:41 2 PATERNA»: hora, línea, destino) y una fila de avisos debajo,
 *   sin rótulos ni reloj.
 * - `rojo_reloj`: LED rojos con «HORA · LÍNIA · DESTINACIÓ» en una franja
 *   arriba, cuatro trenes y el reloj en la fila de abajo, que alterna con los
 *   avisos u observaciones.
 *
 * Diseño propio de railboard; solo se reutiliza la fuente de 5×7 puntos de
 * Telenorma (lib/destinoteca, licencia MIT).
 */
import type { Train } from "../api";
import { byServiceTime } from "../solari/railboard";
import { plain } from "../adifled/railboard";
import { telenorma5x7 } from "../destinoteca/hardware/fonts/telenorma-5x7";
import { telenormaCp437 } from "../destinoteca/hardware/fonts/telenorma-cp437";
import { displayNow } from "../simClock";

export type MetroType = "lcd" | "led" | "rojo" | "rojo_reloj";

export const CELLS = 20;
export const ROWS = 2;
/** Celdas de cada campo: hora 0-4, línea 6-7, destino 8-18, vía 19. */
export const FIELDS = { time: 0, line: 6, dest: 8, destCells: 11, via: 19 } as const;

export interface MetroRow {
  time: string;
  line: string;
  dest: string;
  via: string;
  /** El tren está entrando o sale ya: la fila parpadea. */
  approaching: boolean;
  /** Observaciones del tren, para la fila de debajo. */
  remarks: string;
}

/** Minutos que faltan para la salida (con el día siguiente si la hora ya pasó hace más de 6 h). */
export function minutesTo(time: string, now: Date): number {
  if (!time) return Infinity;
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  let diff = minutesOf(time) - nowMin;
  if (diff < -360) diff += 1440;
  return diff;
}

/** Se considera que el tren se acerca si está embarcando o le queda un minuto o menos. */
export const APPROACH_MIN = 1;

const clean = (v?: string | null): string => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};
const hhmm = (v?: string | null): string => {
  const m = clean(v).match(/^(\d{1,2})[:.](\d{2})/);
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : "";
};
const minutesOf = (t: string): number => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : NaN);

/** El número de línea: «L5», «5», «Línia 10», «MV-3» → «5», «10», «3». */
export function lineOf(train: Pick<Train, "type_code" | "type_name">): string {
  for (const v of [train.type_code, train.type_name]) {
    const m = clean(v).match(/(?:^|[^\d])(\d{1,2})$/) ?? clean(v).match(/^(\d{1,2})$/);
    if (m) return m[1]!;
  }
  return "";
}

/** Destino en 11 celdas: palabras enteras si caben; si no, cortado. Sin acentos, como el panel. */
/** Abreviaturas de los paneles: «Torrent Avinguda» → «TORRENT AV.». */
const ABBREVIATIONS: [RegExp, string][] = [[/\b(AVINGUDA|AVENIDA)\b/g, "AV."]];

export function destText(value: string, cells: number = FIELDS.destCells): string {
  let s = plain(clean(value)).replace(/\s+/g, " ");
  for (const [re, short] of ABBREVIATIONS) s = s.replace(re, short);
  if (s.length <= cells) return s;
  const words = s.split(/[\s]+/);
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > cells) break;
    out = next;
  }
  return out || s.slice(0, cells);
}

export function metroRow(train: Train, now: Date = displayNow()): MetroRow {
  const scheduled = hhmm(train.scheduled_time);
  const expected = hhmm(train.expected_time);
  // El panel da la hora a la que sale el tren: la prevista, si va con retraso.
  const late = expected && scheduled && ((minutesOf(expected) - minutesOf(scheduled) + 1440) % 1440) < 720 && expected !== scheduled;
  const via = clean(train.platform).match(/\d+/)?.[0] ?? "";
  const time = late ? expected : scheduled || expected;
  const approaching = train.status === "Boarding" || train.status === "ImminentDeparture" || train.status === "Arriving" || minutesTo(time, now) <= APPROACH_MIN;
  const remarks = plain(clean(train.observations)).replace(/\s+/g, " ").trim();
  return { time, line: lineOf(train), dest: destText(train.destination), via: via.slice(-1), approaching, remarks };
}

/** Los dos próximos trenes que salen, por hora. */
export function metroRows(rows: Train[], now: Date = displayNow(), count: number = ROWS): MetroRow[] {
  return byServiceTime(rows, now)
    .filter((r) => r.status !== "Departed" && r.status !== "Arrived" && r.status !== "Cancelled")
    .slice(0, count)
    .map((t) => metroRow(t, now));
}

/** Los 20 caracteres de una línea del panel. */
export function rowText(row: MetroRow | undefined): string {
  const cells = Array<string>(CELLS).fill(" ");
  if (!row) return cells.join("");
  const put = (at: number, text: string) => [...text].forEach((ch, i) => at + i < CELLS && (cells[at + i] = ch));
  put(FIELDS.time, row.time);
  put(FIELDS.line, row.line.slice(0, 2));
  put(FIELDS.dest, row.dest.slice(0, FIELDS.destCells));
  put(FIELDS.via, row.via);
  return cells.join("");
}

/** Una línea del panel rojo: «21:41 2 PATERNA», sin vía; el destino, hasta 14 caracteres. */
export function redRowText(row: MetroRow | undefined): string {
  if (!row) return "";
  return [row.time, row.line || " ", row.dest].join(" ").trimEnd();
}

// --- Puntos -----------------------------------------------------------------------

/** Las 5 columnas de 7 puntos de un carácter (bit 0 arriba). */
export function glyph(ch: string): number[] {
  return telenorma5x7.columns(telenormaCp437.encode(telenormaCp437.fold(ch)));
}

/** Una tira de columnas: 5 por carácter y 1 de separación. */
export function textStrip(text: string): number[] {
  const out: number[] = [];
  for (const ch of plain(text)) out.push(...glyph(ch), 0);
  return out;
}

/** La ventana de `cols` columnas de un texto que entra por la derecha y sale por la izquierda. */
export function scrollWindow(strip: number[], cols: number, offset: number): number[] {
  const total = strip.length + cols;
  const start = ((Math.floor(offset) % total) + total) % total;
  return Array.from({ length: cols }, (_, c) => strip[c - (cols - start)] ?? 0);
}

/**
 * Los puntos encendidos de unas columnas como un trazado de cuadrados de
 * `dot` de lado, con paso `pitch`, desde (x, y).
 */
export function dotsPath(columns: number[], x: number, y: number, pitch: number, dot: number, rows = 7): string {
  let d = "";
  columns.forEach((bits, c) => {
    for (let r = 0; r < rows; r++) {
      if ((bits >> r) & 1) d += `M${(x + c * pitch).toFixed(2)},${(y + r * pitch).toFixed(2)}h${dot}v${dot}h-${dot}z`;
    }
  });
  return d;
}

/**
 * Fila de debajo: los avisos del display o, sin avisos, las observaciones de
 * los trenes que se anuncian, separadas por « - ».
 */
export function bottomText(notices: string[], rows: MetroRow[]): string {
  const n = notices.map((t) => plain(t).trim()).filter(Boolean);
  if (n.length) return n.join(" - ");
  return rows.map((r) => r.remarks).filter(Boolean).join(" - ");
}

/** Reloj «HH:MM»; el separador parpadea, encendido en los segundos pares y apagado en los impares. */
export function clockText(now: Date, colonOn = true): string {
  const parts = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" }).formatToParts(now);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}${colonOn ? ":" : " "}${m}`;
}
