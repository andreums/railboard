/**
 * Teleindicador de andén AESYS de Cercanías y Media Distancia (Renfe, por
 * ejemplo La Llosa, C-6): una matriz de LED de color de 192 × 32.
 *
 * - A la izquierda, fijo, el bloque con la línea («R1», «C-6») en blanco
 *   sobre el color de la línea.
 * - Primero, «Destino» y el destino (en dos líneas si no cabe), un separador
 *   y «Min» con los minutos que faltan.
 * - Luego todo sube y pasan las paradas que quedan, una sola a la vez, en
 *   mayúsculas, alineadas a la derecha y en dos líneas si no caben en una
 *   («VIRGEN DEL» / «ROCIO»). Cada una se queda quieta un momento y sube para
 *   dejar paso a la siguiente. A la derecha, una línea vertical con una
 *   banderita a la altura de cada parada. Tras la última vuelve a subir la
 *   pantalla de destino.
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
  return [...after, ...(dest && dest !== "—" ? [dest] : [])].map(stopName).filter(Boolean);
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

/** Colores de los puntos: 0 apagado, 1 blanco, 2 el color de la línea (bloque, rótulos, marca de la parada). */
export const OFF = 0, WHITE = 1, BLUE = 2;

const fitNarrow = (name: string, room: number) => {
  let s = name;
  while (s.length > 1 && textWidth(s, 1, 1) > room) s = s.slice(0, -1);
  return s;
};

/** El bloque de la línea, fijo a la izquierda: «R1», «C-6» en blanco sobre el color de la línea. */
function drawBlock(g: Grid, train: Train): void {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < BLOCK; c++) set(g, r, c, BLUE);
  const line = lineText(train);
  const big = textWidth(line, 2, 1) <= BLOCK - 2;
  const w = big ? textWidth(line, 2, 1) : textWidth(line, 1, 1);
  drawText(g, line, Math.floor((BLOCK - w) / 2), big ? 9 : 12, big ? 2 : 1, big ? 2 : 1, 1, WHITE);
}

/** Escribe `text` desde `from` (o alineado a la derecha en `to`), letra doble si cabe; si no, estrecha y alta. */
function drawFitted(g: Grid, text: string, from: number, to: number, row: number, value: number, alignRight: boolean): void {
  const room = to - from + 1;
  const big = textWidth(text, 2, 2) <= room;
  const shown = big ? text : fitNarrow(text, room);
  const w = big ? textWidth(shown, 2, 2) : textWidth(shown, 1, 1);
  drawText(g, shown, alignRight ? to + 1 - w : from, row, big ? 2 : 1, 2, big ? 2 : 1, value, [from, to]);
}

/** Corta el destino en dos líneas por palabras: «L'HOSPITALET DE» / «LLOBREGAT». */
export function wrapTwo(text: string, room: number): [string, string] {
  const words = text.split(" ");
  let first = "";
  while (words.length && textWidth(first ? `${first} ${words[0]}` : words[0]!, 1, 1) <= room) first = first ? `${first} ${words.shift()}` : words.shift()!;
  if (!first) first = fitNarrow(words.shift() ?? "", room);
  return [first, fitNarrow(words.join(" "), room)];
}

/** Separador de la pantalla de destino y la columna de los minutos. */
const SEP = 158;

/** La pantalla de destino a partir de la fila `top` (puede quedar fuera por arriba al subir). */
function drawDestination(g: Grid, train: Train, now: Date, top: number): void {
  drawText(g, "Destino", TEXT_FROM, top + 1, 1, 1, 1, BLUE);
  const dest = plain(String(train.destination ?? "")).replace(/\s+/g, " ").trim();
  const room = SEP - 4 - TEXT_FROM + 1;
  if (textWidth(dest, 1, 1) <= room) {
    drawFitted(g, dest, TEXT_FROM, SEP - 4, top + 14, WHITE, false);
  } else {
    const [a, b] = wrapTwo(dest, room);
    drawText(g, a, TEXT_FROM, top + 12, 1, 1, 1, WHITE);
    drawText(g, b, TEXT_FROM, top + 22, 1, 1, 1, WHITE);
  }
  for (let r = top + 1; r < top + ROWS - 1; r++) set(g, r, SEP, BLUE);
  const min = minutesLeft(train, now);
  const label = min > 99 ? "Hora" : "Min";
  const value = min > 99 ? String(train.expected_time || train.scheduled_time || "").slice(0, 5) : String(min);
  const mid = Math.floor((SEP + 1 + COLS) / 2);
  drawText(g, label, mid - Math.floor(textWidth(label, 1, 1) / 2), top + 1, 1, 1, 1, BLUE);
  const big = textWidth(value, 2, 2) <= COLS - SEP - 3;
  const w = big ? textWidth(value, 2, 2) : textWidth(value, 1, 1);
  drawText(g, value, mid - Math.floor(w / 2), top + 13, big ? 2 : 1, 2, big ? 2 : 1, WHITE);
}

/** Cada parada ocupa el panel entero: se ve una sola a la vez, centrada, y para pasar a la siguiente todo sube. */
const STOP_PITCH = ROWS;
/** Fila de arriba de la letra de una parada de una línea (14 filas de alto, centrada). */
const STOP_TEXT_ROW = 9;
/** Filas de la banderita de la marca, dentro de la pantalla de cada parada. */
const FLAG = { top: 12, bottom: 19 };

/**
 * Una parada en su pantalla, alineada a la derecha: en letra doble si cabe en
 * una línea; si no, en dos líneas («VIRGEN DEL» / «ROCIO»); si tampoco, en
 * letra estrecha.
 */
function drawStopScreen(g: Grid, name: string, top: number): void {
  const room = TEXT_TO - TEXT_FROM + 1;
  const clip: [number, number] = [TEXT_FROM, TEXT_TO];
  const right = (text: string, row: number, sx: number, gap: number) =>
    drawText(g, text, TEXT_TO + 1 - textWidth(text, sx, gap), row, sx, 2, gap, WHITE, clip);
  if (textWidth(name, 2, 2) <= room) return void right(name, top + STOP_TEXT_ROW, 2, 2);
  const words = name.split(" ");
  for (let cut = words.length - 1; cut > 0; cut--) {
    const a = words.slice(0, cut).join(" ");
    const b = words.slice(cut).join(" ");
    if (textWidth(a, 2, 2) <= room && textWidth(b, 2, 2) <= room) {
      right(a, top + 1, 2, 2);
      right(b, top + 17, 2, 2);
      return;
    }
  }
  if (textWidth(name, 1, 1) <= room) return void right(name, top + STOP_TEXT_ROW, 1, 1);
  const [a, b] = wrapTwo(name, room);
  right(a, top + 1, 1, 1);
  right(b, top + 17, 1, 1);
}
/** Filas por segundo de la subida entre pantalla y pantalla. */
export const RISE_SPEED = 40;
/** Segundos quieta la pantalla de destino y cada parada. */
export const HOLD = { destination: 6, stop: 1.5, last: 1.5 };

/** Las paradas, en mayúsculas sin acentos: «VIRGEN DEL ROCIO». */
export const stopName = (name: string) => plain(name).replace(/\s+/g, " ").trim();

/**
 * Fila de la tira virtual (destino, paradas, destino otra vez) que está arriba
 * del panel en el segundo `t`: quieta en el destino y luego subiendo, sin
 * pararse un momento en cada parada; al llegar al segundo destino vuelve a empezar.
 */
export function windowTop(t: number, stops: number): number {
  const stopsAt = Array.from({ length: stops }, (_, k) => ROWS + k * STOP_PITCH);
  const rests = [0, ...stopsAt];
  const holds = [HOLD.destination, ...stopsAt.map((_, k) => (k === stops - 1 ? HOLD.last : HOLD.stop))];
  const end = ROWS + stops * STOP_PITCH;
  const legs = rests.map((pos, i) => {
    const next = i + 1 < rests.length ? rests[i + 1]! : end;
    return { pos, hold: holds[i]!, move: (next - pos) / RISE_SPEED };
  });
  const cycle = legs.reduce((sum, l) => sum + l.hold + l.move, 0);
  let at = ((t % cycle) + cycle) % cycle;
  for (const leg of legs) {
    if (at < leg.hold) return leg.pos;
    at -= leg.hold;
    if (at < leg.move) return leg.pos + Math.round(at * RISE_SPEED);
    at -= leg.move;
  }
  return 0;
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
  drawBlock(g, train);
  const list = stops.map(stopName);
  const top = windowTop(t, list.length);
  // La tira: destino, paradas y otra vez el destino, para que el ciclo empalme subiendo.
  drawDestination(g, train, now, -top);
  list.forEach((name, k) => drawStopScreen(g, name, ROWS + k * STOP_PITCH - top));
  drawDestination(g, train, now, ROWS + list.length * STOP_PITCH - top);
  // La marca: una línea vertical con una banderita a la altura de cada parada,
  // que sube con ella (en la subida se ven dos y forman un «[»).
  if (list.length && top > ROWS / 2 && top < ROWS + list.length * STOP_PITCH + ROWS / 2) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < 2; c++) set(g, r, MARK.col + c, BLUE);
    list.forEach((_, k) => {
      const at = ROWS + k * STOP_PITCH - top;
      for (let r = at + FLAG.top; r <= at + FLAG.bottom; r++) for (let c = 0; c < MARK.w; c++) set(g, r, MARK.col + c, BLUE);
    });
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
