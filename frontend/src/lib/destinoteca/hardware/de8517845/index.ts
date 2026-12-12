import type { Point, SegmentLayout } from '../geascript/types';
import { extentOf, readBits } from '../geascript/types';

/**
 * The column of segments of Licentia's utility model DE 85 17 845 U1,
 * «Flüssigkristallanzeige unter Verwendung aneinanderreihbarer Moduln»
 * (filed 14 June 1985, AEG's internal reference B 85/23): a liquid-crystal
 * display for stations, airports and fairs, built of identical vertical
 * columns («Vertikal-Kolonnen») set close together, several of which write
 * one character, so that text can be set in proportional letters with
 * capitals, lower case, descenders and umlauts.
 *
 * Fig. 2 of the model draws one column of 22 segments in eight bands, top
 * to bottom:
 *
 * - a: a pointed arch rising from the band's foot to the top of the column,
 *   with the two corners beside it (3 segments);
 * - b: two diagonals from the top corners meeting at the foot's middle (3);
 * - c: a pointed arch again (3);
 * - d: two diagonals as in b (3);
 * - e: a short bar split down the middle (2);
 * - f: two diagonals from the foot's corners meeting at the top's middle (3);
 * - g: an inverted pointed arch, from the top corners down to the foot's
 *   middle (3);
 * - h: the descender, cut by a curve from its bottom-left corner to its
 *   top-right one (2).
 *
 * The heights below were measured on that figure (a fax-quality copy from
 * the DPMA), as fractions of the height from the top of the column to the
 * foot of band g, the height of a capital. The model gives no sizes beyond a
 * module "about DIN A4" with at least 20 columns. The column is drawn as
 * wide as one unit; a module sets its height (`capHeight`), which in the
 * figure is 5.8 times the width of the column and 5.1 times the distance
 * from one column to the next.
 *
 * Segments are numbered band by band, left to right: a1 a2 a3, b1 b2 b3,
 * c1 c2 c3, d1 d2 d3, e1 e2, f1 f2 f3, g1 g2 g3, h1 h2 (h1 above and to the
 * left of the curve). A column is written as a string of 22 `#` or `.` in
 * that order, grouped by band: `### ### ### ### ## ### ### ..`.
 */

/** Where each band ends, as a share of the height of a capital (top of a to foot of g). */
export const DE8517845_BANDS = {
  a: 0.145,
  b: 0.259,
  c: 0.417,
  d: 0.578,
  e: 0.679,
  f: 0.837,
  g: 1,
  h: 1.13,
} as const;

/** Segment names, in the order a column string lists them. */
export const DE8517845_SEGMENTS = [
  'a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3', 'd1', 'd2', 'd3',
  'e1', 'e2', 'f1', 'f2', 'f3', 'g1', 'g2', 'g3', 'h1', 'h2',
] as const;

const STEPS = 10;

/**
 * One side of a pointed arch with its foot at `foot` and its tip at `tip`,
 * from the foot to the tip: an elliptical arc centred on the opposite
 * corner, upright at the foot, as the figure draws it.
 */
function archSide(foot: number, tip: number, left: boolean): Point[] {
  const rise = (foot - tip) / Math.sin(Math.PI / 3);
  const out: Point[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = ((Math.PI / 3) * i) / STEPS;
    const x = 1 - Math.cos(t);
    out.push([left ? x : 1 - x, foot - rise * Math.sin(t)]);
  }
  return out;
}

/** The descender's curve, from (0, bottom) to (1, top): a quarter ellipse centred on (0, top). */
function descenderCurve(top: number, bottom: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = ((Math.PI / 2) * i) / STEPS;
    out.push([Math.sin(t), top + (bottom - top) * Math.cos(t)]);
  }
  return out;
}

/** The 22 segments in units of the column's width, a capital `capHeight` tall. */
export function de8517845Segments(capHeight: number): Point[][] {
  const B = DE8517845_BANDS;
  const y = (share: number): number => share * capHeight;
  const scale = (points: Point[]): Point[] => points.map(([px, py]) => [px, y(py)]);
  // Arches: rising (tip up) in a and c, falling (tip down) in g.
  const up = (top: number, foot: number) => ({ left: archSide(foot, top, true), right: archSide(foot, top, false) });
  const a = up(0, B.a);
  const c = up(B.b, B.c);
  // An arch whose foot lies above its tip falls: g's runs down from the top corners.
  const gLeft = archSide(B.f, B.g, true);
  const gRight = gLeft.map(([px, py]) => [1 - px, py] as Point);
  const h = descenderCurve(B.g, B.h);
  const rev = (points: Point[]): Point[] => [...points].reverse();
  const segments: Point[][] = [
    // a: corner, arch, corner.
    [[0, 0], [0.5, 0], ...rev(a.left).slice(1, -1), [0, B.a]],
    [...a.left, ...rev(a.right).slice(1)],
    [[0.5, 0], [1, 0], [1, B.a], ...a.right.slice(1, -1)],
    // b: two diagonals meeting at the foot's middle.
    [[0, B.a], [0.5, B.b], [0, B.b]],
    [[0, B.a], [1, B.a], [0.5, B.b]],
    [[1, B.a], [1, B.b], [0.5, B.b]],
    // c: corner, arch, corner.
    [[0, B.b], [0.5, B.b], ...rev(c.left).slice(1, -1), [0, B.c]],
    [...c.left, ...rev(c.right).slice(1)],
    [[0.5, B.b], [1, B.b], [1, B.c], ...c.right.slice(1, -1)],
    // d: as b.
    [[0, B.c], [0.5, B.d], [0, B.d]],
    [[0, B.c], [1, B.c], [0.5, B.d]],
    [[1, B.c], [1, B.d], [0.5, B.d]],
    // e: a bar split down the middle.
    [[0, B.d], [0.5, B.d], [0.5, B.e], [0, B.e]],
    [[0.5, B.d], [1, B.d], [1, B.e], [0.5, B.e]],
    // f: two diagonals from the foot's corners to the top's middle.
    [[0, B.e], [0.5, B.e], [0, B.f]],
    [[0.5, B.e], [1, B.f], [0, B.f]],
    [[0.5, B.e], [1, B.e], [1, B.f]],
    // g: corner, inverted arch, corner.
    [[0, B.f], ...gLeft.slice(1), [0, B.g]],
    [...gLeft, ...rev(gRight).slice(1)],
    [[1, B.f], [1, B.g], ...rev(gRight).slice(0, -1)],
    // h: above and left of the curve, then below and right of it.
    [[0, B.g], [1, B.g], ...rev(h).slice(1)],
    [[1, B.g], [1, B.h], ...h.slice(0, -1)],
  ];
  return segments.map(scale);
}

/** The column as a layout, a capital `capHeight` column widths tall (5.8 in the model's figure). */
export function de8517845Column(capHeight = 5.8): SegmentLayout {
  const segments = de8517845Segments(capHeight);
  return { id: 'de8517845', segments, width: 1, height: capHeight * DE8517845_BANDS.h, extent: extentOf(segments) };
}

/**
 * A column string as switched segments. The descender's two may be left
 * out; spaces are ignored.
 */
export function readColumn(spec: string): boolean[] {
  const bits = readBits(spec);
  if (bits.length === 20) bits.push(false, false);
  if (bits.length !== 22) throw new Error(`DE 85 17 845 column: ${bits.length} segments in «${spec}»`);
  return bits;
}
