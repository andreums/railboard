import type { SegmentFont } from '../lcd-panel';

/**
 * The face of the liquid-crystal modules of the AVE (1992), drawn on the
 * column of Licentia's utility model DE 85 17 845 U1 (see de8517845/ and
 * lcd-panel.ts): every glyph is a list of columns, each 22 segments in the
 * bands a to h, written `aaa bbb ccc ddd ee fff ggg hh` (h, the descender,
 * may be left out). In every band the segments run left to right; in h the
 * first is above the curve.
 *
 * One face serves every module: the photographs show the same strokes at
 * the same heights in the platform display's short and tall modules, the
 * small display and the concourse boards (the E's arms, the A's crossbar,
 * the cut corners). The short modules and the small display write
 * capitals only; the tall ones and the boards lower case too.
 *
 * Read from the sharpest pictures there are: «VIA AVE», «DESTIN | O MAL |
 * AGA», «13:55», «AVE» and «PROCEDE…» in the film «AVE, a todo tren» of the
 * Fundación de los Ferrocarriles Españoles; «AVE» and «LANZ» in «Bienvenidos
 * al AVE»; the small display and the Atocha board in RTVE's «Viajeros al
 * tren», 1999. What they show, in the column's terms:
 *
 * - The top arm is band a, the E's middle arm band d, the A's crossbar band
 *   e, the foot band g.
 * - The A is four columns: each leg reaches up through c's arch into b's
 *   inner triangle, so its top slopes up towards the middle, and the two
 *   middle columns lean in to a point (b without its outer triangle), as
 *   ten instances agree, read segment by segment on the small display of
 *   Ciudad Real and the board of Atocha.
 * - Read the same way: the 1's flag (a2, a3, b, c1), the 4's diagonal (a2,
 *   b1, b2, c1) and crossbar (e), the R's leg (e1, f1, f2, g2, g3), the colon (c2 and f), and the wide E, whose middle arm
 *   stops at its third column.
 * - The face is smooth: a stroke that leans follows the column's diagonals
 *   and arches on both sides, as the N's middle column does in «LANZ»; no
 *   piece hangs from another by a point, and the only sharp corners left are
 *   where a leaning stroke is cut by the edge of its column, which the
 *   column cannot avoid.
 * - The V is the A turned over: its legs end on the diagonals of d and f,
 *   and its middle columns lean in to the foot.
 * - The N's middle column is one leaning stroke from b down to f.
 * - The E's middle arm ends half a column short at its foot (d without its
 *   right-hand triangle); the L's foot and the outer corners of O, C, D, G,
 *   B, S, J and U are cut by the arches of a and g.
 * - Many letters have a wider form, a column wider, which fills a module a
 *   word breaks out of: B C D E G I J L O P R S, b, and the hyphen were
 *   seen in both widths (AEG_SEEN_WIDE); the wide forms of the others are
 *   drawn to match.
 * - In the modules that write capitals only, T and A stand with no blank
 *   column between them, either way round: the T's arm runs over the A's
 *   sloping top. «TALGO 200» on the Atocha photograph of the Talgo 200
 *   fills one module of 33 columns, which it does only so (the
 *   maintainer's reading of that print). The modules that write lower case
 *   too keep them apart, as «DATOS» on the Atocha board shows. No other
 *   pair is known to be set closer.
 * - Lower case stands from band c, ascenders to the top. The column has a
 *   descender band (h) under the line; no photograph shows it lit, but the
 *   utility model's y runs into it, and so do the y and the comma here.
 *
 * Where each glyph comes from:
 *
 * - AEG_SEEN: characters made out in a photograph of these modules.
 * - AEG_PATENT: characters drawn in Fig. 1 of DE 85 17 845 U1 (the M, the
 *   y and the 2), read segment by segment.
 * - AEG_RECONSTRUCTED: neither; drawn to match the others, in the column's
 *   own strokes. Nothing here says they looked like this.
 *
 * A seen character's shape is not always read whole from its photograph:
 * pieces the pictures are too coarse to settle (the corners of a and g, the
 * side triangles of a thin bar) were drawn to keep the face smooth, and the
 * whole face was checked glyph by glyph against the photographs by the
 * archive's maintainer.
 */

/** Characters legible in at least one photograph of these modules. */
export const AEG_SEEN = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'I', 'J', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V', 'Z',
  'a', 'b', 'c', 'd', 'e', 'i', 'j', 'l', 'n', 'o', 'r', 't', 'u', 'v', 'z', 'ó',
  '0', '1', '2', '3', '4', '5', '8', ':', '-', '.', ' ',
] as const;

/** Characters seen in their wide form too. */
export const AEG_SEEN_WIDE = ['B', 'C', 'D', 'E', 'G', 'I', 'J', 'L', 'O', 'P', 'R', 'S', 'b', '-'] as const;

/** Characters drawn in Fig. 1 of the utility model DE 85 17 845 U1. */
export const AEG_PATENT = ['M', 'y', '2'] as const;

/** Drawn to match the ones above, neither photographed nor in the patent. */
export const AEG_RECONSTRUCTED = [
  'H', 'K', 'Q', 'W', 'X', 'Y',
  'f', 'g', 'h', 'k', 'm', 'p', 'q', 's', 'w', 'x', 'ñ', 'á', 'é', 'í', 'ú', 'ü',
  '6', '7', '9', ',', '/', "'", '(', ')', '+',
] as const;

// --- Pieces of a column -------------------------------------------------------

const F = '### ### ### ### ## ### ###'; // a whole stem
const T = '### ... ... ... .. ... ...'; // top arm (a)
const M = '... ... ... ### .. ... ...'; // middle arm (d)
const X = '... ... ... ... ## ... ...'; // crossbar (e)
const B = '... ... ... ... .. ... ###'; // foot (g)
/** A stem whose outer corners are cut by the arches, on the left or on the right. */
const OL = '.## ### ### ### ## ### .##';
const OR = '##. ### ### ### ## ### ##.';
/** Lower case: a stem from band c, and its rounded forms. */
const xF = '... ... ### ### ## ### ###';
const xT = '... ... ### ... .. ... ...';
const xOL = '... ... .## ### ## ### .##';
const xOR = '... ... ##. ### ## ### ##.';
/** A stroke leaning down to the right inside one column (the N's middle column in «LANZ»). */
const BS = '... #.. ##. .## .# ..# ...';
/** «<» and «>»: a column whose two arms meet at its left (or right) edge, the K's and the X's. */
const LT = '... ..# .## ##. #. ##. .##';
const GT = '... #.. ##. .## .# .## ##.';

/** The segments lit in any of the columns given, one column. */
function or(...columns: string[]): string {
  const rows = columns.map((c) => c.replace(/\s+/g, '').padEnd(22, '.'));
  const out = Array.from({ length: 22 }, (_, i) => (rows.some((r) => r[i] === '#') ? '#' : '.'));
  const s = out.join('');
  return [s.slice(0, 3), s.slice(3, 6), s.slice(6, 9), s.slice(9, 12), s.slice(12, 14), s.slice(14, 17), s.slice(17, 20), s.slice(20)].join(' ');
}

type Glyph = { ordinary: string[]; wide?: string[] };
const g = (ordinary: string[], wide?: string[]): Glyph => (wide ? { ordinary, wide } : { ordinary });
/** A wider form that repeats the middle column. */
const widen = (ordinary: string[]): Glyph => g(ordinary, [...ordinary.slice(0, 2), ...ordinary.slice(1)]);

const TB = or(T, B);
const TMB = or(T, M, B);

const GLYPHS: Record<string, Glyph> = {
  A: g(['... ..# .## ### ## ### ###', '.## ##. #.. ... ## ... ...', '##. .## ..# ... ## ... ...', '... #.. ##. ### ## ### ###']),
  B: widen([F, TMB, '##. ### ### ##. ## ### ##.']),
  C: widen([OL, TB, '##. ... ... ... .. ... ##.']),
  D: widen([F, TB, OR]),
  E: g(['### ### ### ### ## ### ### ..', '### ... ... ### .. ... ### ..', '### ... ... ##. .. ... ### ..'], ['### ### ### ### ## ### ### ..', '### ... ... ### .. ... ### ..', '### ... ... ##. .. ... ### ..', '### ... ... ... .. ... ### ..']),
  F: g([F, or(T, M), or(T, '... ... ... ##. .. ... ...')]),
  G: g(['.## ### ### ### ## ### .## ..', '### ... ... ..# .. ... ### ..', '##. ... ... ### ## ### ##. ..'], ['.## ### ### ### ## ### .## ..', '### ... ... ..# .. ... ### ..', '### ... ... ### .. ... ### ..', '##. ... ... ### ## ### ##. ..']),
  H: g([F, M, F]),
  I: g([F], ['### ... ... ... .. ... ###', F, '### ... ... ... .. ... ###']),
  J: g(['... ... ... ... .. ... .## ..', '... ... ... ... .. ... ### ..', '### ### ### ### ## ### ##. ..'], ['... ... ... ... .. ... .## ..', '... ... ... ... .. ... ### ..', '... ... ... ... .. ... ### ..', '### ### ### ### ## ### ##. ..']),
  K: g([F, LT]),
  L: widen([F, B, '... ... ... ... .. ... ##.']),
  // As in Fig. 1 of DE 85 17 845 U1 and in «O MAL | AGA»: four columns, the middle ones leaning in
  // from b to meet in band d.
  M: g(['### ### ### ### ## ### ### ..', '... #.. ##. .## .. ... ... ..', '... ..# .## ##. .. ... ... ..', '### ### ### ### ## ### ### ..']),
  N: g([F, BS, F]),
  O: widen([OL, TB, OR]),
  P: g(['### ### ### ### ## ### ### ..', '### ... ... .## .. ... ... ..', '##. ### ### ##. .. ... ... ..'], ['### ### ### ### ## ### ### ..', '### ... ... .## .. ... ... ..', '### ... ... ### .. ... ... ..', '##. ### ### ##. .. ... ... ..']),
  Q: g([OL, or(TB, '... ... ... ... .# .## ...'), '##. ### ### ### ## ### ###']),
  R: g([F, or(T, M), '##. ### ### ##. #. ##. .##'], [F, or(T, M), or(T, M), '##. ### ### ##. #. ##. .##']),
  S: widen(['.## ### ### ### .. ... .##', TMB, '##. ... ... ### ## ### ##.']),
  T: g([T, F, T]),
  U: g(['### ### ### ### ## ### .##', B, '### ### ### ### ## ### ##.']),
  V: g(['### ### ### .## .# ..# ...', '... ... ... #.. #. ##. .##', '... ... ... ..# .# .## ##.', '### ### ### ##. #. #.. ...']),
  W: g(['### ### ### ### ## ### ### ..', '... ... ... ... .. .## ##. ..', '... ... ... ... .. ##. .## ..', '### ### ### ### ## ### ### ..']),
  X: g([GT, LT]),
  Y: g(['... #.. ##. .## .. ... ...', '... ... ... ### ## ### ###', '... ..# .## ##. .. ... ...']),
  Z: g(['### ... ... ..# .# .## ### ..', '### ..# .## ##. #. #.. ### ..', '### ##. #.. ... .. ... ### ..']),

  a: g([xOL, or(xT, '... ... ... ... .. ... ##.'), '... ... ##. ### ## ### ###']),
  b: g(['### ### ### ### ## ### ### ..', '... ... .## ... .. ... ### ..', '... ... ##. ### ## ### ##. ..'], ['### ### ### ### ## ### ### ..', '... ... .## ... .. ... ### ..', '... ... ### ... .. ... ### ..', '... ... ##. ### ## ### ##. ..']),
  c: g([xOL, or(xT, B), '... ... ##. ... .. ... ##.']),
  d: g(['... ... .## ### ## ### .## ..', '... ... ##. ... .. ... ### ..', '### ### ### ### ## ### ### ..']),
  e: g([xOL, or(xT, X, B), '... ... ##. ### ## ... ##.']),
  f: g(['... ... ### ... .. ... ...', '.## ### ### ### ## ### ###', '##. ... ### ... .. ... ...']),
  // No descender on this glass: the g closes its bowl at band e and hooks at the foot.
  g: g(['... ... .## ### ## ... .## ..', '... ... ### ... ## ... ### ..', '... ... ##. ### ## ### ##. ..']),
  h: g([F, xT, '... ... ##. ### ## ### ###']),
  i: g(['### ... ### ### ## ### ###']),
  j: g(['... ... ... ... .. ... .##', '### ... ### ### ## ### ##.']),
  k: g(['### ### ### ### ## ### ### ..', '... ..# .## ##. #. ##. .## ..']),
  l: g([F, B]),
  m: g([xF, xT, xF, xT, '... ... ##. ### ## ### ###']),
  n: g([xF, xT, '... ... ##. ### ## ### ###']),
  ñ: g([or('.## ... ...', xF), or('##. ... ...', xT), or('.## ... ...', '... ... ##. ### ## ### ###')]),
  o: g([xOL, or(xT, B), xOR]),
  p: g(['... ... ### ### ## ### ### ..', '... ... ### ... ## ... ... ..', '... ... ##. ### ## ... ... ..']),
  q: g(['... ... .## ### ## ... ... ..', '... ... ### ... ## ... ... ..', '... ... ### ### ## ### ### ..']),
  r: g([xF, '... ... ##. ... .. ... ...']),
  s: g(['... ... .## ### ## ... .##', or(xT, X, B), '... ... ##. ... ## ### ##.']),
  t: g(['... ... ### ... .. ... ...', '.## ### ### ### ## ### .##', '... ... ### ... .. ... ##.']),
  u: g(['... ... ### ### ## ### .##', B, xF]),
  v: g(['... ... ### .## .# ..# ...', '... ... ... #.. #. ##. .##', '... ... ... ..# .# .## ##.', '... ... ### ##. #. #.. ...']),
  w: g(['... ... ### ### ## ### .##', B, '... ... ... ### ## ### ###', B, '... ... ### ### ## ### ##.']),
  x: g(['... ... ##. .## .# .## ##.', '... ... .## ##. #. ##. .##']),
  // As drawn in Fig. 1 of DE 85 17 845 U1, its tail in the descender band (h2).
  y: g(['... ... ### .## .# ..# ... ..', '... ... ... #.. #. ### ... ##', '... ... ### ### ## ### ### #.']),
  z: g(['... ... ### ... .# .## ### ..', '... ... ### ..# ## #.. ### ..', '... ... ### ##. #. ... ### ..']),

  0: g([OL, TB, OR]),
  1: g(['.## ##. ... ... .. ... ...', F]),
  2: g(['.## ### ... ..# .# .## ### ..', '### ... ... ### #. #.. ### ..', '##. ### ### ##. .. ... ### ..']),
  3: g(['.## ... ... ... .. ... .##', TMB, OR]),
  4: g(['... ..# .## ### ## ... ... ..', '.## ##. #.. ... ## ... ... ..', '### ### ### ### ## ### ### ..']),
  5: g(['### ### ### ### .. ... .##', TMB, '### ... ... ### ## ### ##.']),
  6: g([OL, TMB, '##. ... ... ### ## ### ##.']),
  7: g([T, T, F]),
  8: g([OL, TMB, OR]),
  9: g(['.## ### ### ### .. ... .## ..', '### ... ... ### .. ... ### ..', '##. ### ### ### ## ### ##. ..']),
  ':': g(['... ... ### ... .. ### ... ..']),
  '.': g([B]),
  ',': g(['... ... ... ... .. ... ### #.']),
  '-': g([M, M], [M, M, M]),
  '/': g(['... ... ... ..# .# .## ##. ..', '... ..# .## ##. #. #.. ... ..']),
  "'": g(['### ### ... ... .. ... ...']),
  '(': g(['.## ### ### ### ## ### .##', '##. ... ... ... .. ... ##.']),
  ')': g(['.## ... ... ... .. ... .##', '##. ### ### ### ## ### ##.']),
  '+': g([M, '... ... ### ### ## ... ...', M]),
};

const normalise = (columns: string[]): string[] => columns.map((column) => or(column));
const TABLE = new Map(
  Object.entries(GLYPHS).map(([char, glyph]) => [char, { ordinary: normalise(glyph.ordinary), wide: glyph.wide ? normalise(glyph.wide) : undefined }]),
);

/** A character without its accents, keeping the eñe. */
const bare = (char: string): string => (char === 'ñ' || char === 'Ñ' ? char : char.normalize('NFD').replace(/[̀-ͯ]/g, ''));

/** Each character as the face has it: itself, or without its accent, or a blank. */
function folder(upper: boolean): (text: string) => string {
  return (text) =>
    Array.from(upper ? text.toUpperCase() : text)
      .map((char) => {
        if (char === ' ' || TABLE.has(char)) return char;
        const plain = bare(char);
        if (TABLE.has(plain)) return plain;
        // The capitals have no tilde: Ñ is written as N.
        return char === 'Ñ' ? 'N' : ' ';
      })
      .join('');
}

/** Accented lower case: the letter with its mark in band a of its middle column, clear of the letter below. */
for (const [char, base, mark] of [
  ['á', 'a', '.## ... ...'],
  ['é', 'e', '.## ... ...'],
  ['í', 'i', '.## ... ...'],
  ['ó', 'o', '.## ... ...'],
  ['ú', 'u', '.## ... ...'],
  ['ü', 'u', '.#. ... ...'],
] as const) {
  const glyph = TABLE.get(base)!;
  const middle = char === 'í' ? 0 : 1;
  const ordinary = glyph.ordinary.map((column, i) =>
    char === 'ü' ? (i === 1 ? column : or(column, mark)) : i === middle ? or(column.replace(/^(\S+) (\S+)/, '... ...'), mark) : column,
  );
  TABLE.set(char, { ordinary, wide: undefined });
}

/** Pairs of a word set with no blank column between them, in the capitals-only modules. */
export const AEG_KERNED = ['TA', 'AT'] as const;
const KERNED = new Set<string>(AEG_KERNED);

function face(id: string, upper: boolean, space: number, kerned: ReadonlySet<string> = new Set()): SegmentFont {
  const lower = (char: string) => (upper && char !== char.toUpperCase() ? undefined : TABLE.get(char));
  return {
    id,
    spacing: 1,
    space,
    glyph: (char) => lower(char)?.ordinary,
    wide: (char) => lower(char)?.wide,
    fold: folder(upper),
    kern: (left, right) => (kerned.has(left + right) ? 0 : 1),
  };
}

/** The modules that write capitals only: the platform display's two lower rows and the small display. */
export const aegLcdCaps = face('aeg-lcd-caps', true, 1, KERNED);
/** The modules that write lower case too: the platform display's top row and the concourse boards. */
export const aegLcd = face('aeg-lcd', false, 3);

/** A glyph's columns as written above, for tests. */
export function aegColumns(char: string, wide = false): readonly string[] | undefined {
  const glyph = TABLE.get(char);
  return wide ? glyph?.wide : glyph?.ordinary;
}
