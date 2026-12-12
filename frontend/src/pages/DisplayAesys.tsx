/**
 * Teleindicador de andén AESYS de Cercanías / Media Distancia: LED de color,
 * bloque azul con la línea y los minutos, destino y paradas subiendo una a
 * una (ver lib/aesys/board). Sin la placa del fabricante ni el logotipo de Renfe.
 */
import { useEffect, useMemo, useState } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { plain } from "../lib/adifled/railboard";
import { aesysGrid, aesysStops, aesysTrain, BLUE, COLS, gridPath, ROWS, WHITE } from "../lib/aesys/board";

const PITCH = 1;
const DOT = 0.72;
const PAD = 6;
const W = COLS * PITCH + PAD * 2;
const H = ROWS * PITCH + PAD * 2;
const LIT = "#f2f0ff";
const LIT_BLUE = "#4a63ff";
const UNLIT = "#3a3a40";
/** Columnas por segundo de los avisos sin tren. */
const SPEED = 30;

export function AesysBoard({ data, platform }: { data: BoardData; platform?: string | null }) {
  const { rows, loading, config, displayLanguages, boardStationName } = data;
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const start = performance.now();
    const step = (ms: number) => {
      // Unos 20 fotogramas por segundo bastan para la subida de las paradas.
      const s = Math.floor(((ms - start) / 1000) * 20) / 20;
      if (s !== last) {
        last = s;
        setT(s);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const now = new Date();
  const minute = Math.floor(now.getTime() / 15000);
  const via = platform || config?.screenPlatform || null;
  const train = useMemo(() => aesysTrain(rows, via, new Date()), [rows, via, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const stops = useMemo(() => (train ? aesysStops(train, boardStationName || "") : []), [train, boardStationName]);
  const notice = plain(activeNotices(config, displayLanguages).map((n) => n.text).join(" - "));
  const grid = aesysGrid(train, stops, now, t, notice, t * SPEED);
  const unlit = useMemo(() => gridPath(new Uint8Array(ROWS * COLS), PAD, PAD, PITCH, DOT, 0), []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin", display: "flex" }}>
      <svg viewBox={`0 0 ${W + 8} ${H + 16}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" style={{ display: "block" }}>
        <title>{train ? `${train.type_code ?? ""} · ${stops.join(", ")}` : notice}</title>
        <rect x={0} y={0} width={W + 8} height={H + 16} rx={1.5} fill="#d3202b" />
        <rect x={3} y={3} width={W + 2} height={H + 10} rx={0.6} fill="#0b0b0c" />
        <rect x={4} y={6} width={W} height={H} fill="#141416" />
        <g transform="translate(4,6)">
          <path d={unlit} fill={UNLIT} />
          <path d={gridPath(grid, PAD, PAD, PITCH, DOT, BLUE)} fill={LIT_BLUE} />
          <path d={gridPath(grid, PAD, PAD, PITCH, DOT, WHITE)} fill={LIT} />
        </g>
      </svg>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
