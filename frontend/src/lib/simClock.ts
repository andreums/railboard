/**
 * Hora del display: la real o, con reloj ficticio, la simulada.
 *
 * El servidor fija un ancla al guardar la hora ficticia
 * (`clockFakeAnchor`, ver
 * backend/src/services/simClock.js). Con ella, el reloj, la megafonía, el orden
 * de los paneles y la retirada de trenes cuentan la misma hora, y no vuelve a
 * empezar al recargar la página.
 *
 * Cada pantalla muestra un solo display: `setDisplayClock` registra su
 * configuración al cargarla y `displayNow()` la usa en todo el código de paneles.
 */

export interface ClockConfig {
  clockMode?: "real" | "fake" | string;
  clockFakeTime?: string;
  clockFakeStepSeconds?: string | number;
  clockFakeAnchor?: string;
  /** Hora real del servidor al responder (corrige el reloj del dispositivo). */
  serverNow?: number;
}

const DAY = 86_400;

function normalizeFakeTime(value?: string): string {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(value ?? "").trim());
  const h = m ? Math.min(23, Number(m[1])) : 12;
  const mi = m ? Math.min(59, Number(m[2])) : 0;
  const s = m && m[3] != null ? Math.min(59, Number(m[3])) : 0;
  return [h, mi, s].map((n) => String(n).padStart(2, "0")).join(":");
}

const normalizeStep = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 1;
};

const secondsOf = (hhmmss?: string): number => {
  const [h, m, s] = normalizeFakeTime(hhmmss).split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

export const isFakeClock = (config?: ClockConfig | null): boolean => config?.clockMode === "fake";

/**
 * Ancla válida para la hora fijada y el avance actuales: { at, base } (instante
 * real y segundos simulados en ese instante). Formato:
 * "<ms>@<hora en el ancla>@<avance>@<hora fijada>"; las anclas antiguas de tres
 * campos empiezan en la propia hora fijada.
 */
export function readAnchor(config?: ClockConfig | null): { at: number; base: number } | null {
  const [ms, base, step, start = base] = String(config?.clockFakeAnchor ?? "").split("@");
  const at = Number(ms);
  if (!ms || !Number.isFinite(at) || !base) return null;
  if (normalizeFakeTime(start) !== normalizeFakeTime(config?.clockFakeTime)) return null;
  if (normalizeStep(step) !== normalizeStep(config?.clockFakeStepSeconds)) return null;
  return { at, base: secondsOf(base) };
}

/**
 * Segundos del día del reloj ficticio en el instante real `realMs`.
 * Sin ancla válida (p. ej. una vista previa sin guardar) cuenta desde `fallbackAnchor`.
 */
export function fakeSecondsOfDay(config: ClockConfig, realMs: number, fallbackAnchor = realMs): number {
  const anchor = readAnchor(config) ?? { at: fallbackAnchor, base: secondsOf(config.clockFakeTime) };
  const s = anchor.base + ((realMs - anchor.at) / 1000) * normalizeStep(config.clockFakeStepSeconds);
  return ((s % DAY) + DAY) % DAY;
}

/** Hoy (hora local) a los `seconds` del día. */
function todayAt(seconds: number, realMs: number): Date {
  const d = new Date(realMs);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + seconds * 1000);
}

/** Hora del display para una configuración concreta. */
export function displayTimeFor(config: ClockConfig | null | undefined, realMs: number, fallbackAnchor?: number): Date {
  if (!config || !isFakeClock(config)) return new Date(realMs);
  return todayAt(fakeSecondsOfDay(config, realMs, fallbackAnchor), realMs);
}

// ---- reloj registrado de la pantalla ----

let registered: { config: ClockConfig; offsetMs: number; since: number } | null = null;

/** Registra la configuración del display (llamar cada vez que se recarga). */
export function setDisplayClock(config: ClockConfig | null | undefined, receivedAt: number = Date.now()): void {
  if (!config) {
    registered = null;
    return;
  }
  const offsetMs = typeof config.serverNow === "number" && Number.isFinite(config.serverNow) ? config.serverNow - receivedAt : registered?.offsetMs ?? 0;
  // Sin ancla, se cuenta desde el primer registro de esa misma hora (no desde cada recarga de datos).
  const sameClock =
    registered &&
    registered.config.clockFakeTime === config.clockFakeTime &&
    String(registered.config.clockFakeStepSeconds) === String(config.clockFakeStepSeconds);
  registered = { config, offsetMs, since: sameClock ? registered!.since : receivedAt + offsetMs };
}

/** ¿La pantalla va con reloj ficticio? */
export const displayClockIsFake = (): boolean => isFakeClock(registered?.config);

/** Hora real corregida con la del servidor. */
const realNowMs = (): number => Date.now() + (registered?.offsetMs ?? 0);

/** Hora del display (la simulada si el reloj es ficticio). */
export function displayNow(): Date {
  if (!registered || !isFakeClock(registered.config)) return new Date();
  return displayTimeFor(registered.config, realNowMs(), registered.since);
}

export const displayNowMs = (): number => displayNow().getTime();

/** Segundos del día del reloj ficticio, o null con reloj del sistema. */
export function displayFakeDaySeconds(): number | null {
  if (!registered || !isFakeClock(registered.config)) return null;
  return fakeSecondsOfDay(registered.config, realNowMs(), registered.since);
}

/** Solo para pruebas. */
export function resetDisplayClock(): void {
  registered = null;
}
