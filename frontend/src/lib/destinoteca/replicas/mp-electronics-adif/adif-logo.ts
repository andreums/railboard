/**
 * railboard: sin el logotipo de ADIF (marca registrada). El original lo dibuja
 * en la cabecera de los tableros cuando `options.logo`; aquí queda vacío.
 */
import { h, type VNode } from '../../hardware';

export const ADIF_LOGO_ASPECT = 1;

export function adifLogo(_right: number, _cy: number, _height: number, _fill: string, _symbolFill = _fill): VNode {
  return h('g', {});
}
