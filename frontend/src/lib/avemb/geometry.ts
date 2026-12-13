// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-ave-madrid-barcelona.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
import { MP_ADVANCE } from '../adifled/font';
import { PANEL_ROWS } from '../adifled/geometry';

/**
 * Where everything goes on the departure board of the Madrid-Barcelona
 * high-speed line, in units of the distance between two LEDs. Measured on
 * photographs of the board at Lleida Pirineus (2006, 2009, 2023), set
 * square: the panels and their font are those of MP Electronics' boards for
 * ADIF, a character advancing 8 LEDs in a panel 11 LEDs tall, but the train
 * field holds 8 characters, not 13, and a digital clock sits in the header.
 */
export { PANEL_ROWS };
export const ROWS = 7;

export type Column = 'time' | 'place' | 'train' | 'platform' | 'remarks';
export const COLUMNS: Column[] = ['time', 'place', 'train', 'platform', 'remarks'];

/** Characters of each field, from the longest texts photographed. */
export const CELLS: Record<Column, number> = {
  time: 5, // 14:31
  place: 18, // BARCELONA-ESTACION
  train: 8, // REGIONAL, AVE 3123
  platform: 4, // the number stands at the right: "  6C"
  remarks: 14, // TREN DE VAPOR, MIGUEL DE UNAM
};

/** The light frame around the face. */
export const FRAME = 8;
const SIDE = 5;
/**
 * Between one field's panels and the next. Each window reaches 1.3 LEDs past
 * its panel, so this leaves 2.4 LEDs of the face between windows, as much as
 * between rows, which is how the face shows between them in the photographs.
 */
const GAP = 5;
/** The green band of ADIF's face; on the white face, the room the title takes. */
export const HEADER = 26;
/** From the top of the face to the first row, with the legends above it. */
export const ROWS_TOP = 56;
export const ROW_PITCH = PANEL_ROWS + 5;
const BOTTOM = 6;

export const panelCols = (column: Column): number => CELLS[column] * MP_ADVANCE;

/** Left edge of each field's panels, from the face's left edge. */
export const FIELD_X = {} as Record<Column, number>;
{
  let x = SIDE;
  for (const column of COLUMNS) {
    FIELD_X[column] = x;
    x += panelCols(column) + GAP;
  }
}

export const FACE_WIDTH = FIELD_X.remarks + panelCols('remarks') + SIDE;
export const rowY = (row: number): number => ROWS_TOP + row * ROW_PITCH;
/** The row of notices, as far as the rows go, a row's pitch under the last. */
export const WIDE = { x: FIELD_X.time, y: rowY(ROWS), cols: FACE_WIDTH - 2 * SIDE };
export const FACE_HEIGHT = WIDE.y + PANEL_ROWS + BOTTOM;

export const WIDTH = FACE_WIDTH + 2 * FRAME;
export const HEIGHT = FACE_HEIGHT + 2 * FRAME;

/**
 * The clock's dark window, in the top right corner of the face, reaching the
 * foot of the header; its digits are 9 LEDs wide and 16 tall.
 */
export const CLOCK = { x: FACE_WIDTH - 10 - 54, y: 6.5, width: 54, height: 19, rows: 16 };
