/**
 * Panel de paletas de Cercanías de Solari (Madrid Chamartín, años 70-90),
 * portado de la réplica de destinoteca:
 * https://oierlauzi.github.io/destinoteca/catalogo/solari-renfe-cercanias/
 *
 * Ocho filas: tren, procedencia, llegada, destino, salida, vía y dos luces que
 * parpadean alternas cuando el tren está en el andén o a punto de salir. Las
 * filas cambian una tras otra de arriba abajo, cayendo paleta a paleta.
 */
import { useEffect, useMemo, useRef } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { DEFAULT_OPTIONS } from "../lib/solari/def";
import { NO_PILLS } from "../lib/solari/drum";
import { mount, type MountedSolari } from "../lib/solari/render";
import { boardFrame, commuterWordOf, rowCount } from "../lib/solari/railboard";
import { FrameTicker } from "../lib/solari/ticker";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";

export function SolariCercaniasBoard({ data, word: wordParam, rows: rowsParam }: { data: BoardData; word?: string | null; rows?: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<MountedSolari | null>(null);
  const reduced = usePrefersReducedMotion();
  const { rows, mode, boardStationName, loading, config } = data;

  // Rótulo de los trenes de Cercanías: «TRANVIA» (por defecto) o «CERC».
  // ?tren=cerc lo cambia sin tocar la configuración.
  const word = commuterWordOf(wordParam || config?.solariTrainWord);

  // Una fila, dos u ocho (por defecto). ?filas=1|2|8 lo cambia sin tocar la configuración.
  const count = rowCount(rowsParam || config?.solariRows);

  const frame = useMemo(
    () => boardFrame(rows, { mode, station: boardStationName, word, rows: count }),
    // `rows` cambia con cada sondeo; las luces dependen de la hora, que avanza con él.
    [rows, mode, boardStationName, word, count],
  );

  useEffect(() => {
    if (!host.current) return;
    const mounted = mount("cercanias", host.current, { ...DEFAULT_OPTIONS, framed: true, animate: !reduced, rows: count }, { ticker: new FrameTicker() }, NO_PILLS);
    board.current = mounted;
    return () => {
      mounted.destroy();
      board.current = null;
    };
  }, [reduced, count]);

  useEffect(() => {
    board.current?.setFrame(frame);
  }, [frame, reduced]);

  // El contenedor está siempre montado: el panel se crea una vez y solo recibe filas.
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin" }}>
      <div ref={host} style={{ width: "100%", height: "100%" }} />
      {loading && !config && <BoardLoader />}
    </div>
  );
}
