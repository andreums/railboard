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
import { displayNow } from "../lib/simClock";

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

/** Un LED no luce oscuro: los colores de línea muy oscuros se aclaran hacia el blanco hasta que se leen. */
export function ledColor(hex: string): string {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = () => (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
  for (let k = 0; k < 10 && lum() < 0.3; k++) [r, g, b] = [r!, g!, b!].map((v) => Math.round(v + (255 - v) * 0.15));
  return `#${[r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("")}`;
}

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

  const now = displayNow();
  const minute = Math.floor(now.getTime() / 15000);
  const via = platform || config?.screenPlatform || null;
  const train = useMemo(() => aesysTrain(rows, via, displayNow()), [rows, via, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const stops = useMemo(() => (train ? aesysStops(train, boardStationName || "") : []), [train, boardStationName]);
  const notice = plain(activeNotices(config, displayLanguages).map((n) => n.text).join(" - "));
  // El bloque, los rótulos y la marca, del color de la línea (el cian de la R1, el azul por defecto).
  const lineColor = /^#[0-9a-f]{6}$/i.test(String(train?.type_color ?? "")) ? ledColor(String(train!.type_color)) : LIT_BLUE;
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
          <path d={gridPath(grid, PAD, PAD, PITCH, DOT, BLUE)} fill={lineColor} />
          <path d={gridPath(grid, PAD, PAD, PITCH, DOT, WHITE)} fill={LIT} />
        </g>
      </svg>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
