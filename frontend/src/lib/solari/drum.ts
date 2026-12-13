// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca).
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.

// Parte de src/lib/replicas/solari-renfe/drum.ts y logos.ts: solo el tambor de
// tarjetas rotuladas. No se copian placas ni logotipos de Renfe.
import { cp437, h, type VNode } from './svg';
import { FLAP, type Variant } from './geometry';

/** A printed plate's ground; unused here, since every card is lettered. */
export const PLATE = '#efece1';
export type Pills = Readonly<Record<string, string>>;
export const NO_PILLS: Pills = {};

/** What the boards of the seventies and eighties say, read off the photographs. */
const ROTULADO: Record<Variant, string[]> = {
  largo: ['TALGO', 'TALGO PENDULAR', 'TALGO EXTREMADURA', 'RAPIDO', 'RAP. ARAGON', 'EXPRESO', 'ELECTROTREN', 'INTERURBANO', 'TER', 'ESTRELLA'],
  // railboard: «CERC», el producto de Cercanías, como lo rotula la réplica de destinoteca.
  cercanias: ['TRANVIA', 'CERC'],
};

/**
 * railboard: a card is either lettered (its text) or a printed plate carrying
 * the logo railboard keeps for the train type, keyed `TEXT@logo:URL`. The plate
 * is pale, as on the board in the 2000s; no Renfe artwork is drawn here, only
 * the image the display's owner uploaded for the type.
 */
const LOGO = '@logo:';
export const logoCard = (text: string, url: string): string => `${text}${LOGO}${url}`;
const logoOf = (key: string): string | undefined => {
  const at = key.indexOf(LOGO);
  return at < 0 ? undefined : key.slice(at + LOGO.length) || undefined;
};

/** Room around the logo on its plate, in board units. */
const PLATE_PAD = { x: 1.2, y: 0.9 };

export function plateOf(key: string): ((x: number, y: number, width: number, pills: Pills) => VNode[]) | undefined {
  const url = logoOf(key);
  if (!url) return undefined;
  return (x, y, width) => [
    h('image', {
      href: url,
      x: x + PLATE_PAD.x,
      y: y + PLATE_PAD.y,
      width: width - 2 * PLATE_PAD.x,
      height: FLAP.height - 2 * PLATE_PAD.y,
      preserveAspectRatio: 'xMidYMid meet',
    }),
  ];
}

export const textOf = (key: string): string => {
  const at = key.indexOf(LOGO);
  return at < 0 ? key : key.slice(0, at);
};

/** The drum a board is set to: the cards built by hand when there are any, otherwise the lettered words. */
export function drumOf(variant: Variant, options: { flaps?: unknown }): string[] {
  const own = options.flaps;
  if (Array.isArray(own) && own.length) return ['', ...own.map(String)];
  return ['', ...ROTULADO[variant]];
}

/**
 * `blanco` leaves the flap empty when the drum has no card for the train, as
 * the machine would; `rotulada` letters the name instead, so the board stays
 * readable with today's trains.
 */
export type Fallback = 'rotulada' | 'blanco';
export const fallbackOf = (options: { fallback?: unknown }): Fallback => (options.fallback === 'blanco' ? 'blanco' : 'rotulada');

export function cardFor(drum: string[], text: string, fallback: Fallback = 'rotulada'): string {
  // A plate with the type's logo is its own card, whatever the drum carries.
  if (logoOf(text)) return text;
  const said = cp437.fold(text).trim().replace(/\s+/g, ' ');
  if (!said) return '';
  for (const key of drum) if (key === said) return key;
  return fallback === 'blanco' ? '' : said;
}
