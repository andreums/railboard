/**
 * Selector de ruta para "Generar 1 tren": primero las rutas que pasan por la
 * estación del display; después el resto, agrupadas por red. "" = al azar.
 */
import { useEffect, useMemo, useState } from "react";
import { api, type Route } from "../../lib/api";
import { fold } from "../../lib/catalogFilters";

let cache: Route[] | null = null;

export default function RoutePicker({
  stationName,
  value,
  onChange,
  routes: provided,
  className = "",
}: {
  stationName?: string | null;
  value: string;
  onChange: (code: string) => void;
  routes?: Route[];
  className?: string;
}) {
  const [routes, setRoutes] = useState<Route[]>(provided || cache || []);
  useEffect(() => {
    if (provided?.length) return setRoutes(provided);
    if (cache) return;
    api.listRoutes().then((r) => {
      cache = r;
      setRoutes(r);
    }).catch(() => {});
  }, [provided]);

  const { here, byNetwork } = useMemo(() => {
    const key = fold(stationName || "");
    const passes = (r: Route) => key !== "" && r.stations.some((s) => fold(s) === key);
    const sort = (a: Route, b: Route) => a.code.localeCompare(b.code, "es", { numeric: true });
    const here = routes.filter(passes).sort(sort);
    const groups = new Map<string, Route[]>();
    for (const r of routes) {
      if (passes(r)) continue;
      groups.set(r.network, [...(groups.get(r.network) || []), r]);
    }
    return {
      here,
      byNetwork: [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "es")).map(([n, list]) => [n, list.sort(sort)] as const),
    };
  }, [routes, stationName]);

  const label = (r: Route) => `${r.code} · ${r.name}`;
  return (
    <select
      aria-label="Ruta del tren a generar"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-none ${className}`}
    >
      <option value="">Ruta al azar</option>
      {here.length > 0 && (
        <optgroup label={`Pasan por esta estación (${here.length})`}>
          {here.map((r) => <option key={r.code} value={r.code}>{label(r)}</option>)}
        </optgroup>
      )}
      {byNetwork.map(([network, list]) => (
        <optgroup key={network} label={network}>
          {list.map((r) => <option key={r.code} value={r.code}>{label(r)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
