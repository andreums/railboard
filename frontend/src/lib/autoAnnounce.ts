import type { Train } from "./api";
import type { AnnouncementType } from "./tts";

/** Lo mínimo de un tren que hace falta para detectar cambios entre dos lecturas. */
export type TrainSnap = { status: string; platform: string; expected: string };

export const snapOf = (t: Train): TrainSnap => ({
  status: t.status,
  // «—» y «?» son marcadores de «sin vía»: asignar vía después no es un cambio de vía.
  platform: t.platform && t.platform !== "—" && t.platform.trim() !== "?" ? t.platform.trim() : "",
  expected: t.expected_time,
});

/**
 * Anuncio que corresponde a un cambio entre dos lecturas del mismo tren, o null si no hay que anunciar.
 * Un tren que aparece por primera vez NO se anuncia (evita repetir todo al recargar la pantalla).
 * Prioridad: cancelación, próxima salida, salida inmediata, entrada en vía, embarque, cambio de andén, retraso.
 */
export function announcementFor(
  prev: TrainSnap | undefined,
  now: TrainSnap,
  mode: "departures" | "arrivals" | "mixed",
): AnnouncementType | null {
  if (!prev) return null;
  if (now.status === "Cancelled" && prev.status !== "Cancelled") return "cancelled";
  // «Próxima salida» puesta a mano: anuncia al momento el aviso con destino, paradas y vía.
  if (now.status === "NextDeparture" && prev.status !== "NextDeparture") return mode === "arrivals" ? null : "pre_departure";
  // «Salida inmediata» y «Entrando en vía» (puestos a mano): anuncian al momento su mensaje.
  if (now.status === "ImminentDeparture" && prev.status !== "ImminentDeparture") return mode === "arrivals" ? null : "imminent_departure";
  if (now.status === "Arriving" && prev.status !== "Arriving") return "arriving";
  if (now.status === "Boarding" && prev.status !== "Boarding") return mode === "arrivals" ? "at_platform" : "boarding";
  if (prev.platform && now.platform && prev.platform !== now.platform) return "platform_change";
  if (now.status === "Delayed" && (prev.status !== "Delayed" || prev.expected !== now.expected)) return "delay";
  return null;
}

/** Clave única de un anuncio concreto; sirve para no repetirlo si llega la misma lectura dos veces. */
export const announcementKey = (t: Train, type: AnnouncementType, now: TrainSnap) =>
  // El aviso de 5 min y el de 1 min van por hora de salida: si ya sonó (a mano o por reloj) no se repite.
  `${t.id}|${type}|${type === "platform_change" ? now.platform : type === "delay" || type === "pre_departure" || type === "ready_to_depart" ? now.expected : now.status}`;

// ── Anuncios por cuenta atrás (antes de la hora de salida) ──────────────────

/** Anuncios por tiempo: 5 min antes (con paradas) y 1 min antes («va a efectuar su salida»). */
export type TimedType = "pre_departure" | "ready_to_depart";

/**
 * Minutos que faltan hasta una hora «HH:MM» (hora local de la pantalla). null si no es una hora válida.
 * Una hora que ya pasó hace más de 12 h se interpreta como de mañana (cruce de medianoche).
 */
export function minutesUntil(time: string | null | undefined, nowMs: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  const now = new Date(nowMs);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0).getTime();
  let diff = (target - nowMs) / 60_000;
  if (diff < -12 * 60) diff += 24 * 60;
  return diff;
}

/**
 * Anuncio por tiempo que toca al pasar de `prev` a `minutes` minutos para la salida.
 * - Se dispara al cruzar el umbral (de más de 5 a 5 o menos; de más de 1 a 1 o menos).
 * - Si la pantalla ve el tren por primera vez ya dentro de la ventana, solo se anuncia si
 *   queda casi todo el margen (≥4 min para el de 5 min, ≥0,5 min para el de 1 min):
 *   así una recarga no repite avisos que ya sonaron.
 * - Un tren que ya salió (minutos negativos) no se anuncia.
 */
export function timedAnnouncementFor(prev: number | undefined, minutes: number | null): TimedType | null {
  if (minutes === null || minutes < 0) return null;
  if (minutes <= 1) {
    if (prev === undefined) return minutes >= 0.5 ? "ready_to_depart" : null;
    return prev > 1 ? "ready_to_depart" : null;
  }
  if (minutes <= 5) {
    if (prev === undefined) return minutes >= 4 ? "pre_departure" : null;
    return prev > 5 ? "pre_departure" : null;
  }
  return null;
}
