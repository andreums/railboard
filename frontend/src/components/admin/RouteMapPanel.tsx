/**
 * Mapa de rutas (Leaflet + OpenStreetMap). Dibuja cada ruta con su color a
 * partir de las coordenadas de sus paradas (GET /admin/routes/geo).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Search } from "lucide-react";
import { api, type RouteGeo } from "../../lib/api";
import { fold } from "../../lib/catalogFilters";

const SPAIN: L.LatLngBoundsExpression = [
  [35.8, -9.6],
  [43.9, 4.4],
];

export default function RouteMapPanel() {
  const [routes, setRoutes] = useState<RouteGeo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [network, setNetwork] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const mapEl = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    api.getRoutesGeo().then(setRoutes).catch((e) => setError(e?.message || "No se pudieron cargar las rutas"));
  }, []);

  // Mapa: se crea una vez
  useEffect(() => {
    if (!mapEl.current || map.current) return;
    const m = L.map(mapEl.current, { preferCanvas: true }).fitBounds(SPAIN);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  const networks = useMemo(() => [...new Set(routes.map((r) => r.network))].sort((a, b) => a.localeCompare(b, "es")), [routes]);
  const visible = useMemo(() => {
    const q = fold(query.trim());
    return routes.filter(
      (r) => r.points.length > 1 && (!network || r.network === network) && (!q || fold(`${r.code} ${r.name}`).includes(q)),
    );
  }, [routes, query, network]);

  // Redibuja las rutas visibles; la seleccionada encima y más gruesa
  useEffect(() => {
    const m = map.current;
    const group = layer.current;
    if (!m || !group) return;
    group.clearLayers();
    const ordered = [...visible].sort((a, b) => Number(a.code === selected) - Number(b.code === selected));
    for (const r of ordered) {
      const isSel = r.code === selected;
      const latlngs = r.points.map((p) => [p.lat, p.lon] as L.LatLngTuple);
      L.polyline(latlngs, { color: r.color, weight: isSel ? 6 : 3, opacity: selected && !isSel ? 0.35 : 0.9 })
        .bindTooltip(`${r.code} · ${r.name}`, { sticky: true })
        .on("click", () => setSelected(r.code))
        .addTo(group);
      if (isSel || visible.length <= 15) {
        for (const p of r.points) {
          L.circleMarker([p.lat, p.lon], { radius: isSel ? 5 : 3, color: r.color, weight: 2, fillColor: "#ffffff", fillOpacity: 1 })
            .bindTooltip(p.name)
            .addTo(group);
        }
      }
    }
    const target = visible.find((r) => r.code === selected) || null;
    const pts = (target ? [target] : visible).flatMap((r) => r.points.map((p) => [p.lat, p.lon] as L.LatLngTuple));
    if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 13 });
  }, [visible, selected]);

  const sel = routes.find((r) => r.code === selected) || null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Buscar ruta
          <span className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Código o nombre (p. ej. R2N, Madrid – Barcelona)"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-blue-900 focus:outline-none"
            />
          </span>
        </label>
        <label className="flex min-w-[14rem] flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Red
          <select
            value={network}
            onChange={(e) => { setNetwork(e.target.value); setSelected(null); }}
            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 focus:border-blue-900 focus:outline-none"
          >
            <option value="">Todas</option>
            {networks.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <span className="pb-2 text-xs text-slate-500" aria-live="polite">{visible.length} rutas en el mapa</span>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div ref={mapEl} className="h-[70dvh] min-h-[24rem] w-full overflow-hidden rounded-lg border border-slate-200" aria-label="Mapa de rutas" />
        <div className="flex max-h-[70dvh] flex-col gap-2 overflow-y-auto pr-1">
          {sel && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: sel.color }} aria-hidden="true" />
                {sel.code}
              </div>
              <div className="text-slate-600">{sel.name}</div>
              <div className="mt-1 text-xs text-slate-500">
                {sel.network} · {sel.operator} · {sel.located} de {sel.stations} paradas situadas
              </div>
              <button type="button" onClick={() => setSelected(null)} className="mt-2 text-xs font-medium text-blue-900 hover:underline">
                Ver todas
              </button>
            </div>
          )}
          <ul className="space-y-1">
            {visible.slice(0, 300).map((r) => (
              <li key={r.code}>
                <button
                  type="button"
                  onClick={() => setSelected(r.code)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-100 ${r.code === selected ? "bg-slate-100 font-semibold" : ""}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden="true" />
                  <span className="font-mono text-xs text-slate-500">{r.code}</span>
                  <span className="truncate text-slate-800">{r.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
