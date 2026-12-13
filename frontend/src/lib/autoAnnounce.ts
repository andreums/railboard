import type { Train } from "./api";
import type { AnnouncementType } from "./tts";

/** Lo mínimo de un tren que hace falta para detectar cambios entre dos lecturas. */
export type TrainSnap = { status: string; platform: string; expected: string };

export const snapOf = (t: Train): TrainSnap => ({
  status: t.status,
  platform: t.platform && t.platform !== "—" ? t.platform : "",
  expected: t.expected_time,
});

/**
 * Anuncio que corresponde a un cambio entre dos lecturas del mismo tren, o null si no hay que anunciar.
 * Un tren que aparece por primera vez NO se anuncia (evita repetir todo al recargar la pantalla).
 * Prioridad: cancelación, embarque, cambio de andén, retraso.
 */
export function announcementFor(
  prev: TrainSnap | undefined,
  now: TrainSnap,
  mode: "departures" | "arrivals" | "mixed",
): AnnouncementType | null {
  if (!prev) return null;
  if (now.status === "Cancelled" && prev.status !== "Cancelled") return "cancelled";
  if (now.status === "Boarding" && prev.status !== "Boarding") return mode === "arrivals" ? "at_platform" : "boarding";
  if (prev.platform && now.platform && prev.platform !== now.platform) return "platform_change";
  if (now.status === "Delayed" && (prev.status !== "Delayed" || prev.expected !== now.expected)) return "delay";
  return null;
}

/** Clave única de un anuncio concreto; sirve para no repetirlo si llega la misma lectura dos veces. */
export const announcementKey = (t: Train, type: AnnouncementType, now: TrainSnap) =>
  `${t.id}|${type}|${type === "platform_change" ? now.platform : type === "delay" ? now.expected : now.status}`;
