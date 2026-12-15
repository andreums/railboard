/**
 * De los trenes de railboard al modelo de destinoteca (BoardSnapshot), para
 * pasarlos por el selector y los presentadores originales de cada réplica.
 */
import type { Train } from "../api";
import { journeyStops } from "../../pages/DisplayPlatformVista";
import { atTimeOfDay } from "./model/time";
import type { BoardSnapshot, Call, Notice, Service, ServiceStatus } from "./model/types";
import { productLabel } from "../productNames";

export const TIME_ZONE = "Europe/Madrid";
const DAY = 24 * 3600 * 1000;
/** Como en los paneles de paletas: lo que pasó hace más de 6 h es de mañana. */
const PAST_WINDOW = 6 * 3600 * 1000;

const clean = (v?: string | null): string => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};
const norm = (v: string): string => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** «HH:MM» del día del panel, en milisegundos; las horas muy pasadas, al día siguiente. */
export function instantOf(hhmm: string | null | undefined, now: number): number | undefined {
  const at = atTimeOfDay(now, clean(hhmm).slice(0, 5), TIME_ZONE);
  if (at === undefined) return undefined;
  return at < now - PAST_WINDOW ? at + DAY : at;
}

const STATUS: Record<string, ServiceStatus | undefined> = { Cancelled: "cancelled", Delayed: "delayed" };

/** Las paradas que quedan tras esta estación, sin la propia estación ni el destino. */
export function callsAfter(train: Train, station: string): Call[] {
  const names = journeyStops(train.stops).map((s) => s.station.trim()).filter(Boolean);
  const here = names.findIndex((n) => norm(n) === norm(station));
  const after = here >= 0 ? names.slice(here + 1) : names;
  const dest = norm(clean(train.destination));
  return after.filter((n) => norm(n) !== dest).map((name) => ({ place: { name } }));
}

export function trainToService(train: Train, station: string, now: number): Service {
  const scheduled = instantOf(train.scheduled_time, now);
  const expected = instantOf(train.expected_time, now) ?? scheduled;
  const platform = clean(train.platform);
  const startsHere = norm(clean(train.origin)) === norm(station);
  const endsHere = norm(clean(train.destination)) === norm(station);
  const event = { scheduled, estimated: expected };
  const product = productLabel(clean(train.type_code), clean(train.type_name));
  return {
    id: String(train.id),
    mode: "rail",
    number: clean(train.number) || undefined,
    product: product ? { name: product, shortName: product } : undefined,
    origin: clean(train.origin) ? { name: clean(train.origin) } : undefined,
    destination: clean(train.destination) ? { name: clean(train.destination) } : undefined,
    callsAfter: callsAfter(train, station),
    status: STATUS[train.status],
    here: {
      activity: startsHere ? "origin" : endsHere ? "terminus" : "calls",
      ...(endsHere ? { arrival: event } : { departure: event }),
      // En railboard la vía que figura en el tren es la confirmada.
      platform: platform ? { name: platform, confirmed: true } : undefined,
    },
  };
}

export function boardSnapshot(rows: Train[], opts: { station: string; now: number; notices?: string[] }): BoardSnapshot {
  const services = rows
    .filter((r) => r.status !== "Departed" && r.status !== "Arrived")
    .map((r) => trainToService(r, opts.station, opts.now));
  const notices: Notice[] = (opts.notices ?? []).filter(Boolean).map((text) => ({ text }));
  return { kind: "board", generatedAt: opts.now, station: { name: opts.station, timeZone: TIME_ZONE }, services, notices };
}

/** «1», «1,2», «1 y 2» → ["1", "2"]. */
export const platformsOf = (value: unknown): string[] =>
  String(value ?? "")
    .split(/[,;/]|\s+y\s+|\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
