// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca),
// src/lib/replicas/mp-electronics-ave-madrid-barcelona.
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.
import { columnLegend as adifLegend, TITLES as ADIF_TITLES, type Mode } from '../adifled/labels';
import type { Column } from './geometry';

/**
 * The printed words of the two faces.
 *
 * - ADIF's face is that of its own boards: Spanish, then Catalan where it is
 *   spoken, then English in small capitals (Lleida, 2009 and 2023).
 * - The white face, the first, prints Catalan in bold italics over Spanish in
 *   italics, and no English («Sortides / Salidas», Lleida, 2005-2006). Its
 *   arrivals board has not been photographed: «Arribades / Llegadas» and
 *   «Procedència / Procedencia» are the usual words.
 */
export type Face = 'adif' | 'white';
export type Regional = '' | 'ca';
export type { Mode };

export interface Words {
  es: string;
  ca?: string;
  en: string;
}

export function title(mode: Mode, regional: Regional): Words {
  const t = ADIF_TITLES[mode];
  return { es: t.es, ca: regional ? t.regional.ca : undefined, en: t.en };
}

export function legend(column: Column, mode: Mode, regional: Regional, remarksEn: string): Words {
  const l = adifLegend(column, mode, remarksEn);
  return { es: l.es, ca: regional ? l.regional.ca : undefined, en: l.en };
}

/** What the row of notices shows with nothing to announce. Not photographed: the title, as on ADIF's boards. */
export function idleText(mode: Mode, face: Face, regional: Regional): string {
  const t = title(mode, regional);
  if (face === 'white') return [t.ca, t.es].filter(Boolean).join('/').toUpperCase();
  return `${t.es.toUpperCase()}/${t.en}`;
}
