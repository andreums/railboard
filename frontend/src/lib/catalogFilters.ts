/**
 * Filtros para revisar los catálogos del admin (tipos de tren y operadores).
 * Lógica pura, sin React, para poder probarla.
 */
import type { Operator, Route, TrainType } from "./api";

/** De dónde sale un logo. */
export type LogoOrigin = "none" | "generated" | "imported" | "uploaded" | "external";

export const LOGO_ORIGIN_LABEL: Record<LogoOrigin, string> = {
  none: "Sin logo",
  generated: "Generado",
  imported: "Importado",
  uploaded: "Subido",
  external: "Externo",
};

/** Clasifica una URL de logo según cómo la creó RailBoard. */
export function logoOrigin(url: string | null | undefined): LogoOrigin {
  const u = String(url || "").trim();
  if (!u) return "none";
  if (/^https?:\/\//i.test(u) || u.startsWith("data:")) return "external";
  if (/^\/uploads\/(product-|tgn-product-|line-|tgn-line-|operator-)/.test(u)) return "generated";
  if (/^\/uploads\/import-/.test(u)) return "imported";
  return "uploaded";
}

/** Normaliza para buscar sin tildes ni mayúsculas. */
export const fold = (s: string) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Red del dataset a la que pertenece un tipo (por código de ruta o typeCode). */
export function networkOfType(type: Pick<TrainType, "code">, routes: Route[]): string {
  const code = type.code.toUpperCase();
  const route =
    routes.find((r) => r.code.toUpperCase() === code) ||
    routes.find((r) => String(r.typeCode || "").toUpperCase() === code);
  return route?.network || "";
}

export type TypeFilter = {
  query: string;
  network: string; // "" = todas, "__none__" = sin red
  logo: LogoOrigin | "";
  icon: LogoOrigin | "";
};

export const EMPTY_TYPE_FILTER: TypeFilter = { query: "", network: "", logo: "", icon: "" };

export function filterTrainTypes(types: TrainType[], routes: Route[], f: TypeFilter): TrainType[] {
  const q = fold(f.query.trim());
  return types.filter((t) => {
    if (q && !fold(`${t.code} ${t.name}`).includes(q)) return false;
    if (f.network) {
      const net = networkOfType(t, routes);
      if (f.network === "__none__" ? net !== "" : net !== f.network) return false;
    }
    if (f.logo && logoOrigin(t.logo_url) !== f.logo) return false;
    if (f.icon && logoOrigin(t.destination_icon_url) !== f.icon) return false;
    return true;
  });
}

/** Redes presentes entre los tipos, ordenadas, para el desplegable. */
export function typeNetworks(types: TrainType[], routes: Route[]): string[] {
  const set = new Set<string>();
  for (const t of types) {
    const n = networkOfType(t, routes);
    if (n) set.add(n);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "es"));
}

export type OperatorFilter = { query: string; logo: LogoOrigin | "" };

export const EMPTY_OPERATOR_FILTER: OperatorFilter = { query: "", logo: "" };

export function filterOperators(ops: Operator[], f: OperatorFilter): Operator[] {
  const q = fold(f.query.trim());
  return ops.filter((o) => {
    if (q && !fold(o.name).includes(q)) return false;
    if (f.logo && logoOrigin(o.logo_url) !== f.logo) return false;
    return true;
  });
}
