import { displayNow } from "./simClock";
/** Minutos de `now` a `hhmm`, normalizados a (-720, 720]. */
export function signedMinutesFrom(hhmm: string, now: Date = displayNow()): number {
  const [h, m] = hhmm.split(":").map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = Math.round((target.getTime() - now.getTime()) / 60000);
  if (diff > 720) diff -= 1440;
  if (diff <= -720) diff += 1440;
  return diff;
}

/** Margen tras la hora en que un tren sigue considerándose "inminente". */
const GRACE_MIN = 5;

/**
 * Clave de orden por hora programada (como los paneles de ADIF):
 * - un tren retrasado que aún no ha salido (estimada futura) conserva su
 *   puesto por hora programada, arriba del todo;
 * - una hora claramente pasada se interpreta como del día siguiente.
 */
export function departureOrderKey(scheduled: string, expected: string, now: Date = displayNow()): number {
  const s = signedMinutesFrom(scheduled, now);
  const e = signedMinutesFrom(expected || scheduled, now);
  if (s >= -GRACE_MIN) return s;
  if (e >= -GRACE_MIN) return s; // retrasado, pendiente de salir
  return s + 1440; // ya pasado → mañana
}
