import { num } from '../svg';
import * as P from './proportional-data';
import * as S7 from './segments-7plus-data';
import * as S38 from './segments-38-data';
import * as S88 from './segments-88-data';
import * as S111 from './segments-111-data';
import { extentOf, readBits, type GeascriptCellFont, type GeascriptColumnFont, type Point, type SegmentLayout } from './types';

export * from './types';

/**
 * AEG's Geascript segment layouts for its Geavision liquid-crystal glass, as
 * AEG Gesellschaft für moderne Informationssysteme printed them in the
 * brochure «Geavision. LCD Komponenten / LCD Components», issue 2/2007:
 *
 * - Geascript 7+ (pp. 8-9): a seven-segment figure with two short bars
 *   inside it, a colon and a point (12 segments). The two-character cells
 *   that write «kW», «°C» or «€» are a layout of their own, not taken here.
 * - Geascript 38 (pp. 10-11): capitals and figures (38).
 * - Geascript 88 (pp. 12-13): capitals and lower case (88), and over them
 *   the accent row as drawn: three marks and the four strips beside them.
 * - Geascript 111 (pp. 14-15): capitals and lower case with descenders,
 *   and accents above (112 regions as drawn).
 * - Geascript Proportional (pp. 16-17): one column of 24 segments repeated
 *   along the glass, a character taking as many columns as it needs.
 *
 * Every outline comes from the brochure's vector drawings and nothing else:
 * a segment is a region closed by the strokes AEG drew for one character
 * box, and every box whose strokes are all there gives the same regions.
 * Where AEG drew a layout unevenly (the arcs at the left of the 111's
 * middle rows), it is kept as drawn.
 * The column was taken from the brochure's own vector drawing, in units of
 * the column's width; it carries no size, which changes from one glass to
 * another (the brochure lists them).
 *
 * The glyphs are only those the brochure prints, read segment by segment
 * from its yellow fills; a glyph whose accent could not be told apart from
 * another (grave or acute, drawn alike at that size) is left out. Nothing
 * here is reconstructed: a replica that needs more letters reads them from
 * its own photographs and keeps them apart, as the other faces of this
 * library do.
 *
 * The proportional glyphs agree segment for segment with those that the
 * CCCHH «buba» project read off a working display (A, E, N among them),
 * which confirms both the outline and the reading.
 */

function layout(id: string, segments: readonly (readonly Point[])[], height: number): SegmentLayout {
  return { id, segments, width: 1, height, extent: extentOf(segments) };
}

function cellFont(id: string, segments: readonly (readonly Point[])[], height: number, glyphs: Readonly<Record<string, string>>): GeascriptCellFont {
  const table = new Map(Object.entries(glyphs).map(([char, bits]) => [char, readBits(bits)]));
  return { id, layout: layout(id, segments, height), glyph: (char) => table.get(char), documented: [...table.keys()] };
}

export const geascript7Plus = cellFont('geascript-7plus', S7.SEGMENTS, S7.HEIGHT, S7.DOCUMENTED);
export const geascript38 = cellFont('geascript-38', S38.SEGMENTS, S38.HEIGHT, S38.DOCUMENTED);
export const geascript88 = cellFont('geascript-88', S88.SEGMENTS, S88.HEIGHT, S88.DOCUMENTED);
export const geascript111 = cellFont('geascript-111', S111.SEGMENTS, S111.HEIGHT, S111.DOCUMENTED);

/** The faces of one character a box. */
export const GEASCRIPT_CELL_FONTS = [geascript7Plus, geascript38, geascript88, geascript111] as const;

/** Top of the capitals to the baseline, in units of a column's width: the column's segments 1 to 21. */
export const PROPORTIONAL_CAP_HEIGHT = 7.636;

const columnsOf = (spec: Readonly<Record<string, readonly string[]>>) =>
  new Map(Object.entries(spec).map(([char, columns]) => [char, columns.map(readBits)]));
const ordinary = columnsOf(P.DOCUMENTED);
const wider = columnsOf(P.DOCUMENTED_WIDE);

export const geascriptProportional: GeascriptColumnFont = {
  id: 'geascript-proportional',
  layout: layout('geascript-proportional', P.COLUMN_SEGMENTS, extentOf(P.COLUMN_SEGMENTS).height),
  pitch: 1 + P.COLUMN_GAP,
  glyph: (char) => ordinary.get(char),
  wide: (char) => wider.get(char),
  documented: [...ordinary.keys()],
};

/** The outline of one segment placed at `at` and scaled by `scale`, as path data. */
export function segmentPath(segment: readonly Point[], at: { x: number; y: number }, scale: number): string {
  return `M${segment.map(([x, y]) => `${num(at.x + x * scale)} ${num(at.y + y * scale)}`).join('L')}z`;
}

/** Path data for the segments of a layout that are switched (`on`) or not, placed at `at`. */
export function layoutPaths(
  layout: SegmentLayout,
  lit: readonly boolean[],
  at: { x: number; y: number },
  scale: number,
): { on: string; off: string } {
  let on = '';
  let off = '';
  layout.segments.forEach((segment, i) => {
    const d = segmentPath(segment, at, scale);
    if (lit[i]) on += d;
    else off += d;
  });
  return { on, off };
}

/**
 * A text as columns of the proportional layout, characters one blank column
 * apart and a space as two (the brochure prints no space: two columns is a
 * choice). Characters the font lacks are left out.
 */
export function proportionalColumns(text: string, font: GeascriptColumnFont = geascriptProportional, space = 2): (readonly boolean[])[] {
  const blank = font.layout.segments.map(() => false);
  const out: (readonly boolean[])[] = [];
  for (const char of text) {
    if (char === ' ') {
      for (let i = 0; i < space; i++) out.push(blank);
      continue;
    }
    const columns = font.glyph(char);
    if (!columns) continue;
    if (out.length > 0 && out[out.length - 1] !== blank) out.push(blank);
    out.push(...columns);
  }
  return out;
}
