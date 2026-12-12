/**
 * Teleindicador de andén AESYS de Cercanías y Media Distancia (Renfe, por
 * ejemplo La Llosa, C-6): una matriz de LED de color de 192 × 32.
 *
 * - A la izquierda, un bloque encendido con el texto en negativo que alterna
 *   la línea («C-6») con los minutos que faltan («Min» y «7»).
 * - A la derecha, las paradas que quedan hasta el destino, una a una,
 *   alineadas a la derecha y subiendo de abajo arriba, junto a una marca azul
 *   en «L» (una línea que baja hasta un bloque).
 * - Antes de las paradas, una pantalla con «Destino», el destino, un
 *   separador y «Min» con los minutos.
 * - Sin tren, la hora (el panel real muestra además el logotipo de Renfe).
 * Es de LED de color: azul el bloque, los rótulos y la marca; blanco el texto.
 */
import type { Train } from "../api";
import { byServiceTime } from "../solari/railboard";
import { plain } from "../adifled/railboard";
import { callsAfter } from "../destinoteca/railboard";
import { glyph as upperGlyph, minutesTo } from "../metrovalencia/board";
import { telenorma5x7 } from "../destinoteca/hardware/fonts/telenorma-5x7";
import { telenormaCp437 } from "../destinoteca/hardware/fonts/telenorma-cp437";

/** Las letras ASCII tal cual (los rótulos «Destino», «Min» van en minúscula); lo demás, en mayúscula sin acentos. */
export const caseGlyph = (ch: string): number[] =>
  /^[ -~]$/.test(ch) ? telenorma5x7.columns(telenormaCp437.encode(ch)) : upperGlyph(ch);

export const COLS = 192;
export const ROWS = 32;
/** Columnas del bloque de la izquierda. */
export const BLOCK = 38;
/** La zona de las paradas: de la columna 42 a la 183; detrás, la marca azul. */
const TEXT_FROM = 42;
const TEXT_TO = 183;
const MARK = { col: 186, w: 6 };
/** Segundos de cada pantalla del bloque y de cada parada; lo que tarda en subir. */
export const TIMING = { block: 3, stop: 1.8, rise: 0.45 };

export type Grid = Uint8Array; // ROWS × COLS, 1 = encendido

export const emptyGrid = (): Grid => new Uint8Array(ROWS * COLS);
const set = (g: Grid, r: number, c: number, v = 1) => {
  if (r >= 0 && r < ROWS && c >= 0 && c < COLS) g[r * COLS + c] = v;
};

/** Escribe `text` con la fuente de 5×7 escalada (`sx`, `sy`); devuelve el ancho. */
export function drawText(g: Grid | null, text: string, col: number, row: number, sx = 2, sy = 2, gap = 2, value = 1, clip?: [number, number]): number {
  let x = col;
  for (const ch of text) {
    const cols = caseGlyph(ch);
    cols.forEach((bits, i) => {
      for (let r = 0; r < 7; r++) {
        if (!((bits >> r) & 1)) continue;
        for (let dx = 0; dx < sx; dx++)
          for (let dy = 0; dy < sy; dy++) {
            const c = x + i * sx + dx;
            if (g && (!clip || (c >= clip[0] && c <= clip[1]))) set(g, row + r * sy + dy, c, value);
          }
      }
    });
    x += 5 * sx + gap;
  }
  return Math.max(0, x - col - gap);
}

export const textWidth = (text: string, sx = 2, gap = 2) => drawText(null, text, 0, 0, sx, 1, gap);

/** El tren del panel: el próximo que no ha salido, de la vía pedida si la hay. */
export function aesysTrain(rows: Train[], platform: string | null | undefined, now: Date): Train | null {
  const wanted = String(platform ?? "").trim().toLowerCase();
  const live = byServiceTime(rows, now).filter((r) => r.status !== "Departed" && r.status !== "Arrived" && r.status !== "Cancelled");
  const pool = wanted ? live.filter((r) => String(r.platform ?? "").trim().toLowerCase() === wanted) : live;
  return pool[0] ?? null;
}

/** Paradas que quedan, en mayúsculas sin acentos, acabando en el destino. */
export function aesysStops(train: Train, station: string): string[] {
  const after = callsAfter(train, station).map((c) => c.place.name);
  const dest = String(train.destination ?? "").trim();
  return [...after, ...(dest && dest !== "—" ? [dest] : [])].map((s) => plain(s).replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** La línea del bloque: «C-6», «MD», «R-14»... */
export function lineText(train: Train): string {
  const code = plain(String(train.type_code ?? "").trim());
  const m = code.match(/^([A-Z]+)-?(\d+)$/);
  return m ? `${m[1]}-${m[2]}` : code || plain(String(train.type_name ?? "")).slice(0, 4);
}

/** Minutos para la salida (redondeado hacia abajo, nunca negativo). */
export function minutesLeft(train: Train, now: Date): number {
  const late = train.expected_time && train.expected_time !== train.scheduled_time;
  const time = String((late ? train.expected_time : train.scheduled_time) || train.expected_time || "");
  const m = minutesTo(time, now);
  return Number.isFinite(m) ? Math.max(0, Math.floor(m)) : 0;
}

/** Colores de los puntos: 0 apagado, 1 blanco, 2 azul (bloque, rótulos, marca de la parada). */
export const OFF = 0, WHITE = 1, BLUE = 2;

function fillBlock(g: Grid): void {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < BLOCK; c++) set(g, r, c, BLUE);
}

/** La línea en el bloque azul, en blanco: «C-6»; en letra pequeña si no cabe. */
function drawLine(g: Grid, train: Train): void {
  const line = lineText(train);
  const big = textWidth(line, 2, 1) <= BLOCK - 2;
  const w = big ? textWidth(line, 2, 1) : textWidth(line, 1, 1);
  drawText(g, line, Math.floor((BLOCK - w) / 2), big ? 9 : 12, big ? 2 : 1, big ? 2 : 1, 1, WHITE);
}

/** El bloque mientras pasan las paradas: alterna la línea con «Min» y los minutos. */
function drawBlock(g: Grid, train: Train, now: Date, t: number): void {
  fillBlock(g);
  if (Math.floor(t / TIMING.block) % 2 === 0) return drawLine(g, train);
  const min = minutesLeft(train, now);
  const top = min > 99 ? "Hora" : "Min";
  const value = min > 99 ? String(train.expected_time || train.scheduled_time || "").slice(0, 5) : String(min);
  drawText(g, top, Math.floor((BLOCK - textWidth(top, 1, 1)) / 2), 3, 1, 1, 1, WHITE);
  const big = textWidth(value, 2, 2) <= BLOCK - 2;
  const w = big ? textWidth(value, 2, 2) : textWidth(value, 1, 1);
  drawText(g, value, Math.floor((BLOCK - w) / 2), big ? 14 : 18, big ? 2 : 1, big ? 2 : 1, big ? 2 : 1, WHITE);
}

/** Escribe `text` alineado a la derecha en `to`, letra doble si cabe en `room` columnas; si no, estrecha y alta. */
function drawFitted(g: Grid, text: string, to: number, room: number, row: number, value: number, clip: [number, number], alignLeft = false): void {
  const big = textWidth(text, 2, 2) <= room;
  const shown = big ? text : fitNarrow(text, room);
  const w = big ? textWidth(shown, 2, 2) : textWidth(shown, 1, 1);
  const col = alignLeft ? to - room + 1 : to + 1 - w;
  drawText(g, shown, col, row, big ? 2 : 1, 2, big ? 2 : 1, value, clip);
}

/** Una parada, en blanco, alineada a la derecha junto a la marca azul. */
function drawStop(g: Grid, name: string, row: number): void {
  drawFitted(g, name, TEXT_TO, TEXT_TO - TEXT_FROM + 1, row, WHITE, [TEXT_FROM, TEXT_TO]);
}

/** La marca azul de la parada: una línea que baja desde arriba hasta un bloque a la altura de la letra. */
function drawMark(g: Grid): void {
  for (let r = 0; r <= STOP_ROW + 13; r++) for (let c = 0; c < 2; c++) set(g, r, MARK.col + c, BLUE);
  for (let r = STOP_ROW + 6; r <= STOP_ROW + 13; r++) for (let c = 0; c < MARK.w; c++) set(g, r, MARK.col + c, BLUE);
}

const fitNarrow = (name: string, room: number) => {
  let s = name;
  while (s.length > 1 && textWidth(s, 1, 1) > room) s = s.slice(0, -1);
  return s;
};

/** Fila de la parada en curso (la mitad de abajo); al cambiar, la de fuera sube a la de arriba y desaparece. */
const STOP_ROW = 16;
const RISE = 16;

/** Pantalla de destino: bloque con la línea, «Destino» y el destino, separador y «Min» con los minutos. */
const SEP = 158;
function drawDestination(g: Grid, train: Train, now: Date): void {
  fillBlock(g);
  drawLine(g, train);
  drawText(g, "Destino", TEXT_FROM, 3, 1, 1, 1, BLUE);
  const dest = plain(String(train.destination ?? "")).replace(/\s+/g, " ").trim();
  drawFitted(g, dest, SEP - 4, SEP - 4 - TEXT_FROM + 1, 14, WHITE, [TEXT_FROM, SEP - 3], true);
  for (let r = 1; r < ROWS - 1; r++) set(g, r, SEP, BLUE);
  const min = minutesLeft(train, now);
  const top = min > 99 ? "Hora" : "Min";
  const value = min > 99 ? String(train.expected_time || train.scheduled_time || "").slice(0, 5) : String(min);
  const mid = Math.floor((SEP + 1 + COLS) / 2);
  drawText(g, top, mid - Math.floor(textWidth(top, 1, 1) / 2), 3, 1, 1, 1, BLUE);
  const big = textWidth(value, 2, 2) <= COLS - SEP - 3;
  const w = big ? textWidth(value, 2, 2) : textWidth(value, 1, 1);
  drawText(g, value, mid - Math.floor(w / 2), 14, big ? 2 : 1, 2, big ? 2 : 1, WHITE);
}

/** Duración de la pantalla de destino y de una vuelta por las paradas. */
export function cycleLength(stops: number): { destination: number; total: number } {
  const destination = 5;
  return { destination, total: destination + Math.max(1, stops) * (TIMING.stop + TIMING.rise) };
}

/** El panel entero en el segundo `t` (desde que se montó). */
export function aesysGrid(train: Train | null, stops: string[], now: Date, t: number, notice = "", noticeOffset = 0): Grid {
  const g = emptyGrid();
  if (!train) {
    // Sin tren: la hora a la derecha; los avisos, si los hay, pasan por la izquierda.
    const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    drawText(g, clock, TEXT_TO + 1 - textWidth(clock, 2, 2), 9, 2, 2, 2, WHITE);
    if (notice) {
      const right = 120;
      const w = textWidth(notice, 2, 2);
      const start = right - (Math.floor(noticeOffset) % (w + right));
      drawText(g, notice, start, 9, 2, 2, 2, WHITE, [0, right - 1]);
    }
    return g;
  }
  const list = stops.length ? stops : [""];
  const { destination, total } = cycleLength(list.length);
  const at = t % total;
  if (at < destination) {
    drawDestination(g, train, now);
    return g;
  }
  const st = at - destination;
  drawBlock(g, train, now, st);
  drawMark(g);
  const cycle = TIMING.stop + TIMING.rise;
  const i = Math.min(list.length - 1, Math.floor(st / cycle));
  const into = st - i * cycle;
  if (i === list.length - 1 || into < TIMING.stop) {
    drawStop(g, list[i]!, STOP_ROW);
  } else {
    const shift = Math.round(((into - TIMING.stop) / TIMING.rise) * RISE);
    drawStop(g, list[i]!, STOP_ROW - shift);
    drawStop(g, list[i + 1]!, STOP_ROW + RISE - shift);
  }
  return g;
}
/** Trazado SVG de los puntos de la rejilla con valor `value`. */
export function gridPath(g: Grid, x: number, y: number, pitch: number, dot: number, value = 1): string {
  let d = "";
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (g[r * COLS + c] === value) d += `M${(x + c * pitch).toFixed(1)},${(y + r * pitch).toFixed(1)}h${dot}v${dot}h-${dot}z`;
  return d;
}
