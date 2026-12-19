/**
 * Reloj ficticio compartido.
 *
 * En modo "fake" la hora de un display no es solo lo que pinta el reloj: la
 * siguen la megafonía, el orden de los paneles y la retirada automática de
 * trenes. Para que todos cuenten lo mismo (y no vuelva a empezar al recargar la
 * página) el servidor guarda el instante REAL en que se fijó la hora ficticia:
 *
 *   clockFakeAnchor = "<ms reales>@<hora simulada en ese instante>@<avance>@<hora fijada>@<run|pause>"
 *
 *   en marcha: hora simulada = hora en el ancla + (ahora real − ms) × avance   (módulo 24 h)
 *   parado:    hora simulada = hora en el ancla
 *
 * Como el reloj de una maqueta: al fijar la hora queda PARADO en ella hasta que
 * se le da a Iniciar (si no, empezaba a contar al guardar y, al abrir el panel
 * minutos después, ya marcaba 00:09 y había dado por salidos los primeros trenes).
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

export const anchorValue = (ms, base, step, start, running = false) =>
  `${Math.round(ms)}@${normalizeFakeTime(base)}@${normalizeStep(step)}@${normalizeFakeTime(start)}@${running ? "run" : "pause"}`;

/**
 * Ancla válida para la hora fijada y el avance actuales: { at, base, running }
 * (instante real, segundos simulados en ese instante y si el reloj anda); si no,
 * null. Las anclas antiguas (sin estado) están en marcha y las de tres campos
 * empiezan en la propia hora fijada.
 */
export function readAnchor(config) {
  const [ms, base, step, start = base, state = "run"] = String(config?.clockFakeAnchor ?? "").split("@");
  const at = Number(ms);
  if (!ms || !Number.isFinite(at) || !base) return null;
  if (normalizeFakeTime(start) !== normalizeFakeTime(config?.clockFakeTime)) return null;
  if (normalizeStep(step) !== normalizeStep(config?.clockFakeStepSeconds)) return null;
  return { at, base: secondsOf(base), running: state !== "pause" };
}

/** ¿Está en marcha el reloj ficticio? */
export const isRunning = (config) => isFake(config) && (readAnchor(config)?.running ?? false);

/** ¿Hay que fijar el ancla de esta configuración? (ficticio y sin ancla válida) */
export const needsAnchor = (config) => isFake(config) && readAnchor(config) === null;

/** Segundos del día (0 ≤ s < 86400) que marca el reloj ficticio en `realMs`. */
export function fakeSecondsOfDay(config, realMs = Date.now()) {
  const anchor = readAnchor(config) ?? { at: realMs, base: secondsOf(config?.clockFakeTime), running: false };
  const elapsed = anchor.running ? ((realMs - anchor.at) / 1000) * normalizeStep(config?.clockFakeStepSeconds) : 0;
  return (((anchor.base + elapsed) % DAY) + DAY) % DAY;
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
 * - Cambia el modo o la hora → el reloj queda PARADO en esa hora (Iniciar lo pone en marcha).
 * - Cambia solo el avance → sigue desde la hora que marca ahora, en marcha o parado como estaba.
 * - `clockFakeRestart: true` → vuelve a la hora fijada, parado.
 * - Guardar otros campos (pie, colores…) no toca el reloj.
 * Siempre quita `clockFakeAnchor`/`clockFakeRestart` del patch del cliente
 * (Iniciar y Pausar van por su propia ruta, ver clockControl).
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
    return { ...out, clockFakeAnchor: anchorValue(realMs, nowTime, step, time, curAnchor.running) };
  }
  return { ...out, clockFakeTime: time, clockFakeAnchor: anchorValue(realMs, time, step, time, false) };
}

/**
 * Mando del reloj de maqueta, el mismo para todos los displays (así van a la par):
 * - start: en marcha desde la hora que marca `reference` (o la fijada si no hay).
 * - pause: parado en la hora que marca.
 * - restart: parado en la hora fijada (`time`).
 * Devuelve los campos de reloj que se guardan tal cual en cada display.
 */
export function clockControl(action, { reference = null, time, step } = {}, realMs = Date.now()) {
  const start = normalizeFakeTime(time ?? reference?.clockFakeTime ?? "00:00:00");
  const pace = normalizeStep(step ?? reference?.clockFakeStepSeconds);
  // La hora que marca ahora el reloj de referencia (con su hora fijada y avance, si siguen siendo los mismos).
  const refValid = reference && isFake(reference) && readAnchor(reference) !== null
    && normalizeFakeTime(reference.clockFakeTime) === start && normalizeStep(reference.clockFakeStepSeconds) === pace;
  const current = refValid ? hhmmssOf(fakeSecondsOfDay(reference, realMs)) : start;
  const base = action === "restart" ? start : current;
  return {
    clockMode: "fake",
    clockFakeTime: start,
    clockFakeStepSeconds: String(pace),
    clockFakeAnchor: anchorValue(realMs, base, pace, start, action === "start"),
  };
}

/**
 * Ancla para una configuración ficticia que aún no la tiene (datos antiguos):
 * parado en su hora, a la espera de Iniciar.
 */
export const freshAnchor = (config, realMs = Date.now()) =>
  anchorValue(realMs, config?.clockFakeTime, config?.clockFakeStepSeconds, config?.clockFakeTime, false);
