import type { BooleanField } from '../params';
import type { ReplicaDef } from './types';

/**
 * The glow of a display's own lamp: the fluorescent tube behind a flip-dot
 * window, under a flip-dot line or under a clock's digits. A replica that can draw it offers it as
 * a setting under this URL key, the same for all, so that an installation
 * lights every display hung there or none, with one switch.
 */
export const LIGHT_KEY = 'luz';

export const lightField = (fallback: boolean): BooleanField => ({
  key: 'light', urlKey: LIGHT_KEY, type: 'boolean', label: 'player.opt.light', help: 'player.opt.light.help', default: fallback,
});

/** Whether a replica can draw its lamp's glow. */
export const drawsLight = (def: ReplicaDef): boolean =>
  def.options.fields.some((field) => field.type !== 'switch' && (field.urlKey ?? field.key) === LIGHT_KEY);
