/**
 * Reloj ficticio compartido.
 *
 * En modo "fake" la hora de un display no es solo lo que pinta el reloj: la
 * siguen la megafonía, el orden de los paneles y la retirada automática de
 * trenes. Para que todos cuenten lo mismo (y no vuelva a empezar al recargar la
 * página) el servidor guarda el instante REAL en que se fijó la hora ficticia:
 *
 *   clockFakeAnchor = "<ms reales>@<hora simulada en ese instante>@<avance>@<hora fijada>"
 *
 *   hora simulada = hora en el ancla + (ahora real − ms) × avance   (módulo 24 h)
 *
 * El ancla lleva la hora fijada (clockFakeTime) y el avance a los que
 * corresponde: si alguno cambia, deja de valer y se vuelve a fijar. Cambiar solo
 * el avance re-ancla en la hora que marca en ese momento sin tocar clockFakeTime. Solo se intercambian segundos del
 * día (no instantes), así que servidor y navegador coinciden aunque estén en
 * zonas horarias distintas.
 */

const DAY = 86_400;

/** "H:M[:S]" → "HH:MM:SS" (por defecto 12:00:00). */
export function normalizeFakeTime(value) {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(value ?? "").trim());
  const h = m ? Math.min(23, Number(m[1])) : 12;
  const mi = m ? Math.min(59, Number(m[2])) : 0;
  const s = m && m[3] != null ? Math.min(59, Number(m[3])) : 0;
  return [h, mi, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export function normalizeStep(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

const secondsOf = (hhmmss) => {
  const [h, m, s] = normalizeFakeTime(hhmmss).split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

const hhmmssOf = (seconds) => {
  const t = ((Math.floor(seconds) % DAY) + DAY) % DAY;
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

export const isFake = (config) => config?.clockMode === "fake";

const anchorValue = (ms, base, step, start) =>
  `${Math.round(ms)}@${normalizeFakeTime(base)}@${normalizeStep(step)}@${normalizeFakeTime(start)}`;

/**
 * Ancla válida para la hora fijada y el avance actuales: { at, base } (instante
 * real y segundos simulados en ese instante); si no, null. Las anclas antiguas de
 * tres campos empiezan en la propia hora fijada.
 */
export function readAnchor(config) {
  const [ms, base, step, start = base] = String(config?.clockFakeAnchor ?? "").split("@");
  const at = Number(ms);
  if (!ms || !Number.isFinite(at) || !base) return null;
  if (normalizeFakeTime(start) !== normalizeFakeTime(config?.clockFakeTime)) return null;
  if (normalizeStep(step) !== normalizeStep(config?.clockFakeStepSeconds)) return null;
  return { at, base: secondsOf(base) };
}

/** ¿Hay que fijar el ancla de esta configuración? (ficticio y sin ancla válida) */
export const needsAnchor = (config) => isFake(config) && readAnchor(config) === null;

/** Segundos del día (0 ≤ s < 86400) que marca el reloj ficticio en `realMs`. */
export function fakeSecondsOfDay(config, realMs = Date.now()) {
  const anchor = readAnchor(config) ?? { at: realMs, base: secondsOf(config?.clockFakeTime) };
  return (((anchor.base + ((realMs - anchor.at) / 1000) * normalizeStep(config?.clockFakeStepSeconds)) % DAY) + DAY) % DAY;
}

/**
 * Hora del display como Date local (hoy a la hora simulada). Con reloj del
 * sistema, la hora real.
 */
export function displayNow(config, realMs = Date.now()) {
  if (!isFake(config)) return new Date(realMs);
  const d = new Date(realMs);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + fakeSecondsOfDay(config, realMs) * 1000);
}

/**
 * Campos que hay que añadir a `patch` al guardar sobre `current`:
 * - Cambia el modo o la hora → el reloj arranca ahora desde esa hora.
 * - Cambia solo el avance → sigue desde la hora que marca ahora (no salta atrás).
 * - `clockFakeRestart: true` → vuelve a arrancar desde la hora indicada.
 * - Guardar otros campos (pie, colores…) no toca el reloj.
 * Siempre quita `clockFakeAnchor`/`clockFakeRestart` del patch del cliente.
 */
export function clockPatch(current, patch, realMs = Date.now()) {
  const out = { ...patch };
  const restart = out.clockFakeRestart === true || out.clockFakeRestart === "true";
  delete out.clockFakeAnchor;
  delete out.clockFakeRestart;
  delete out.serverNow;

  const next = { ...current, ...out };
  if (!isFake(next)) return out;

  const time = normalizeFakeTime(next.clockFakeTime);
  const step = normalizeStep(next.clockFakeStepSeconds);
  const curTime = normalizeFakeTime(current?.clockFakeTime);
  const curStep = normalizeStep(current?.clockFakeStepSeconds);
  const curAnchor = isFake(current) ? readAnchor(current) : null;

  if (!restart && curAnchor !== null && time === curTime) {
    if (step === curStep) return out; // nada del reloj ha cambiado
    // Solo el avance: se sigue desde la hora que marca ahora mismo (la hora fijada no cambia).
    const nowTime = hhmmssOf(fakeSecondsOfDay(current, realMs));
    return { ...out, clockFakeAnchor: anchorValue(realMs, nowTime, step, time) };
  }
  return { ...out, clockFakeTime: time, clockFakeAnchor: anchorValue(realMs, time, step, time) };
}

/** Ancla para una configuración ficticia que aún no la tiene (datos antiguos). */
export const freshAnchor = (config, realMs = Date.now()) =>
  anchorValue(realMs, config?.clockFakeTime, config?.clockFakeStepSeconds, config?.clockFakeTime);
