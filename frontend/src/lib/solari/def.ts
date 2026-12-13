// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca).
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.

// Tipos de src/lib/replicas/solari-renfe/def.ts, sin los esquemas de parámetros.

/** What the flaps show, row by row, as text: a time as "14.05" (or "14:05"). */
export type SolariRow = Record<string, string>;

/** `l`: "0", "1" or "2" lamps lit and steady, or this, for the two blinking in turn. */
export const ALTERNATING = '*';

export interface SolariFrame {
  rows: SolariRow[];
}

export interface SolariOptions {
  /** Cards of the train drum built by hand; empty = the default lettered drum. */
  flaps: string[];
  fallback: string;
  animate: boolean;
  /** Flaps per second: 9, measured on a Rodalies board (destinoteca). */
  speed: number;
  [key: string]: unknown;
}

export const DEFAULT_OPTIONS: SolariOptions = { flaps: [], fallback: 'rotulada', animate: true, speed: 9 };
