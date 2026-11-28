/**
 * Devuelve un animation-delay negativo que alinea una animación infinita de
 * periodo `periodMs` con un reloj global (epoch). Así, elementos montados en
 * instantes distintos quedan en la misma fase.
 */
export function syncedDelay(periodMs: number, now: number = Date.now()): string {
  return `-${now % periodMs}ms`;
}
