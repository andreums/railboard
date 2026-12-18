// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-ave-madrid-barcelona.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
import { h, toDocument, toDom, type VNode } from '../solari/svg';
import type { Ticker } from '../solari/ticker';
import { mpElectronicsAdif as font } from '../adifled/font';
import { marqueeWindow, MarqueeRun, scrolls, scrollWindow } from '../adifled/marquee';
import { textStrip } from '../adifled/proportional';
import { BEZEL, BEZEL_EDGE, FONT_FAMILY, GREEN, ledPattern, PANEL, panelBits, UNLIT, withFaults } from '../adifled/render';
import { clockBits } from './clock-digits';
import type { AveFrame, AveOptions, AveRow } from './def';
import {
  CELLS,
  CLOCK,
  COLUMNS,
  FACE_HEIGHT,
  FACE_WIDTH,
  FIELD_X,
  FRAME,
  HEADER,
  HEIGHT,
  PANEL_ROWS,
  panelCols,
  ROWS,
  ROWS_TOP,
  rowY,
  WIDE,
  WIDTH,
  type Column,
} from './geometry';
import { legend, title, type Face } from './labels';
import { displayFakeDaySeconds } from '../simClock';

/**
 * Drawing the board. As on MP Electronics' boards for ADIF, every panel is a
 * rectangle of unlit LEDs under one of lit LEDs clipped to the runs of lit
 * dots, so a change of text only rewrites clip paths.
 */
const SERIF = 'Times New Roman, Liberation Serif, Times, serif';
/** ADIF's face, a dark slate. */
const SLATE = '#2a2f37';
const LEGEND = '#c9ccc8';
const LEGEND_STRONG = '#eef0ec';
/** The white face and its blue print. */
const WHITE = '#f3f3ee';
const BLUE = '#1f5aa6';
const FRAME_COLOR: Record<Face, string> = { adif: '#d3d5d9', white: '#e6e6e0' };
const CLOCK_WINDOW = '#181c26';
/** MP Electronics' plate. */
export const PLATE = '#2c2f32';
export const PLATE_MARK = '#c98a5c';
const CLOCK_LIT = '#86f046';
const CLOCK_UNLIT = '#262b27';
/** Blank columns between the end of a running text and its start again. */
const WIDE_GAP = 32;
/** What the clock shows when nobody says what time it is. */
const RESTING = 10 * 3600 + 10 * 60;

/** Segundos del día en una zona horaria (de src/lib/replicas/clock-hands.ts). */
export function daySeconds(time: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zone }).formatToParts(time);
  const read = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return read('hour') * 3600 + read('minute') * 60 + read('second') + (((time % 1000) + 1000) % 1000) / 1000;
}

type Bits = number[];

/** Runs of lit dots as one path of unit squares, `rows` tall. */
function runs(bits: Bits, rows: number, x: number, y: number): string {
  let d = '';
  for (let r = 0; r < rows; r++) {
    let start = -1;
    for (let c = 0; c <= bits.length; c++) {
      const on = c < bits.length && ((bits[c]! >> r) & 1) === 1;
      if (on && start < 0) start = c;
      if (!on && start >= 0) {
        d += `M${x + start},${y + r}h${c - start}v1h${start - c}z`;
        start = -1;
      }
    }
  }
  return d;
}

/** A field's text in its cells: from the left as it comes, the platform from the right. */
export function cellText(column: Column, value: string): string {
  const cells = CELLS[column];
  const folded = font.fold(value).slice(0, cells);
  if (column === 'platform') return folded.trim().padStart(cells);
  return folded.padEnd(cells);
}

interface Panel {
  index: number;
  x: number;
  y: number;
  cols: number;
  wide: boolean;
}

const PANELS: Panel[] = [
  ...Array.from({ length: ROWS }, (_, row) =>
    COLUMNS.map((column, f): Panel => ({ index: row * 10 + f, x: FIELD_X[column], y: rowY(row), cols: panelCols(column), wide: false })),
  ).flat(),
  { index: 99, x: WIDE.x, y: WIDE.y, cols: WIDE.cols, wide: true },
];

const wideStrip = (text: string): number[] => textStrip(font.fold(text), font);

export { scrollWindow };

/**
 * `wideOffset`: columnas recorridas por la fila de avisos (desde su último
 * cambio); `tick`: columnas recorridas desde el montaje, para las
 * observaciones que no caben en su panel.
 */
function litPaths(frame: AveFrame, options: AveOptions, wideOffset: number, tick = 0): string[] {
  const strip = wideStrip(frame.wide);
  // railboard: con desplazamiento, la fila de avisos se mueve siempre; sin él, centrada y quieta.
  const window = options.wideScroll ? scrollWindow(strip, WIDE.cols, wideOffset) : marqueeWindow(strip, WIDE.cols, 0, WIDE_GAP);
  return PANELS.map((panel) => {
    let bits: Bits;
    if (panel.wide) bits = window;
    else {
      const row: AveRow | undefined = frame.rows[Math.floor(panel.index / 10)];
      const column = COLUMNS[panel.index % 10]!;
      const value = row ? row[column] : '';
      const full = column === 'remarks' ? textStrip(font.fold(value), font) : undefined;
      // railboard: unas observaciones que no caben en sus 14 caracteres se desplazan.
      bits = full && options.wideScroll && scrolls(full, panel.cols) ? scrollWindow(full, panel.cols, tick) : panelBits(cellText(column, value), panel.cols);
    }
    return runs(withFaults(bits, panel.index, options), PANEL_ROWS, panel.x, panel.y);
  });
}

const pad = (n: number): string => String(n).padStart(2, '0');
export const clockText = (seconds: number): string => `${pad(Math.floor(seconds / 3600) % 24)}:${pad(Math.floor(seconds / 60) % 60)}`;
const clockPath = (time: string): string =>
  runs(clockBits(time, CLOCK.width), CLOCK.rows, CLOCK.x, CLOCK.y + (CLOCK.height - CLOCK.rows) / 2);

// --- The printed face -----------------------------------------------------------------------

/** Text set to a width, so that it falls where the photographs have it whatever font is at hand. */
const fitted = (x: number, y: number, text: string, width: number, attrs: Record<string, string | number>): VNode =>
  h('text', { x, y, textLength: width, lengthAdjust: 'spacingAndGlyphs', ...attrs }, [text]);

/** ADIF's face: the green band with «Salidas | Sortides | DEPARTURES» and the logo, and the legends in three tongues. */
function adifFace(options: AveOptions): VNode[] {
  const t = title(options.mode, options.regional);
  const nodes: VNode[] = [
    h('rect', { x: 0, y: 0, width: FACE_WIDTH, height: FACE_HEIGHT, fill: SLATE }),
    h('rect', { x: 0, y: 0, width: FACE_WIDTH, height: HEADER, fill: GREEN }),
  ];
  // Measured at Lleida: some 7.2 LEDs a letter in the title, 6.1 in the English capitals.
  const words: { text: string; bold: boolean; small: boolean }[] = [{ text: t.es, bold: !t.ca, small: false }];
  if (t.ca) words.push({ text: t.ca, bold: true, small: false });
  words.push({ text: t.en, bold: true, small: true });
  let x = FIELD_X.time - 1;
  words.forEach((word, i) => {
    const width = word.text.length * (word.small ? 6.1 : 7.2);
    nodes.push(fitted(x, 21.5, word.text, width, { 'font-size': word.small ? 10 : 15, 'font-weight': word.bold ? 700 : 400, fill: '#ffffff' }));
    x += width;
    if (i < words.length - 1) {
      nodes.push(h('rect', { x: x + 4, y: 9, width: 0.6, height: 14, fill: '#ffffff', opacity: 0.85 }));
      x += 9.5;
    }
  });
  // railboard: sin el logotipo de ADIF.
  for (const column of COLUMNS) {
    const l = legend(column, options.mode, options.regional, options.remarksEn);
    const lx = FIELD_X[column] + 0.5;
    // Measured at Lleida (2023): the English some 5 LEDs above the windows, the lines 6 and 7 apart.
    nodes.push(h('text', { x: lx, y: ROWS_TOP - 6.4, 'font-size': 4.4, 'font-weight': 700, 'letter-spacing': 0.25, fill: LEGEND }, [l.en]));
    if (l.ca) {
      nodes.push(h('text', { x: lx, y: ROWS_TOP - 12.6, 'font-size': 7, 'font-weight': 700, fill: LEGEND_STRONG }, [l.ca]));
      nodes.push(h('text', { x: lx, y: ROWS_TOP - 19.9, 'font-size': 7, fill: LEGEND }, [l.es]));
    } else {
      nodes.push(h('text', { x: lx, y: ROWS_TOP - 12.6, 'font-size': 7, 'font-weight': 700, fill: LEGEND_STRONG }, [l.es]));
    }
  }
  return nodes;
}

/** The white face: «Sortides / Salidas» and the legends in blue italics, Catalan in bold over Spanish. */
function whiteFace(options: AveOptions): VNode[] {
  const t = title(options.mode, options.regional);
  const nodes: VNode[] = [h('rect', { x: 0, y: 0, width: FACE_WIDTH, height: FACE_HEIGHT, fill: WHITE })];
  const style = { 'font-family': SERIF, 'font-style': 'italic', fill: BLUE };
  // One line in Times or Liberation Serif, which share their widths: at this size «Sortides / Salidas» takes
  // some 170 LEDs, as measured at Lleida. No textLength, which the posters bake for Helvetica.
  const spans: VNode[] = [h('tspan', { 'font-weight': 700 }, [t.ca ?? t.es])];
  if (t.ca) spans.push(h('tspan', {}, [` / ${t.es}`]));
  nodes.push(h('text', { x: 10, y: 28, 'font-size': 23, ...style }, spans));
  for (const column of COLUMNS) {
    const l = legend(column, options.mode, options.regional, options.remarksEn);
    const lx = FIELD_X[column] + 2;
    nodes.push(h('text', { x: lx, y: ROWS_TOP - 14.7, 'font-size': 10.5, 'font-weight': 700, ...style }, [l.ca ?? l.es]));
    if (l.ca) nodes.push(h('text', { x: lx, y: ROWS_TOP - 5.5, 'font-size': 10.5, ...style }, [l.es]));
  }
  return nodes;
}

// --- The whole picture ----------------------------------------------------------------------

interface Ids {
  unlit: string;
  lit: string;
  wideLit: string;
  clockLit: string;
  clockUnlit: string;
  clip: (i: number) => string;
  clockClip: string;
}

const idsFor = (prefix: string): Ids => ({
  unlit: `${prefix}-u`,
  lit: `${prefix}-l`,
  wideLit: `${prefix}-w`,
  clockLit: `${prefix}-kl`,
  clockUnlit: `${prefix}-ku`,
  clip: (i) => `${prefix}-c${i}`,
  clockClip: `${prefix}-kc`,
});

interface Refs {
  clips: SVGElement[];
  patterns: SVGElement[];
  clock?: SVGElement;
}

function scene(options: AveOptions, ids: Ids, paths: string[], clock: string, refs?: Refs): VNode[] {
  const defs = h('defs', {}, [
    ledPattern(ids.unlit, UNLIT, false),
    ledPattern(ids.lit, options.color, true, refs ? (element) => (refs.patterns[0] = element) : undefined),
    ledPattern(ids.wideLit, options.wideColor, true, refs ? (element) => (refs.patterns[1] = element) : undefined),
    ledPattern(ids.clockLit, CLOCK_LIT, true),
    ledPattern(ids.clockUnlit, CLOCK_UNLIT, false),
    ...PANELS.map((_, i) => h('clipPath', { id: ids.clip(i) }, [h('path', { d: paths[i] ?? '' }, [], refs ? (element) => (refs.clips[i] = element) : undefined)])),
    h('clipPath', { id: ids.clockClip }, [h('path', { d: clock }, [], refs ? (element) => (refs.clock = element) : undefined)]),
  ]);
  const face = options.face === 'white' ? whiteFace(options) : adifFace(options);
  const leds = PANELS.flatMap((panel, i) => [
    // Square windows, as photographed.
    h('rect', { x: panel.x - 1.3, y: panel.y - 1.3, width: panel.cols + 2.6, height: PANEL_ROWS + 2.6, fill: BEZEL, stroke: BEZEL_EDGE, 'stroke-width': 0.35 }),
    h('rect', { x: panel.x - 0.4, y: panel.y - 0.4, width: panel.cols + 0.8, height: PANEL_ROWS + 0.8, fill: PANEL }),
    h('rect', { x: panel.x, y: panel.y, width: panel.cols, height: PANEL_ROWS, fill: `url(#${ids.unlit})` }),
    h('rect', { x: panel.x, y: panel.y, width: panel.cols, height: PANEL_ROWS, fill: `url(#${panel.wide ? ids.wideLit : ids.lit})`, 'clip-path': `url(#${ids.clip(i)})` }),
  ]);
  const clockNodes: VNode[] = options.clock
    ? [
        h('rect', { x: CLOCK.x, y: CLOCK.y, width: CLOCK.width, height: CLOCK.height, rx: 0.6, fill: CLOCK_WINDOW }),
        h('rect', { x: CLOCK.x, y: CLOCK.y, width: CLOCK.width, height: CLOCK.height, fill: `url(#${ids.clockUnlit})`, opacity: 0.35 }),
        h('rect', { x: CLOCK.x, y: CLOCK.y, width: CLOCK.width, height: CLOCK.height, fill: `url(#${ids.clockLit})`, 'clip-path': `url(#${ids.clockClip})` }),
      ]
    : [];
  return [
    defs,
    h('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, rx: 2, fill: FRAME_COLOR[options.face], stroke: '#a9acb0', 'stroke-width': 0.6 }),
    // railboard: sin la placa de MP Electronics.
    h('g', { transform: `translate(${FRAME},${FRAME})` }, [...face, ...clockNodes, ...leds]),
  ];
}

export function describe(frame: AveFrame, options: AveOptions): string {
  const t = title(options.mode, options.regional);
  const head = [t.ca, t.es].filter(Boolean).join(' / ');
  const rows = frame.rows
    .filter((row) => row.time || row.place)
    .map((row) => [row.time, row.place, row.train, row.platform, row.remarks].filter(Boolean).join(' '));
  return [head, ...rows, frame.wide].filter(Boolean).join(' · ');
}

function root(frame: AveFrame, options: AveOptions, children: VNode[], titleRef?: (element: SVGElement) => void): VNode {
  return {
    tag: 'svg',
    attrs: { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'font-family': FONT_FAMILY, role: 'img' },
    children: [{ tag: 'title', attrs: {}, children: [describe(frame, options)], ref: titleRef }, ...children],
  };
}

const frameSeconds = (frame: AveFrame): number => (frame.clock === undefined ? RESTING : daySeconds(frame.clock, frame.zone ?? 'Europe/Madrid'));

export function renderToString(frame: AveFrame, options: AveOptions): string {
  const svg = root(frame, options, scene(options, idsFor('ave'), litPaths(frame, options, 0), clockPath(clockText(frameSeconds(frame)))));
  svg.attrs.width = 1200;
  svg.attrs.height = Math.round(((1200 * HEIGHT) / WIDTH) * 100) / 100;
  return toDocument(svg, 'destinoteca · tablero LED de MP Electronics de la alta velocidad Madrid-Barcelona · https://oierlauzi.github.io/destinoteca/');
}

let instances = 0;
/** Frames of a running clock arrive twice a second; one that stops coming is held. */
const HOLD_AFTER_MS = 1200;

export interface MountedAve {
  setFrame(frame: AveFrame): void;
  setOptions(options: AveOptions): void;
  destroy(): void;
}

export function mount(host: Element, initial: AveOptions, env: { ticker: Ticker }): MountedAve {
  const doc = host.ownerDocument;
  const ids = idsFor(`ave${++instances}`);
  let frame: AveFrame = { rows: [], wide: '' };
  let options = initial;
  let now = 0;
  let anchor = { seconds: RESTING, at: 0 };
  const run = new MarqueeRun();
  let shown: string[] = [];
  let shownOffset = -1;
  let shownClock = '';
  let refs: Refs = { clips: [], patterns: [] };
  let title: SVGElement | undefined;
  let element: SVGElement | undefined;

  // A hand-typed frame carries no time: the clock then keeps the viewer's.
  const seconds = (): number =>
    frame.clock === undefined ? (displayFakeDaySeconds() ?? daySeconds(Date.now(), 'Europe/Madrid')) : anchor.seconds + Math.min(now - anchor.at, HOLD_AFTER_MS) / 1000;
  const wideOffset = (): number => (options.wideScroll ? run.offset(now, frame.wide, options.wideSpeed) : 0);
  /** Columnas recorridas desde el montaje, a la velocidad de la fila de avisos. */
  const tick = (): number => (options.wideScroll ? Math.floor((now * options.wideSpeed) / 1000) : 0);
  let shownTick = -1;

  const build = (): void => {
    refs = { clips: [], patterns: [] };
    shownOffset = wideOffset();
    shownTick = tick();
    shown = litPaths(frame, options, shownOffset, shownTick);
    shownClock = clockText(seconds());
    element = toDom(root(frame, options, scene(options, ids, shown, clockPath(shownClock), refs), (node) => (title = node)), doc);
    // railboard: ocupa la caja del contenedor en las dos direcciones, sin deformarse.
    element.setAttribute('width', '100%');
    element.setAttribute('height', '100%');
    element.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    element.style.display = 'block';
    host.replaceChildren(element);
  };

  const draw = (force: boolean): void => {
    const time = clockText(seconds());
    if (time !== shownClock) {
      shownClock = time;
      refs.clock?.setAttribute('d', clockPath(time));
    }
    const offset = wideOffset();
    const t = tick();
    if (!force && offset === shownOffset && t === shownTick) return;
    shownOffset = offset;
    shownTick = t;
    const next = litPaths(frame, options, offset, t);
    next.forEach((d, i) => {
      if (d !== shown[i]) refs.clips[i]?.setAttribute('d', d);
    });
    shown = next;
  };

  const unsubscribe = env.ticker.subscribe((time) => {
    now = time;
    draw(false);
  });
  build();

  return {
    setFrame(next: AveFrame): void {
      frame = next;
      if (next.clock !== undefined) anchor = { seconds: frameSeconds(next), at: now };
      if (title) title.textContent = describe(frame, options);
      draw(true);
    },
    setOptions(next: AveOptions): void {
      options = next;
      build();
    },
    destroy(): void {
      unsubscribe();
      element?.remove();
    },
  };
}
