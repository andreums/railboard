// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-ave-madrid-barcelona/def.ts, sin los esquemas de parámetros.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
import { AMBER, RED } from '../adifled/def';
import type { Face, Mode, Regional } from './labels';

/**
 * The LED departure board of the Madrid-Barcelona high-speed line, as at
 * Lleida Pirineus: seven rows of five LED panels (time, destination, train,
 * platform, remarks), a row of notices across the whole width and a digital
 * clock in the header. The same unit has worn two faces: a white one, and
 * later ADIF's.
 */
export interface AveRow {
  time: string;
  place: string;
  /** The product on the left, the number on the right: "AVE 3123", "R  15624". */
  train: string;
  platform: string;
  remarks: string;
}

export interface AveFrame {
  rows: AveRow[];
  wide: string;
  /** Station time, for the clock. */
  clock?: number;
  zone?: string;
  [key: string]: unknown;
}

export interface AveOptions {
  face: Face;
  mode: Mode;
  regional: Regional;
  clock: boolean;
  remarksEn: string;
  color: string;
  wideColor: string;
  wideScroll: boolean;
  wideSpeed: number;
  wideIdle: string;
  deadOn: number;
  deadOff: number;
  deadRows: number;
  deadSeed: number;
  [key: string]: unknown;
}

/** Los valores por defecto de destinoteca: cara blanca, catalán, con reloj. */
export const DEFAULT_AVE_OPTIONS: AveOptions = {
  face: 'white',
  mode: 'departures',
  regional: 'ca',
  clock: true,
  remarksEn: 'OBSERVATIONS',
  color: AMBER,
  wideColor: RED,
  wideScroll: true,
  wideSpeed: 24,
  wideIdle: '',
  deadOn: 0,
  deadOff: 0,
  deadRows: 0,
  deadSeed: 1,
};
