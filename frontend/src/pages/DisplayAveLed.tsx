/**
 * Tablero LED de salidas de MP Electronics de la alta velocidad Madrid-Barcelona
 * (Lleida Pirineus): siete filas de cinco paneles LED, una fila de avisos y un
 * reloj digital en la cabecera. Con la cara blanca de los primeros años
 * («Sortides / Salidas» en azul) o la de ADIF.
 *
 * Portado de la réplica de destinoteca (código MIT, ver lib/avemb):
 * https://oierlauzi.github.io/destinoteca/catalogo/mp-electronics-ave-madrid-barcelona-teleindicador/
 * Sin el logotipo de ADIF ni la placa del fabricante.
 */
import { useEffect, useMemo, useRef } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { DEFAULT_AVE_OPTIONS, type AveOptions } from "../lib/avemb/def";
import type { Face, Mode, Regional } from "../lib/avemb/labels";
import { aveFrame } from "../lib/avemb/railboard";
import { mount, type MountedAve } from "../lib/avemb/render";
import { FrameTicker } from "../lib/solari/ticker";

/** Cara del tablero: «blanca» (2005-2006, por defecto) o «adif» (desde 2009). */
export const aveFaceOf = (value: unknown): Face => (String(value ?? "").trim().toLowerCase() === "adif" ? "adif" : "white");

/** «Sortides / Salidas» o «Arribades / Llegadas» (catalán y castellano) o solo en castellano. */
export const aveRegionalOf = (param: string | null | undefined, catalan: boolean | undefined): Regional => {
  const p = String(param ?? "").trim().toLowerCase();
  if (p === "es" || p === "no") return "";
  if (p === "ca") return "ca";
  return catalan === false ? "" : "ca";
};

export function AveLedBoard({ data, face: faceParam, lang }: { data: BoardData; face?: string | null; lang?: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<MountedAve | null>(null);
  const { rows, mode, loading, config, displayLanguages } = data;
  const boardMode: Mode = mode === "arrivals" ? "arrivals" : "departures";
  const face = aveFaceOf(faceParam || config?.aveFace);
  // Lleida está en Cataluña: rótulos en catalán, salvo que el display diga «sin catalán».
  const regional = aveRegionalOf(lang, config?.aveCatalan);
  const notices = activeNotices(config, displayLanguages).map((n) => n.text);
  const noticeKey = notices.join("\u0000");

  const options = useMemo<AveOptions>(() => ({ ...DEFAULT_AVE_OPTIONS, mode: boardMode, face, regional }), [boardMode, face, regional]);
  const frame = useMemo(
    () => aveFrame(rows, options, { notices }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, options, noticeKey],
  );

  useEffect(() => {
    if (!host.current) return;
    const mounted = mount(host.current, options, { ticker: new FrameTicker() });
    board.current = mounted;
    return () => {
      mounted.destroy();
      board.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    board.current?.setOptions(options);
  }, [options]);

  useEffect(() => {
    board.current?.setFrame(frame);
  }, [frame]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin" }}>
      <div ref={host} style={{ width: "100%", height: "100%" }} />
      {loading && !config && <BoardLoader />}
    </div>
  );
}
