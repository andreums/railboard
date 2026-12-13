// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca).
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
// De src/lib/hardware/fonts/proportional.ts (solo lo que usa el tablero).
/**
 * Proportional dot fonts: glyphs of varying width, laid out on a continuous
 * matrix rather than one character per module. Glyphs are addressed by the
 * character itself; there is no code page in between.
 */
export interface ProportionalFont {
  id: string;
  rows: number;
  /** Blank columns between two glyphs. */
  spacing: number;
  /** Columns of a space, not counting the spacing on either side. */
  space: number;
  /** One number per column, bit 0 being the top dot; undefined for a character the font lacks. */
  glyph(char: string): number[] | undefined;
  /** Text as the display would spell it (case, accents it lacks). */
  fold(text: string): string;
}

/** Glyphs drawn as rows of `#` and `.`, top row first, all rows the same width. */
export function fromRows(rows: string[]): number[] {
  const width = rows[0]?.length ?? 0;
  const columns: number[] = [];
  for (let c = 0; c < width; c++) {
    let byte = 0;
    rows.forEach((row, r) => {
      if (row[c] === '#') byte |= 1 << r;
    });
    columns.push(byte);
  }
  return columns;
}

/** The columns of a text, glyph after glyph. Characters the font lacks are left out. */
export function textStrip(text: string, font: ProportionalFont): number[] {
  const out: number[] = [];
  let first = true;
  for (const char of font.fold(text)) {
    const columns = char === ' ' ? Array.from({ length: font.space }, () => 0) : font.glyph(char);
    if (!columns) continue;
    if (!first) for (let i = 0; i < font.spacing; i++) out.push(0);
    out.push(...columns);
    first = false;
  }
  return out;
}

