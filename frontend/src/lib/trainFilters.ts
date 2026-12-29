/**
 * Lista de trenes de un display en el panel: qué se ve, en qué orden y qué cambia cada atajo.
 * Lógica pura, sin React, para poder probarla.
 */
import type { Train } from "./api";
import { departureOrderKey, signedMinutesFrom } from "./boardOrder";
import { fold } from "./catalogFilters";
import { isFinalStatus } from "./trainStatus";

export type TrainView = "pending" | "departed" | "all";
export interface TrainFilters { view: TrainView; text: string; type: string; operator: string; platform: string }
export const NO_FILTERS: TrainFilters = { view: "pending", text: "", type: "", operator: "", platform: "" };

const platformOf = (t: Train) => (t.platform && t.platform !== "-" ? t.platform : "");

export function filterTrains(trains: Train[], f: TrainFilters, now: Date): Train[] {
  const words = fold(f.text).split(/\s+/).filter(Boolean);
  return trains
    .filter((t) => {
      if (f.view !== "all" && isFinalStatus(t.status) !== (f.view === "departed")) return false;
      if (f.type && (t.type_code || "") !== f.type) return false;
      if (f.operator && (t.operator_name || "") !== f.operator) return false;
      if (f.platform && platformOf(t) !== f.platform) return false;
      const haystack = fold([t.number, t.origin, t.destination, t.operator_name, t.type_code, t.scheduled_time, ...(t.stops || [])].join(" "));
      return words.every((w) => haystack.includes(w));
    })
    .sort((a, b) => departureOrderKey(a.scheduled_time, a.expected_time, now) - departureOrderKey(b.scheduled_time, b.expected_time, now));
}

/** Valores presentes en la lista, para no ofrecer filtros que no dan nada. */
export function filterOptions(trains: Train[]) {
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  return { types: unique(trains.map((t) => t.type_code || "")), operators: unique(trains.map((t) => t.operator_name || "")), platforms: unique(trains.map(platformOf)) };
}

export function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const clockText = (now: Date) => `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

/** Suma (o resta) retraso sobre la hora estimada. Nunca queda antes de la programada. */
export function delayPatch(train: Train, minutes: number, now: Date): Partial<Train> {
  const scheduled = train.scheduled_time;
  let expected = addMinutes(train.expected_time || scheduled, minutes);
  // Un tren ya salido se recupera contando desde ahora: si no, volvería a marcarse como salido.
  if (isFinalStatus(train.status) && minutes > 0) expected = addMinutes(clockText(now), minutes);
  const [h, m] = scheduled.split(":").map(Number);
  const base = new Date(now);
  base.setHours(h, m, 0, 0);
  const late = signedMinutesFrom(expected, base);
  return late > 0 ? { expected_time: expected, status: "Delayed" as Train["status"] } : { expected_time: scheduled, status: "Scheduled" as Train["status"] };
}
