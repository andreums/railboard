/**
 * Salida automática de trenes.
 *
 * Cada pocos segundos marca como "Departed" (o "Arrived" en modo llegadas)
 * los trenes cuya hora ya ha pasado, para que desaparezcan del panel a medida
 * que avanza el reloj, como en un panel real.
 *
 * Las horas se guardan como "HH:MM" sin fecha. Para no confundir un tren que
 * salió hace unos minutos con uno de mañana, solo se consideran salidos los
 * trenes cuya hora pasó dentro de una ventana reciente (WINDOW_MIN). Como el
 * proceso corre de forma continua, ningún tren se escapa de esa ventana
 * mientras el servidor esté en marcha.
 */
import { listTrains, updateTrain, getConfig, getStationDisplayConfig } from "../db.js";
import { broadcast } from "../ws.js";
import { displayNow } from "./simClock.js";

/** Minutos tras la hora en que el tren se retira (0 = justo a su hora). */
export const GRACE_MIN = 1;
/** Ventana hacia atrás en la que una hora se interpreta como "de hoy". */
export const WINDOW_MIN = 90;

const FINAL = new Set(["Departed", "Arrived"]);

/** Minutos transcurridos desde `hhmm` hasta `now`, normalizados a (-720, 720]. */
export function minutesSince(hhmm, now = new Date()) {
  const [h, m] = String(hhmm).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = Math.floor((now.getTime() - target.getTime()) / 60000);
  if (diff > 720) diff -= 1440;
  if (diff <= -720) diff += 1440;
  return diff;
}

/**
 * ¿Debe retirarse ya este tren?
 * - Normal/retrasado/adelantado: según la hora estimada.
 * - Cancelado: según la hora programada (deja de anunciarse a su hora).
 */
export function hasLeft(train, now = new Date(), { graceMin = GRACE_MIN, windowMin = WINDOW_MIN } = {}) {
  if (!train || FINAL.has(train.status)) return false;
  const ref = train.status === "Cancelled"
    ? train.scheduled_time
    : (train.expected_time && train.expected_time !== "—" ? train.expected_time : train.scheduled_time);
  const since = minutesSince(ref, now);
  return Number.isFinite(since) && since >= graceMin && since <= windowMin;
}

/**
 * Marca los trenes salidos. Devuelve cuántos ha retirado.
 * Cada tren se compara con la hora de SU display: con reloj ficticio, la
 * simulada (si no, un reloj que empieza a las 00:00 retiraría los trenes a la
 * hora real).
 */
export function departDueTrains(realNow = new Date()) {
  const global = getConfig();
  const finalStatus = global?.mode === "arrivals" ? "Arrived" : "Departed";
  const nowByStation = new Map();
  const nowFor = (stationId) => {
    if (!nowByStation.has(stationId)) {
      const config = (stationId != null && getStationDisplayConfig(stationId)) || global;
      nowByStation.set(stationId, displayNow(config, realNow.getTime()));
    }
    return nowByStation.get(stationId);
  };
  let changed = 0;
  for (const t of listTrains()) {
    if (hasLeft(t, nowFor(t.station_id ?? null))) {
      updateTrain(t.id, { status: finalStatus });
      changed++;
    }
  }
  if (changed > 0) broadcast({ type: "update", at: Date.now() });
  return changed;
}

/** Arranca el proceso periódico. Devuelve una función para pararlo. */
export function startAutoDepart({ intervalMs = 10_000 } = {}) {
  const tick = () => {
    try {
      const n = departDueTrains();
      if (n > 0) console.log(`[auto-depart] ${n} tren(es) retirado(s)`);
    } catch (err) {
      console.error("[auto-depart]", err.message);
    }
  };
  tick();
  const id = setInterval(tick, intervalMs);
  id.unref?.();
  return () => clearInterval(id);
}
