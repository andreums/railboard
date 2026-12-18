/**
 * Monitor TFT de salidas y llegadas de ADIF (Zaragoza-Delicias): diez trenes
 * en orden de hora, con la hora en una columna verde, el destino en letra de
 * máquina de escribir, el logotipo del tren, el número, la vía y, en rojo, la
 * hora prevista si el tren va con retraso («PREV.20:30»).
 *
 * El modelo moderno (estaciones de Cataluña) tiene reloj, rótulos en tres
 * lenguas, letra de palo, ocho trenes, «ESTIMADO 13:30» o «CANCELADO» en las
 * observaciones y una franja negra abajo con los avisos en amarillo.
 */
export type TftModel = "zaragoza" | "moderno";
export const tftModelOf = (value: unknown): TftModel => {
  const v = String(value ?? "").trim().toLowerCase();
  return v === "moderno" || v === "modern" || v === "catalunya" ? "moderno" : "zaragoza";
};
import type { Train } from "../api";
import { byServiceTime } from "../solari/railboard";
import { plain } from "../adifled/railboard";
import { productLabel } from "../productNames";
import { displayNow } from "../simClock";

export const ROWS = 10;
/** Caracteres que caben en la columna del destino. */
export const PLACE_CHARS = 19;

export interface TftRow {
  id: number;
  time: string;
  place: string;
  number: string;
  via: string;
  /** «PREV.20:30», «SUPRIMIDO» o las observaciones. */
  remark: string;
  /** El aviso va en rojo (retraso o supresión). */
  alert: boolean;
  logo: string | null;
  badge: { text: string; color: string };
}

const clean = (v: unknown) => {
  const s = String(v ?? "").trim();
  return s === "-" || s === "—" || s === "–" ? "" : s;
};

/**
 * El nombre como lo escribe el monitor: mayúsculas sin acentos, «Puerta de»
 * como «P.», y de los nombres compuestos largos solo las dos primeras partes
 * separadas por un espacio: «Madrid-Puerta de Atocha-Almudena Grandes» →
 * «MADRID P.ATOCHA», «Barcelona-Sants» → «BARCELONA SANTS».
 */
export function placeText(name: string): string {
  let s = plain(clean(name)).replace(/\s+/g, " ").replace(/\bPUERTA DE /g, "P.");
  const parts = s.split(/\s*-\s*/).filter(Boolean);
  if (parts.length > 1) s = parts.slice(0, 2).join(" ");
  return s.length > PLACE_CHARS ? s.slice(0, PLACE_CHARS).trimEnd() : s;
}

export function remarkOf(train: Train, model: TftModel = "zaragoza"): { remark: string; alert: boolean } {
  if (train.status === "Cancelled") return { remark: model === "moderno" ? "CANCELADO" : "SUPRIMIDO", alert: true };
  if (train.status === "ImminentDeparture") return { remark: "SALIDA INMEDIATA", alert: true };
  if (train.status === "Arriving") return { remark: "ENTRANDO", alert: false };
  const scheduled = clean(train.scheduled_time).slice(0, 5);
  const expected = clean(train.expected_time).slice(0, 5);
  if (expected && scheduled && expected !== scheduled)
    return { remark: model === "moderno" ? `ESTIMADO ${expected}` : `PREV.${expected}`, alert: true };
  return { remark: plain(clean(train.observations)).replace(/\s+/g, " "), alert: false };
}

export function tftRows(rows: Train[], mode: "departures" | "arrivals", now: Date = displayNow(), count = ROWS, model: TftModel = "zaragoza"): TftRow[] {
  return byServiceTime(rows, now)
    .filter((r) => r.status !== "Departed" && r.status !== "Arrived")
    .slice(0, count)
    .map((t) => ({
      id: t.id,
      time: clean(t.scheduled_time).slice(0, 5),
      place: placeText(mode === "arrivals" ? t.origin : t.destination),
      number: clean(t.number),
      via: clean(t.platform),
      ...remarkOf(t, model),
      logo: clean(t.type_logo) || null,
      badge: { text: plain(productLabel(clean(t.type_code), clean(t.type_name), 7)).slice(0, 7), color: clean(t.type_color) || "#5a2d82" },
    }));
}
