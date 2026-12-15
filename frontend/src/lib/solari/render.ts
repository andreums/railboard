// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/solari-renfe. Copyright (c) 2026 Oier Lauzirika Zarrabeitia
// and contributors. Licencia MIT; ver frontend/src/lib/solari/LICENSE.

import { cp437, h, toDocument, toDom, type VNode } from './svg';
import type { Ticker } from './ticker';
import { ALTERNATING, type SolariFrame, type SolariOptions, type SolariRow } from './def';
import { cardFor, drumOf, fallbackOf, plateOf, textOf, PLATE, type Fallback, type Pills } from './drum';
import { LETTER_MARGIN, LETTER_SIZE, LETTER_SQUEEZE, wordLines } from './words';
import { boardBox, DEFAULT_ROWS, LEGEND_SIZE, FLAP, FLAP_GAP, layout, HOUR_FLAP, TITLES, type Layout, type Variant } from './geometry';

/** The dark skin: black flaps with white lettering on a dark panel. */
const FONT = "'DIN Condensed', 'Oswald', 'Roboto Condensed', 'Arial Narrow', sans-serif";
const PANEL_FILL = '#141514';
/** Flat, matte flaps: both halves the same black, as photographed. */
const FLAP_TOP = '#1e1f1e';
const FLAP_BOTTOM = '#1e1f1e';
const INK = '#f1eee2';
/**
 * The flaps' lettering nearly fills them, top to bottom: a grotesque of
 * Helvetica's widths (Arial and Liberation Sans share them), squeezed
 * to the narrow letters of the photographs.
 */
const LETTER_FONT = "Helvetica, Arial, 'Liberation Sans', sans-serif";
/** The centre of the hour's first digit, from its flap's left edge. */
const HOUR_DIGIT = 2.9;
const LEGEND_INK = '#c4c2b8';
const LAMP_OFF = '#4a1c15';
const LAMP_ON = '#ff5b38';

const fold = cp437.fold;

// --- What each flap can show, in the order its flaps fall --------------------------------

const CHARS = Array.from(' ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789-./');
const DIGITS = Array.from(' 0123456789');
const HOURS = ['', ...Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))];
const PLATFORMS = ['', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
type FlapKind = 'char' | 'digit' | 'hour' | 'platform' | 'word';

interface Flap {
  kind: FlapKind;
  x: number;
  y: number;
  width: number;
  seq: string[];
  /** Which row and field it belongs to, and for a character, its place in the field. */
  row: number;
  key: string;
  index: number;
}

interface Lamp {
  cx: number;
  cy: number;
  row: number;
  which: number;
}


function parts(l: Layout, drum: string[]): { flaps: Flap[]; lamps: Lamp[] } {
  const flaps: Flap[] = [];
  const lamps: Lamp[] = [];
  for (let row = 0; row < l.rows; row++) {
    const y = l.rowY(row);
    for (const field of l.fields) {
      const base = { y, row, key: field.key };
      switch (field.kind) {
        case 'word':
          flaps.push({ ...base, kind: 'word', x: field.x, width: field.width, seq: field.key === 't' ? drum : [''], index: 0 });
          break;
        case 'place':
          for (let i = 0; i < 12; i++) flaps.push({ ...base, kind: 'char', x: field.x + i * (FLAP.width + FLAP_GAP), width: FLAP.width, seq: CHARS, index: i });
          break;
        case 'time': {
          // The hour flap holds its two digits with no room before them, and the dot printed after them.
          const hourWidth = HOUR_FLAP;
          flaps.push({ ...base, kind: 'hour', x: field.x, width: hourWidth, seq: HOURS, index: 0 });
          const minutesX = field.x + hourWidth + FLAP_GAP;
          for (let i = 0; i < 2; i++) flaps.push({ ...base, kind: 'digit', x: minutesX + i * (FLAP.width + FLAP_GAP), width: FLAP.width, seq: DIGITS, index: i + 1 });
          break;
        }
        case 'platform':
          flaps.push({ ...base, kind: 'platform', x: field.x, width: field.width, seq: PLATFORMS, index: 0 });
          break;
        case 'lamps':
          for (let i = 0; i < 2; i++) lamps.push({ cx: field.x + 1.4 + i * 3.2, cy: y + FLAP.height / 2, row, which: i });
          break;
      }
    }
  }
  return { flaps, lamps };
}

/** What one flap should show for a row of the frame; a train flap turns to a card of its drum. */
function flapValue(flap: Flap, row: SolariRow | undefined, drum: string[], fallback: Fallback): string {
  const value = row?.[flap.key] ?? '';
  switch (flap.kind) {
    case 'word':
      return flap.key === 't' ? cardFor(drum, value, fallback) : fold(value).trim();
    case 'char':
      return fold(value).padEnd(12).slice(0, 12)[flap.index] ?? ' ';
    case 'platform':
      return value.trim();
    case 'hour':
    case 'digit': {
      const match = /^\s*(\d{1,2})[.:h](\d{2})\s*$/.exec(value);
      if (!match) return flap.kind === 'hour' ? '' : ' ';
      if (flap.kind === 'hour') return match[1]!.padStart(2, '0');
      return match[2]![flap.index - 1] ?? ' ';
    }
  }
}

/**
 * Whether lamp `which` of a row is lit. Steady lamps are lit by count; blinking
 * ones take turns, and `phase` says whose it is. Drawn without a clock, the first.
 */
const lampLit = (row: SolariRow | undefined, which: number, phase = 0): boolean => {
  const l = row?.l?.trim();
  if (l === ALTERNATING) return which === phase;
  return which < Math.max(0, Math.min(2, Number(l) || 0));
};

/** How long each lamp stays lit before the other takes over. Not measured: the boards' pace is not known. */
const BLINK_MS = 500;

// --- Drawing ----------------------------------------------------------------------

type Half = 'top' | 'bottom';

/** What is printed on a flap showing `value`, in board coordinates. The dot of an hour is low enough to be on its bottom half only. */
function printed(flap: Flap, value: string, half: Half, pills: Pills): VNode[] {
  if (flap.kind === 'word') {
    const plate = flap.key === 't' ? plateOf(value) : undefined;
    if (plate) return plate(flap.x, flap.y, flap.width, pills);
    // Set to a width of its own, so that it fits whatever the font.
    return wordLines(flap.key === 't' ? textOf(value) : value, flap.width).map((line) =>
      h('text', { x: flap.x + line.x, y: flap.y + line.baseline, 'font-family': LETTER_FONT, 'font-size': line.size, 'text-anchor': line.anchor, textLength: line.width, lengthAdjust: 'spacingAndGlyphs', fill: INK }, [line.text]),
    );
  }
  if (!value.trim()) return [];
  // Tall, narrow lettering from the top of the flap to its foot.
  const baseline = flap.y + FLAP.height - LETTER_MARGIN;
  const letter = (text: string, x: number): VNode => {
    const squeeze = /[MW]/.test(text) ? LETTER_SQUEEZE * 0.86 : LETTER_SQUEEZE;
    return h('text', { transform: `matrix(${squeeze} 0 0 1 ${x} ${baseline})`, 'font-family': LETTER_FONT, 'font-size': LETTER_SIZE, 'text-anchor': 'middle', fill: INK }, [text]);
  };
  if (flap.kind !== 'hour') return [letter(value, flap.x + flap.width / 2)];
  // The hour's digits are as far apart as the minutes', from the flap's left edge; its dot follows them on the line they stand on.
  const nodes = Array.from(value, (digit, i) => letter(digit, flap.x + HOUR_DIGIT + i * (FLAP.width + FLAP_GAP)));
  if (half === 'bottom') nodes.push(h('circle', { cx: flap.x + flap.width - 1.1, cy: baseline - 0.6, r: 0.6, fill: INK }));
  return nodes;
}

/** One half of a flap: its card and whatever of the lettering falls in it. */
function halfNodes(flap: Flap, half: Half, value: string, pills: Pills): VNode {
  const top = half === 'top' ? flap.y : flap.y + FLAP.height / 2;
  const box = { x: flap.x, y: top, width: flap.width, height: FLAP.height / 2 };
  return h('svg', { ...box, viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, overflow: 'hidden' }, halfContent(flap, half, value, pills));
}

/** A train flap with a logo is a printed plate, pale against the black flaps beside it. */
const cardOf = (flap: Flap, value: string, half: Half): string =>
  flap.key === 't' && flap.kind === 'word' && plateOf(value) ? PLATE : half === 'top' ? FLAP_TOP : FLAP_BOTTOM;

const halfContent = (flap: Flap, half: Half, value: string, pills: Pills): VNode[] => [
  h('rect', { x: flap.x, y: half === 'top' ? flap.y : flap.y + FLAP.height / 2, width: flap.width, height: FLAP.height / 2, rx: 0.4, fill: cardOf(flap, value, half) }),
  ...printed(flap, value, half, pills),
];

interface FlapRefs {
  top?: SVGElement;
  bottom?: SVGElement;
  /** The leaf that turns over the hinge during a change. */
  leaf?: SVGElement;
  leafHalf?: SVGElement;
}

/** The seam where a flap folds: nearly black on a black card, a faint line on a printed plate. */
const SEAM = { card: '#0e0e0e', plate: '#000000' };

function flapNodes(flap: Flap, value: string, pills: Pills, refs?: FlapRefs): VNode[] {
  const ref = (key: keyof FlapRefs) => (refs ? (element: SVGElement) => (refs[key] = element) : undefined);
  const nodes: VNode[] = [
    { ...halfNodes(flap, 'top', value, pills), ref: ref('top') },
    { ...halfNodes(flap, 'bottom', value, pills), ref: ref('bottom') },
  ];
  if (refs) nodes.push(h('g', { display: 'none' }, [{ ...halfNodes(flap, 'top', value, pills), ref: ref('leafHalf') }], ref('leaf')));
  const hinge = flap.y + FLAP.height / 2;
  // On a printed plate the fold is a shadow, faint enough to read over whatever ground it is printed on.
  const printedPlate = cardOf(flap, value, 'top') === PLATE;
  nodes.push(
    h('line', {
      x1: flap.x, y1: hinge, x2: flap.x + flap.width, y2: hinge,
      stroke: printedPlate ? SEAM.plate : SEAM.card, 'stroke-width': 0.22,
      ...(printedPlate ? { 'stroke-opacity': 0.14 } : {}),
    }),
  );
  return nodes;
}

/** railboard: filas del panel (1, 2 u 8) y rótulos de columna cambiados (llegadas). */
const rowsOf = (variant: Variant, options: SolariOptions): number => {
  const n = Math.round(Number(options.rows));
  return n >= 1 && n <= DEFAULT_ROWS[variant] ? n : DEFAULT_ROWS[variant];
};
const titleOf = (variant: Variant, options: SolariOptions): string => (typeof options.title === 'string' && options.title ? options.title : TITLES[variant]);
const legendOf = (field: { key: string; legend: string }, options: SolariOptions): string => {
  const o = options.legends as Record<string, string> | undefined;
  return (o && o[field.key]) || field.legend;
};

/** The board itself: its dark panel with the column legends. */
function board(l: Layout, options: SolariOptions): VNode[] {
  return [
    h('rect', { ...l.panel, fill: PANEL_FILL }),
    ...l.fields
      .filter((field) => field.legend)
      .map((field) =>
        h('text', { x: field.x + field.width / 2, y: l.legendY, 'text-anchor': 'middle', 'font-family': LETTER_FONT, 'font-size': LEGEND_SIZE, 'font-style': 'italic', fill: LEGEND_INK }, [legendOf(field, options)]),
      ),
  ];
}

/** The openings in the facade, one per field and row, each with a small bezel: the flaps of a field share theirs. */
function openings(l: Layout): VNode[] {
  const nodes: VNode[] = [];
  for (let row = 0; row < l.rows; row++) {
    for (const field of l.fields) {
      if (field.kind === 'lamps') continue;
      nodes.push(h('rect', { x: field.x - 0.7, y: l.rowY(row) - 0.7, width: field.width + 1.4, height: FLAP.height + 1.4, rx: 0.9, fill: '#0b0b0b', stroke: '#262726', 'stroke-width': 0.3 }));
    }
  }
  return nodes;
}

const lampNode = (lamp: Lamp, lit: boolean, ref?: (element: SVGElement) => void): VNode =>
  h('circle', { cx: lamp.cx, cy: lamp.cy, r: 1.15, fill: lit ? LAMP_ON : LAMP_OFF }, [], ref);

function scene(variant: Variant, frame: SolariFrame, options: SolariOptions, pills: Pills, refs?: { flaps: FlapRefs[]; lamps: SVGElement[] }): VNode[] {
  const l = layout(variant, rowsOf(variant, options));
  const drum = drumOf(variant, options);
  const fallback = fallbackOf(options);
  const { flaps, lamps } = parts(l, drum);
  const nodes: VNode[] = [...board(l, options), ...openings(l)];
  flaps.forEach((flap, i) => {
    const flapRefs = refs ? (refs.flaps[i] = {}) : undefined;
    nodes.push(...flapNodes(flap, flapValue(flap, frame.rows[flap.row], drum, fallback), pills, flapRefs));
  });
  lamps.forEach((lamp, i) => nodes.push(lampNode(lamp, lampLit(frame.rows[lamp.row], lamp.which), refs ? (element) => (refs.lamps[i] = element) : undefined)));
  return nodes;
}

/**
 * One card of the train drum on its own, for the form that builds a drum by
 * hand: the flap as it falls on the board, drawn at the size of the column it
 * belongs to.
 */
export function cardPreview(card: string, pills: Pills): VNode {
  const field = layout('largo', 1).fields[0]!;
  const flap: Flap = { kind: 'word', x: 0, y: 0, width: field.width, seq: [], row: 0, key: 't', index: 0 };
  // The opening it sits in comes too, so a pale plate has an edge against it.
  const bezel = 1.1;
  return h(
    'svg',
    { viewBox: `${-bezel} ${-bezel} ${field.width + 2 * bezel} ${FLAP.height + 2 * bezel}`, role: 'img', 'font-family': FONT },
    [
      h('title', {}, [textOf(card)]),
      h('rect', { x: -bezel, y: -bezel, width: field.width + 2 * bezel, height: FLAP.height + 2 * bezel, fill: PANEL_FILL }),
      h('rect', { x: -0.7, y: -0.7, width: field.width + 1.4, height: FLAP.height + 1.4, rx: 0.9, fill: '#0b0b0b', stroke: '#262726', 'stroke-width': 0.3 }),
      ...flapNodes(flap, card, pills),
    ],
  );
}

export function describe(variant: Variant, frame: SolariFrame): string {
  const rows = frame.rows
    .map((row) => Object.entries(row).filter(([key, value]) => key !== 'l' && value).map(([, value]) => value).join(' '))
    .filter(Boolean);
  return [TITLES[variant], ...rows].join(' · ');
}

/**
 * railboard: the frame around the panel, with the board's title. In the 1995
 * photograph of Chamartín the Cercanías board's frame is black, like the
 * long-distance one's; the title's lettering is not measured.
 */
const FRAME_FILL = '#0a0a0a';
function frameNodes(variant: Variant, rows: number, title: string = TITLES[variant]): VNode[] {
  const l = layout(variant, rows);
  return [
    h('rect', { x: 0, y: 0, width: l.width, height: l.height, fill: FRAME_FILL }),
    h('text', { x: l.width / 2, y: l.frame.title - 3, 'text-anchor': 'middle', 'font-family': LETTER_FONT, 'font-size': 9, 'font-weight': 'bold', 'letter-spacing': 1.2, fill: INK }, [title]),
  ];
}

function root(variant: Variant, frame: SolariFrame, children: VNode[], titleRef?: (element: SVGElement) => void, framed = false, rows: number = DEFAULT_ROWS[variant], title: string = TITLES[variant]): VNode {
  const box = boardBox(variant, rows);
  const l = layout(variant, rows);
  const { x, y, width, height } = framed ? { x: 0, y: 0, width: l.width, height: l.height } : box;
  return {
    tag: 'svg',
    attrs: { viewBox: `${x} ${y} ${width} ${height}`, 'font-family': FONT, role: 'img' },
    children: [{ tag: 'title', attrs: {}, children: [describe(variant, frame)], ref: titleRef }, ...(framed ? frameNodes(variant, rows, title) : []), ...children],
  };
}

export function renderToString(variant: Variant, frame: SolariFrame, options: SolariOptions, pills: Pills): string {
  const rows = rowsOf(variant, options);
  const svg = root(variant, frame, scene(variant, frame, options, pills), undefined, options.framed === true, rows, titleOf(variant, options));
  const { width, height } = options.framed === true ? layout(variant, rows) : boardBox(variant, rows);
  svg.attrs.width = 1200;
  svg.attrs.height = Math.round(((1200 * height) / width) * 100) / 100;
  return toDocument(svg, 'destinoteca · panel de paletas de Solari · https://oierlauzi.github.io/destinoteca/');
}

// --- Live: the rows change one after another, top to bottom -----------------------------------

/*
 * In the 2009 video of the Chamartín boards (SantanderXesco, YouTube, cited in
 * the long-distance entry) the rows change one after another, from the top
 * down. Here a row's flaps all start together and the next row with something
 * to change starts once they have all stopped; a change that comes while one
 * is turning waits for its turn, and the sweep goes on down before it starts
 * again at the top. That a row waits for the whole of the one above, with no
 * pause between them, is an assumption: the gap was not measured. The
 * Cercanías board, driven by the same system, is assumed to do the same.
 */

interface FlapState {
  flap: Flap;
  refs: FlapRefs;
  /** Where in its sequence it is, what it shows, and what it is turning to. */
  position: number;
  shown: string;
  target: string;
  steps: number;
  /** The flap turning now: from `shown` to `next`, started at `since`. */
  next?: string;
  since: number;
  phase: 0 | 1 | 2;
}

/** How many flaps fall to go from `from` to `to`; a value not on the flaps comes after a few. */
function stepsBetween(seq: string[], from: number, to: string): number {
  const at = seq.indexOf(to);
  if (at < 0) return Math.min(seq.length, 6);
  return (at - from + seq.length) % seq.length;
}

let instances = 0;

export interface MountedSolari {
  setFrame(frame: SolariFrame): void;
  setOptions(options: SolariOptions): void;
  destroy(): void;
}

export function mount(variant: Variant, host: Element, initial: SolariOptions, env: { ticker: Ticker }, pills: Pills): MountedSolari {
  const doc = host.ownerDocument;
  instances++;
  let options = initial;
  let frame: SolariFrame = { rows: [] };
  let states: FlapState[] = [];
  let lamps: Lamp[] = [];
  let lampRefs: SVGElement[] = [];
  let title: SVGElement | undefined;
  let element: SVGElement | undefined;
  let now = 0;
  /** The row whose flaps are turning, if any: only one at a time. */
  let active: number | undefined;
  let byRow: FlapState[][] = [];

  const paint = (target: SVGElement | undefined, flap: Flap, half: Half, value: string): void => {
    if (!target) return;
    const top = half === 'top' ? flap.y : flap.y + FLAP.height / 2;
    target.setAttribute('y', String(top));
    target.setAttribute('viewBox', `${flap.x} ${top} ${flap.width} ${FLAP.height / 2}`);
    target.replaceChildren(...halfContent(flap, half, value, pills).map((node) => toDom(node, doc)));
  };

  const build = (): void => {
    const refs = { flaps: [] as FlapRefs[], lamps: [] as SVGElement[] };
    const shape = parts(layout(variant, rowsOf(variant, options)), drumOf(variant, options));
    lamps = shape.lamps;
    element = toDom(root(variant, frame, scene(variant, frame, options, pills, refs), (node) => (title = node), options.framed === true, rowsOf(variant, options), titleOf(variant, options)), doc);
    // railboard: fit the host box both ways, keeping the proportions.
    element.setAttribute('width', '100%');
    element.setAttribute('height', '100%');
    element.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    element.style.display = 'block';
    host.replaceChildren(element);
    lampRefs = refs.lamps;
    states = shape.flaps.map((flap, i) => {
      const value = flapValue(flap, frame.rows[flap.row], drumOf(variant, options), fallbackOf(options));
      return { flap, refs: refs.flaps[i]!, position: Math.max(0, flap.seq.indexOf(value)), shown: value, target: value, steps: 0, since: 0, phase: 0 };
    });
    byRow = Array.from({ length: rowsOf(variant, options) }, (_, row) => states.filter((state) => state.flap.row === row));
    active = undefined;
  };

  const pending = (row: number): boolean => byRow[row]?.some((state) => state.steps > 0) ?? false;

  /** The row that turns next: the one turning until it is done, then the next below with work, then from the top. */
  const nextRow = (): number | undefined => {
    if (active !== undefined && pending(active)) return active;
    const rows = byRow.length;
    const from = active === undefined ? 0 : active + 1;
    for (let i = 0; i < rows; i++) {
      const row = (from + i) % rows;
      if (pending(row)) return row;
    }
    return undefined;
  };

  const stepMs = (): number => 1000 / Math.max(1, options.speed);

  /** The next card falls: the top already shows it, the old top falls over the hinge. */
  const beginStep = (state: FlapState): void => {
    state.position = (state.position + 1) % state.flap.seq.length;
    state.next = state.steps === 1 ? state.target : (state.flap.seq[state.position] ?? '');
    state.since = now;
    state.phase = 1;
    paint(state.refs.top, state.flap, 'top', state.next);
    paint(state.refs.leafHalf, state.flap, 'top', state.shown);
    state.refs.leaf?.removeAttribute('display');
  };

  const endStep = (state: FlapState): void => {
    state.shown = state.next ?? state.shown;
    state.next = undefined;
    state.steps--;
    state.phase = 0;
    paint(state.refs.bottom, state.flap, 'bottom', state.shown);
    state.refs.leaf?.setAttribute('display', 'none');
  };

  const hinge = (state: FlapState, scale: number): string => {
    const y = state.flap.y + FLAP.height / 2;
    return `matrix(1,0,0,${Math.max(0.001, scale)},0,${y * (1 - Math.max(0.001, scale))})`;
  };

  /** Which lamp of a blinking row is lit; changed only when it turns, so the rest of the time costs nothing. */
  let phase = 0;
  const paintLamps = (): void =>
    lampRefs.forEach((lamp, i) => {
      const info = lamps[i];
      if (info) lamp.setAttribute('fill', lampLit(frame.rows[info.row], info.which, phase) ? LAMP_ON : LAMP_OFF);
    });

  const unsubscribe = env.ticker.subscribe((time) => {
    now = time;
    const turn = Math.floor(now / BLINK_MS) % 2;
    if (turn !== phase) {
      phase = turn;
      paintLamps();
    }
    active = nextRow();
    if (active === undefined) return;
    for (const state of byRow[active]!) {
      if (state.steps <= 0) continue;
      if (state.phase === 0) beginStep(state);
      const t = (now - state.since) / stepMs();
      if (t >= 1) {
        endStep(state);
        if (state.steps > 0) beginStep(state);
        continue;
      }
      // First half: the old top folds down to the hinge. Second half: the new bottom unfolds from it.
      if (t >= 0.5 && state.phase === 1) {
        state.phase = 2;
        paint(state.refs.leafHalf, state.flap, 'bottom', state.next ?? '');
      }
      state.refs.leaf?.setAttribute('transform', hinge(state, state.phase === 1 ? 1 - 2 * t : 2 * t - 1));
    }
  });
  build();

  return {
    setFrame(next: SolariFrame): void {
      frame = next;
      if (title) title.textContent = describe(variant, next);
      for (const state of states) {
        const target = flapValue(state.flap, next.rows[state.flap.row], drumOf(variant, options), fallbackOf(options));
        if (target === state.target) continue;
        state.target = target;
        if (!options.animate) {
          if (state.phase) endStep(state);
          state.steps = 0;
          state.position = Math.max(0, state.flap.seq.indexOf(target));
          state.shown = target;
          paint(state.refs.top, state.flap, 'top', target);
          paint(state.refs.bottom, state.flap, 'bottom', target);
          continue;
        }
        // A flap already turning finishes its card, then goes on towards the new value.
        state.steps = (state.phase ? 1 : 0) + stepsBetween(state.flap.seq, state.position, target);
        if (state.steps === 0 && target !== state.shown) state.steps = 1;
      }
      paintLamps();
    },
    setOptions(next: SolariOptions): void {
      const reshape =
        fallbackOf(next) !== fallbackOf(options) ||
        rowsOf(variant, next) !== rowsOf(variant, options) ||
        JSON.stringify(next.legends ?? null) !== JSON.stringify(options.legends ?? null) ||
        titleOf(variant, next) !== titleOf(variant, options) ||
        drumOf(variant, next).join('\u0000') !== drumOf(variant, options).join('\u0000');
      options = next;
      if (reshape) build();
    },
    destroy(): void {
      unsubscribe();
      element?.remove();
    },
  };
}
