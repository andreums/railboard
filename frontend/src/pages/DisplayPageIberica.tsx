/**
 * Indicadores electromagnéticos de PAGE Ibérica de Cercanías Madrid: línea de
 * puntos magnéticos (flip-dot), minutos y fila LED de paradas o avisos.
 *
 * Réplicas de destinoteca (código MIT, ver lib/destinoteca):
 * https://oierlauzi.github.io/destinoteca/familias/page-iberica-electromagneticos-cercanias-madrid/
 * Pasan los trenes de railboard por el selector y los presentadores originales
 * de cada réplica. Sin el logotipo de Cercanías.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { defaults } from "../lib/destinoteca/params";
import { select } from "../lib/destinoteca/model/selection";
import type { MountedReplica, ReplicaDef, ReplicaImpl } from "../lib/destinoteca/replicas/types";
import { andenElectromagnetico } from "../lib/destinoteca/replicas/page-iberica-anden-electromagnetico/def";
import { andenDosVias } from "../lib/destinoteca/replicas/page-iberica-anden-dos-vias/def";
import { vestibulo2, vestibulo4 } from "../lib/destinoteca/replicas/page-iberica-vestibulo/def";
import { FrameTicker } from "../lib/destinoteca/player/ticker";
import { boardSnapshot, platformsOf } from "../lib/destinoteca/railboard";
import { displayNowMs } from "../lib/simClock";

export type PageModel = "page_anden" | "page_anden_dos_vias" | "page_vestibulo_2" | "page_vestibulo_4";

export const PAGE_MODELS: Record<PageModel, ReplicaDef> = {
  page_anden: andenElectromagnetico,
  page_anden_dos_vias: andenDosVias,
  page_vestibulo_2: vestibulo2,
  page_vestibulo_4: vestibulo4,
};

export const isPageModel = (style: unknown): style is PageModel => typeof style === "string" && style in PAGE_MODELS;

/** Se vuelve a presentar cada segundo: los minutos bajan solos y el andén va pasando de tren. */
const REFRESH_MS = 1000;

export function PageIbericaBoard({ data, model, platform }: { data: BoardData; model: PageModel; platform?: string | null }) {
  return <ReplicaBoard data={data} def={PAGE_MODELS[model]} platform={platform} />;
}

/**
 * Una réplica de destinoteca con los trenes de railboard: se presenta cada
 * segundo con la hora del display (reloj ficticio incluido). `overrides`
 * cambia opciones de la réplica (lado, lengua, esfera...).
 */
export function ReplicaBoard({ data, def, platform, overrides }: { data: BoardData; def: ReplicaDef; platform?: string | null; overrides?: Record<string, unknown> }) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<MountedReplica | null>(null);
  const [impl, setImpl] = useState<ReplicaImpl | null>(null);
  const [now, setNow] = useState(() => displayNowMs());
  const { rows, loading, config, displayLanguages, boardStationName } = data;
  const overridesKey = JSON.stringify(overrides ?? {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => ({ ...defaults(def.options), ...(overrides ?? {}) }), [def, overridesKey]);
  const policy = useMemo(() => def.selection(options), [def, options]);
  const platforms = platformsOf(platform ?? config?.screenPlatform);
  const platformKey = platforms.join(",");
  const notices = activeNotices(config, displayLanguages).map((n) => n.text);
  const noticeKey = notices.join("\u0000");

  useEffect(() => {
    let live = true;
    void def.load().then((loaded) => live && setImpl(() => loaded));
    return () => {
      live = false;
    };
  }, [def]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(displayNowMs()), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!impl || !host.current) return;
    const mounted = impl.mount(host.current, options, { ticker: new FrameTicker() });
    board.current = mounted;
    const svg = host.current.querySelector("svg");
    if (svg) {
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    }
    return () => {
      mounted.destroy();
      board.current = null;
    };
  }, [impl, options]);

  const frame = useMemo(() => {
    if (!impl) return null;
    const snapshot = boardSnapshot(rows, { station: boardStationName || "", now, notices });
    const dwell = policy.window.dwellMs || 0;
    const step = dwell > 0 ? Math.floor(now / dwell) : 0;
    const view = select(snapshot, policy, { platforms, cycle: true }, now, step);
    const shown = view.services.length ? impl.present(view, options) : impl.blank(view, options);
    // Algunas réplicas devuelven páginas; se muestra la primera.
    return "pages" in shown && Array.isArray(shown.pages) ? shown.pages[0]?.frame ?? impl.blank(view, options) : shown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [impl, rows, now, policy, options, platformKey, noticeKey, boardStationName]);

  const frameKey = JSON.stringify(frame);
  useEffect(() => {
    if (frame) board.current?.setFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, impl]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#111", padding: "3vmin", display: "flex" }}>
      <div ref={host} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center" }} />
      {loading && !config && <BoardLoader />}
    </div>
  );
}
