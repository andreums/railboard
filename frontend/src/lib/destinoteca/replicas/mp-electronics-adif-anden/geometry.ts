import { MP_ADVANCE } from '../../hardware';
import { PANEL_ROWS } from '../mp-electronics-adif/geometry';

/**
 * Where everything goes on a platform display, in units of the distance
 * between two LEDs, as on the boards. The three models are of one design:
 * the housing's border, the stripe, the printed legends and their lettering,
 * the rows and the number are drawn alike on all of them, as measured on
 * the photograph of the plain board at Madrid Chamartín (platform 10). Only
 * each model's overall proportions are measured on its own photographs, set
 * square, with the LED pitch read off the panels.
 *
 * - `plain`: the stripe, the platform legend and number, then the rows.
 * - `clock`: the same, with a round clock at the far end.
 * - `vertical`: the legend, the number and the clock above the rows, the
 *   stripe down the whole side.
 */
export type Kind = 'plain' | 'clock' | 'vertical';

export { PANEL_ROWS };
/** LEDs between the time panel and the train panel: photographs show about a character's width. */
export const TIME_TRAIN_GAP = 10;

/** The rows: time and train side by side, then the destination and the running line as wide as both. */
export const TIME_COLS = 5 * MP_ADVANCE;
export const TRAIN_COLS = 13 * MP_ADVANCE;
export const ROWS_WIDTH = TIME_COLS + TIME_TRAIN_GAP + TRAIN_COLS;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Offsets inside the block of rows: the legends' baselines and the panels' first rows of LEDs. */
export interface RowTops {
  legend1: number;
  time: number;
  legend2: number;
  destination: number;
  line: number;
}

/**
 * The printed column legends: the Spanish word, the English one, the space
 * before and after the bar between them, the width each English word is
 * drawn to, and the bar: its size, the stroke that thickens it, in a font
 * with known metrics, and how far it is raised off the baseline.
 */
export interface LegendStyle {
  strong: number;
  en: number;
  gap: { before: number; after: number };
  spacing: number;
  enWidths: { time: number; train: number; place: number; platform: number };
  bar: { size: number; stroke: number; rise: number };
}

/**
 * The platform legend, set flush left: "Vía", the regional word where there
 * is one, then "PLATFORM" in narrow capitals; the number under it.
 */
export interface PlatformColumn {
  size: number;
  regionalY: number;
  enSize: number;
  /** The English word is narrower than any font at hand: it is drawn to the photographed width. */
  enWidth: number;
  /** Baseline of "PLATFORM" below "Vía", and below the regional word when there is one. */
  enDrop: number;
}

export interface Layout {
  width: number;
  height: number;
  /** The housing's border around the face, as wide on all four sides; the face ends at a dark groove. */
  frame: number;
  stripe: Box;
  /** Left edge and top of the block of rows. */
  rows: { x: number; y: number };
  rowTops: RowTops;
  legend: LegendStyle;
  /**
   * Where the platform legend and the number go; the number is narrowed by `numberStretch`.
   * With `centre`, the legend is on one line, "Vía | PLATFORM", and it and the number are
   * centred there; without, the legend is stacked flush left at `x`, the number under it.
   */
  platform: { x: number; centre?: number; legendY: number; numberY: number; size: number; column: PlatformColumn; numberStretch: number };
  clock?: { cx: number; cy: number; diameter: number };
  /** Right end of "MP ELECTRONICS", its baseline and its cap height. */
  logo: { right: number; baseline: number; cap: number };
}

/**
 * The design, as photographed on the plain board at Madrid Chamartín. The
 * destination row stands well below the time and train, the legends are
 * about half as tall as a panel, and the stripe is about a character and a
 * half wide, running down the face as far from its groove at the bottom as
 * at the top. The English words and the number are in narrower letters than
 * any font at hand: the words are drawn to their photographed widths, the
 * number narrowed to match. The bar between them stops short of the panel
 * below. Round the face runs the housing's border, about five LEDs wide on
 * all four sides, set off by a dark groove; the logo is on the face, above
 * it. Distances from the bottom are kept from the board's bottom edge.
 */
const DESIGN = {
  frame: 5.3,
  stripe: { x: 6.7, y: 6.6, width: 13.1 },
  legendX: 24.5,
  rowTops: { legend1: 5.8, time: 9, legend2: 33.8, destination: 37, line: 52.7 },
  // The bar is about a whole LED wide and runs from the capitals' top to a little below the baseline.
  legend: { strong: 7.4, en: 4.6, gap: { before: 3.5, after: 2.4 }, spacing: 0, enWidths: { time: 12, train: 12.2, place: 24.7, platform: 18.5 }, bar: { size: 6.5, stroke: 0.4, rise: 0.55 } },
  via: { regionalDrop: 6.6, enDrop: 5.2, enWidth: 15.3 },
  numberStretch: 0.8,
  /** From the bottom edge: the running line's last row of LEDs, and the logo's baseline. */
  bottom: { line: 13, logo: 7 },
  logo: { right: 100.8, cap: 2.7 },
} as const;

/**
 * What sets one model apart: its size, where the rows start, where the
 * legend and the number stand, the number's size and the width of the
 * widest one (for the mirror image), and the clock, by its outer ring and
 * centre; all from the left-handed board's top-left corner.
 */
interface Board {
  width: number;
  height: number;
  rowsX: number;
  viaY: number;
  /** The centre of a legend set on one line, and of the number under it. */
  centre?: number;
  number: { y: number; size: number; width: number };
  clock?: { cx: number; cy: number; diameter: number };
}

/** Madrid Chamartín, platform 10. */
const PLAIN: Board = { width: 232.6, height: 87.5, rowsX: 61.9, viaY: 24.1, number: { y: 72.2, size: 28.5, width: 23.1 } };

/**
 * Barcelona Sants, platform 3: wider, the rows a little further in, and the
 * clock's ring about 62 LEDs across, its centre halfway down and some 36
 * LEDs past the end of the rows.
 */
const CLOCK: Board = { ...PLAIN, width: 299.4, rowsX: 68.6, clock: { cx: 259, cy: 87.5 / 2, diameter: 62.4 } };

/**
 * Alcázar de San Juan, platform 2: about a quarter wider than it is tall,
 * the rows beside the stripe at the bottom, a little short of the border on
 * the far side; above them "Vía | PLATFORM" on one line with a number about 29
 * LEDs tall centred under it, and a clock whose white dial is some 52 LEDs
 * across (the ring is drawn round it).
 */
const VERTICAL: Board = {
  width: 188.2,
  height: 146.9,
  rowsX: 25.1,
  viaY: 14.8,
  centre: 53.2,
  number: { y: 65.6, size: 40, width: 32.4 },
  clock: { cx: 150.2, cy: 41.1, diameter: (52 * 1.18) / 1.04 },
};

const round = (value: number): number => Math.round(value * 1000) / 1000;

const BOARDS: Record<Kind, Board> = { plain: PLAIN, clock: CLOCK, vertical: VERTICAL };

export function layout(kind: Kind, side: 'left' | 'right'): Layout {
  const spec = BOARDS[kind];
  const { width, height } = spec;
  // Left-handed (as photographed): the stripe, then everything else; right-handed is the mirror image,
  // with the legend and the number still set flush left.
  const flip = (x: number, w: number) => (side === 'left' ? x : width - x - w);
  const rowsX = flip(spec.rowsX, ROWS_WIDTH);
  const s = DESIGN.stripe;
  return {
    width,
    height,
    frame: DESIGN.frame,
    stripe: { x: flip(s.x, s.width), y: s.y, width: s.width, height: height - 2 * s.y },
    rows: { x: rowsX, y: round(height - DESIGN.bottom.line - DESIGN.rowTops.line - PANEL_ROWS) },
    rowTops: DESIGN.rowTops,
    legend: DESIGN.legend,
    platform: {
      x: flip(DESIGN.legendX, spec.number.width),
      ...(spec.centre !== undefined && { centre: flip(spec.centre, 0) }),
      legendY: spec.viaY,
      numberY: spec.number.y,
      size: spec.number.size,
      column: { size: DESIGN.legend.strong, regionalY: spec.viaY + DESIGN.via.regionalDrop, enSize: DESIGN.legend.en, enWidth: DESIGN.via.enWidth, enDrop: DESIGN.via.enDrop },
      numberStretch: DESIGN.numberStretch,
    },
    clock: spec.clock && { ...spec.clock, cx: flip(spec.clock.cx, 0) },
    logo: { right: rowsX + DESIGN.logo.right, baseline: height - DESIGN.bottom.logo, cap: DESIGN.logo.cap },
  };
}

export const sizeOf = (kind: Kind): { width: number; height: number } => {
  const { width, height } = layout(kind, 'left');
  return { width, height };
};
