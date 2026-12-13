/** A point of a segment's outline, in units of the width of one character (or one column). */
export type Point = readonly [number, number];

/**
 * The glass of one Geascript layout: the outlines of its segments, every
 * one a closed polygon, x to the right and y down from the top-left corner
 * of the character box (the top of the capitals, for the proportional
 * column). Accents above the box have negative y.
 */
export interface SegmentLayout {
  id: string;
  segments: readonly (readonly Point[])[];
  /** Width of the box a character is drawn in: 1, the unit of the outlines. */
  width: number;
  /** Height of that box. */
  height: number;
  /** The smallest box around every segment, accents and colons included. */
  extent: { x: number; y: number; width: number; height: number };
}

/**
 * A Geascript face for one character a box: which segments each glyph
 * switches, one `#` or `.` per segment, in the order of the layout.
 */
export interface GeascriptCellFont {
  id: string;
  layout: SegmentLayout;
  /** The switched segments of a character, or undefined if the face has no such glyph. */
  glyph(char: string): readonly boolean[] | undefined;
  /** Characters the brochure prints, and so are known. */
  documented: readonly string[];
}

/**
 * Geascript Proportional: the same column repeated along the glass, a
 * character taking as many columns as it needs. A glyph is one string of
 * segments per column.
 */
export interface GeascriptColumnFont {
  id: string;
  layout: SegmentLayout;
  /** Distance from one column to the next, in units of a column's width. */
  pitch: number;
  /** The columns of a character's ordinary form. */
  glyph(char: string): readonly (readonly boolean[])[] | undefined;
  /** Its wider form, where one is documented. */
  wide(char: string): readonly (readonly boolean[])[] | undefined;
  documented: readonly string[];
}

/** Reads a string of `#` and `.` (spaces ignored) as switched segments. */
export function readBits(spec: string): boolean[] {
  return Array.from(spec.replace(/\s+/g, ''), (char) => char === '#');
}

export function extentOf(segments: readonly (readonly Point[])[]): SegmentLayout['extent'] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const segment of segments) {
    for (const [x, y] of segment) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
