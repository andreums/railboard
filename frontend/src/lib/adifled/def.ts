// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-adif/def.ts, sin los esquemas de parámetros.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
import type { Mode, Regional } from './labels';

/**
 * The LED departure and arrival board that MP Electronics made for ADIF's
 * long-distance stations: a printed header, seven rows of five LED panels
 * (time, destination or origin, train, platform, remarks) and a wide row
 * underneath. Rows have been photographed in amber, green and red.
 */
export interface AdifRow {
  time: string;
  /** Destination when departing, origin when arriving. */
  place: string;
  /** The product, then the number(s): "IRYO 06110", "A 03073/34073". */
  train: string;
  platform: string;
  remarks: string;
}

export interface AdifFrame {
  rows: AdifRow[];
  /** The wide row. */
  wide: string;
  [key: string]: unknown;
}

export interface AdifOptions {
  mode: Mode;
  regional: Regional;
  header: 'green' | 'tab';
  /** railboard: never drawn; kept so the ported code reads the same. */
  logo: boolean;
  service: string;
  serviceEn: string;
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

export const AMBER = '#ffa62b';
export const GREEN = '#5df08f';
export const RED = '#ff3b30';

export const DEFAULT_ADIF_OPTIONS: AdifOptions = {
  mode: 'departures',
  regional: '',
  header: 'green',
  logo: false,
  service: '',
  serviceEn: '',
  remarksEn: 'REMARKS',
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
