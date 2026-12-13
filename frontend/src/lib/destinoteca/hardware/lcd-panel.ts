import { h, num, type VNode } from './svg';
import { de8517845Segments, readColumn } from './de8517845';
import type { Point } from './geascript/types';

/**
 * Liquid-crystal modules whose characters are written in columns of
 * segments, as against lcd-modules.ts, where one glass holds one character.
 *
 * A module is a strip of glass with a band that writes, a margin above and
 * below it in a slightly different shade, and a row of identical columns
 * across the band, a narrow clear strip between two of them. Each column is
 * the one of Licentia's (AEG's) utility model DE 85 17 845 U1 of 1985
 * (see de8517845/): 22 segments in eight bands, some cut by diagonals and
 * pointed arches, so that strokes that lean or curve are made of pieces a
 * column wide. Lit together, the segments of a column read as one shape:
 * the cuts between them are too fine to see in any photograph.
 *
 * The column is the model's: the heights of its bands put the E's middle
 * arm, the A's crossbar and the foot of the letters where the photographs
 * of the AVE's modules put them, and its pitch is as wide for its height.
 * That the modules were built to it is what the measures suggest, not
 * what a document says.
 *
 * The columns of two modules butted together keep one pitch, and every
 * column writes; the strip between two modules is as narrow as the one
 * between two columns. Text runs from module to module, a character never
 * straddling two; the controller fills the modules as described at
 * `layoutModules`.
 *
 * Nothing here lights. The crystal is dark where it is switched and every
 * other part is its own flat colour.
 */

export interface ModuleSpec {
  /** Columns of the module, every one of which can write. */
  columns: number;
  /** Horizontal distance between two columns, in the drawing's units. */
  colPitch: number;
  /** Height of a capital: the column's bands a to g. The descender (h) is not on these modules' glass. */
  capHeight: number;
  /** Width of a column's segments, as a share of the column pitch. */
  segment: number;
  /** Glass above and below the band that writes. */
  marginTop: number;
  marginBottom: number;
}

export interface ModuleLook {
  /** The glass of the module, outside the band. */
  margin: string;
  /** The band that writes. */
  band: string;
  /** Switched crystal. */
  ink: string;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const moduleWidth = (spec: ModuleSpec): number => spec.columns * spec.colPitch;
/** The columns the controller writes in: all of them. */
export const writable = (spec: ModuleSpec): number => spec.columns;
export const bandHeight = (spec: ModuleSpec): number => spec.capHeight;
export const moduleHeight = (spec: ModuleSpec): number => spec.marginTop + bandHeight(spec) + spec.marginBottom;

/** The module's glass with its top-left corner at `at`, and the band inside it. */
export function moduleBoxes(spec: ModuleSpec, at: { x: number; y: number }): { glass: Box; band: Box } {
  const glass = { x: at.x, y: at.y, width: moduleWidth(spec), height: moduleHeight(spec) };
  return { glass, band: { x: at.x, y: at.y + spec.marginTop, width: glass.width, height: bandHeight(spec) } };
}

// --- Faces ---------------------------------------------------------------------

/**
 * A face for these modules: every glyph is a list of columns, each a string
 * of the column's 22 segments (see de8517845/), and some glyphs have a wider
 * form, which the controller uses to fill a module that a word runs out of
 * (see `layoutModules`).
 */
export interface SegmentFont {
  id: string;
  /** Blank columns between two characters. */
  spacing: number;
  /** Columns of a space, not counting the spacing on either side. */
  space: number;
  /** The columns of the ordinary form, or undefined for a character the face lacks. */
  glyph(char: string): readonly string[] | undefined;
  /** The wider form, when the glyph has one. */
  wide(char: string): readonly string[] | undefined;
  /** Text as the modules would spell it (case, accents they lack). */
  fold(text: string): string;
  /** Blank columns between two characters of a word, where a pair is set closer than `spacing`. */
  kern?(left: string, right: string): number;
}

/** Where one character goes: its module, the column it starts at inside it, and which of its forms. */
export interface Placed {
  char: string;
  module: number;
  at: number;
  wide: boolean;
}

export const columnsOf = (font: SegmentFont, placed: Pick<Placed, 'char' | 'wide'>): readonly string[] | undefined =>
  (placed.wide ? font.wide(placed.char) : undefined) ?? font.glyph(placed.char);

const widthOf = (font: SegmentFont, char: string): number => font.glyph(char)?.length ?? 0;

/** Blank columns between two characters of one word. */
const between = (font: SegmentFont, left: string, right: string): number => font.kern?.(left, right) ?? font.spacing;

/**
 * A text laid out over a run of modules, as the photographs show the
 * controller doing it.
 *
 * Characters follow one another one blank column apart (some pairs of a
 * word closer, as the face's `kern` says), each in its ordinary form. A
 * word that does not fit in what is left of a module, but would fit in a
 * whole one, starts the next module («VIAJE | INAGUR…»). A
 * word too long for that is broken at the last character that fits, and the
 * module it breaks out of is then filled to its last column by giving its
 * characters their wider forms, from the left, one after another, as far as
 * they go: «REGION|A», «BADAJ|OZ». The last module a text reaches, and one a
 * word leaves before writing anything in it, keep the ordinary forms.
 * No character is ever drawn across two modules; what does not fit in the
 * last one is not written. Some lines in the photographs break otherwise
 * (the notice of the Atocha board writes four characters to a module): this
 * is the rule most of them follow, not all.
 */
export interface LayoutOptions {
  /**
   * Blank columns kept between two characters that stand on either side of
   * a join between modules, counting the columns left blank at the end of
   * the first module. Where the join itself shows as a wide strip, none is
   * needed (0, the default).
   */
  joinGap?: number;
}

export function layoutModules(text: string, font: SegmentFont, columns: number, modules: number, options: LayoutOptions = {}): Placed[] {
  const out: Placed[] = [];
  const joinGap = options.joinGap ?? 0;
  let module = 0;
  let at = 0;
  /** Where the first character of the current module may start. */
  let lead = 0;
  const endOf = (p: Placed): number => p.at + (columnsOf(font, p)?.length ?? 0);
  const nextModule = (broken: boolean) => {
    const here = out.filter((p) => p.module === module);
    // The module a word breaks out of is filled before the next is begun.
    if (broken) justify(here, font, columns);
    const last = here[here.length - 1];
    lead = last ? Math.max(0, joinGap - (columns - endOf(last))) : 0;
    module++;
    at = 0;
  };
  const tokens = font.fold(text).match(/\S+|\s+/g) ?? [];
  for (const token of tokens) {
    if (module >= modules) break;
    if (/^\s+$/.test(token)) {
      // A blank at the head of a module is dropped.
      if (at > 0) at += token.length * (font.space + font.spacing);
      if (at >= columns) nextModule(false);
      continue;
    }
    const chars = Array.from(token).filter((char) => font.glyph(char));
    if (chars.length === 0) continue;
    let begun = false;
    let previous: string | undefined;
    for (const char of chars) {
      const w = widthOf(font, char);
      const startAt = () => (at === 0 ? lead : at + (previous === undefined ? font.spacing : between(font, previous, char)));
      if (startAt() + w > columns) {
        // A module is broken out of only if the word began in it.
        nextModule(begun);
        previous = undefined;
        if (module >= modules) break;
      }
      const start = startAt();
      out.push({ char, module, at: start, wide: false });
      at = start + w;
      begun = true;
      previous = char;
    }
  }
  return out;
}

/** Gives the characters of one module their wider forms from the left until the module is full. */
function justify(placed: Placed[], font: SegmentFont, columns: number): void {
  if (placed.length === 0) return;
  const last = placed[placed.length - 1]!;
  let spare = columns - (last.at + widthOf(font, last.char));
  for (const p of placed) {
    if (spare <= 0) break;
    const wide = font.wide(p.char);
    if (!wide) continue;
    const extra = wide.length - widthOf(font, p.char);
    if (extra <= 0 || extra > spare) continue;
    p.wide = true;
    spare -= extra;
    for (const q of placed) if (q.at > p.at) q.at += extra;
  }
}

/** The column's segments for a capital this tall, cached: every module of one kind draws the same. */
const shapes = new Map<number, Point[][]>();
function segmentsFor(spec: ModuleSpec): Point[][] {
  const width = spec.segment * spec.colPitch;
  const key = spec.capHeight / width;
  let out = shapes.get(key);
  if (!out) {
    out = de8517845Segments(key);
    shapes.set(key, out);
  }
  return out;
}

const lit = new Map<string, boolean[]>();
function bitsOf(column: string): boolean[] {
  let out = lit.get(column);
  if (!out) {
    out = readColumn(column);
    lit.set(column, out);
  }
  return out;
}

/** The switched segments of what one module writes, as one path. */
export function moduleInk(placed: readonly Placed[], font: SegmentFont, spec: ModuleSpec, band: Box): string {
  const width = spec.segment * spec.colPitch;
  const inset = (spec.colPitch - width) / 2;
  const segments = segmentsFor(spec);
  let d = '';
  for (const p of placed) {
    const columns = columnsOf(font, p);
    if (!columns) continue;
    columns.forEach((column, c) => {
      const x = band.x + (p.at + c) * spec.colPitch + inset;
      const bits = bitsOf(column);
      segments.forEach((segment, i) => {
        if (!bits[i]) return;
        d += `M${segment.map(([sx, sy]) => `${num(x + sx * width)} ${num(band.y + sy * width)}`).join('L')}z`;
      });
    });
  }
  return d;
}

/**
 * Path attributes for the ink. Lit segments of a column touch: a hairline
 * of the ink's own colour round each closes the seams anti-aliasing would
 * leave between them, as the crystal shows none.
 */
export const inkAttrs = (spec: ModuleSpec, ink: string): Record<string, string | number> => ({
  fill: ink,
  stroke: ink,
  'stroke-width': num(spec.colPitch * 0.03),
  'stroke-linejoin': 'round',
});

/** One module: its glass, its band, and what it writes, which `ref` can rewrite later. */
export function moduleNodes(
  spec: ModuleSpec,
  look: ModuleLook,
  at: { x: number; y: number },
  placed: readonly Placed[],
  font: SegmentFont,
  ref?: (element: SVGElement) => void,
): VNode[] {
  const { glass, band } = moduleBoxes(spec, at);
  return [
    h('rect', { ...glass, fill: look.margin }),
    h('rect', { ...band, fill: look.band }),
    h('path', { d: moduleInk(placed, font, spec, band), ...inkAttrs(spec, look.ink) }, [], ref),
  ];
}
