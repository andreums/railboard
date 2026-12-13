// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-ave-madrid-barcelona.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
/**
 * The digits of the board's clock: dots of the same pitch as the rows', set
 * out as the seven segments of a digital clock, as photographed at Lleida
 * (2005, 2009). Each digit is 9 LEDs wide and 16 tall, its strokes two LEDs
 * thick, the upper and lower halves of the same height and the corners
 * square. The colon is no digit: it takes a narrow column of its own, two
 * LEDs wide.
 *
 * Columns are bit masks, bit 0 at the top.
 */
export const DIGIT_COLS = 9;
export const DIGIT_ROWS = 16;

type Segment = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

const span = (from: number, to: number): number => {
  let mask = 0;
  for (let r = from; r <= to; r++) mask |= 1 << r;
  return mask;
};

/** The dots of each segment, column by column. */
function segment(name: Segment): number[] {
  const cols = Array<number>(DIGIT_COLS).fill(0);
  const across = (rows: number) => {
    for (let c = 0; c < DIGIT_COLS; c++) cols[c]! |= rows;
  };
  const down = (from: number, to: number, left: boolean) => {
    for (const c of left ? [0, 1] : [7, 8]) cols[c]! |= span(from, to);
  };
  switch (name) {
    case 'a': across(span(0, 1)); break;
    case 'g': across(span(7, 8)); break;
    case 'd': across(span(14, 15)); break;
    case 'f': down(0, 8, true); break;
    case 'b': down(0, 8, false); break;
    case 'e': down(7, 15, true); break;
    case 'c': down(7, 15, false); break;
  }
  return cols;
}

const SEGMENTS: Record<string, Segment[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '1': ['b', 'c'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '4': ['f', 'g', 'b', 'c'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  '7': ['a', 'b', 'c'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'c', 'd', 'f', 'g'],
};

/** The columns of one digit; anything but a digit is dark. */
export function digit(char: string): number[] {
  const out = Array<number>(DIGIT_COLS).fill(0);
  for (const name of SEGMENTS[char] ?? []) segment(name).forEach((mask, c) => (out[c]! |= mask));
  return out;
}

/** Where the four digits and the colon start in the window, and how wide the colon is. */
const DIGIT_X = [2, 13, 29, 40];
const COLON = { x: 24, cols: 2, rows: [span(4, 5), span(10, 11)] };

/**
 * The window's columns for "HH:MM", `width` wide: hours before ten without
 * their zero, as photographed ("9:58"), and nothing at all without a time.
 */
export function clockBits(time: string, width: number): number[] {
  const out = Array<number>(width).fill(0);
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return out;
  const text = String(Number(match[1])).padStart(2, ' ') + match[2]!;
  [...text].forEach((char, i) => digit(char === ' ' ? '' : char).forEach((mask, c) => (out[DIGIT_X[i]! + c] = mask)));
  for (let c = 0; c < COLON.cols; c++) out[COLON.x + c] = COLON.rows[0]! | COLON.rows[1]!;
  return out;
}
