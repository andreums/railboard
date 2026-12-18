/**
 * Teleindicador de andén de Metrovalencia (FGV), con sus dos tipos:
 * - «cristal líquido»: 20 celdas por fila con caracteres amarillos, reloj LED
 *   rojo, fila LED roja de avisos u observaciones y el rótulo de FGV;
 * - «LED»: matriz naranja continua y reloj;
 * - «rojo»: LED rojos, cuatro trenes y avisos, sin reloj.
 * El separador del reloj parpadea y la fila de un tren que se acerca, también.
 * Hores · Destinació · Via, en amarillo. Diseño propio a partir de fotos.
 */
import { useEffect, useMemo, useState } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { fileUrl } from "../lib/api";
import { plain } from "../lib/adifled/railboard";
import { bottomText, CELLS, clockText, dotsPath, glyph, metroRows, redRowText, rowText, scrollWindow, textStrip, type MetroType } from "../lib/metrovalencia/board";
import { displayNow } from "../lib/simClock";

export const metroTypeOf = (value: unknown): MetroType => {
  const v = String(value ?? "").trim().toLowerCase();
  if (v === "led") return "led";
  if (v === "rojo" || v === "red") return "rojo";
  if (v === "rojo_reloj" || v === "rojo-reloj" || v === "reloj") return "rojo_reloj";
  return "lcd";
};

const W = 200;
const YELLOW = "#f4cf2e";
const FACE: Record<MetroType, string> = { lcd: "#1d1e20", led: "#0b0b0c", rojo: "#2c2c2a", rojo_reloj: "#2c2c2a" };
const CLOCK_RED = "#ff2d4a";
const LCD_LIT = "#f7c446";
const LCD_CELL = "#3b2f2b";
const LED_LIT = "#ff8c22";
const LED_UNLIT = "#2b170b";
const NOTICE_LIT: Record<MetroType, string> = { lcd: "#ff3a2e", led: "#ff8c22", rojo: "#ff3a1e", rojo_reloj: "#ff3b5c" };
const NOTICE_UNLIT: Record<MetroType, string> = { lcd: "#4a1214", led: "#2b170b", rojo: "#2a0d08", rojo_reloj: "#2a0d12" };
const SPEED = 24; // columnas por segundo

/** Geometría (unidades del dibujo). */
const CLOCK = { pitch: 1.55, dot: 1.3, y: 7 };
const CELL = { pitch: 8.6, w: 7.6, h: 11, x0: (W - 20 * 8.6) / 2 + 0.5 };
const ROW_Y = [47, 64];
const LED = { pitch: 1.3, dot: 1.1 };
const NOTICE = { x: 12, y: 84, pitch: 1.2, dot: 1.0, cols: Math.floor((W - 24) / 1.2) };
const H = 110;

/**
 * El logotipo de FGV: cuadrado amarillo anaranjado con una «V» blanca cuyo
 * brazo derecho son dos trazos paralelos. `size` de lado, desde (x, y).
 */
export function FgvMark({ x, y, size }: { x: number; y: number; size: number }) {
  const k = size / 10;
  const pt = (px: number, py: number) => `${(x + px * k).toFixed(2)},${(y + py * k).toFixed(2)}`;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} fill="#fdb515" />
      {/* Brazo izquierdo de la «V» */}
      <polygon points={[pt(1.1, 5.4), pt(2.5, 4.1), pt(4.4, 6.9), pt(3.6, 8.9)].join(" ")} fill="#ffffff" />
      {/* Los dos trazos paralelos del brazo derecho */}
      <polygon points={[pt(3.6, 8.9), pt(4.4, 6.9), pt(7.3, 1.2), pt(8.4, 1.2)].join(" ")} fill="#ffffff" />
      <polygon points={[pt(5.3, 8.9), pt(6.3, 8.9), pt(9.6, 1.2), pt(8.6, 1.2)].join(" ")} fill="#ffffff" />
    </g>
  );
}

/** Rótulo de FGV: su logotipo y el nombre, en blanco sobre la cara. */
function FgvLegend({ y, logo }: { y: number; logo?: string | null }) {
  const text = "Ferrocarrils de la Generalitat Valenciana";
  return (
    <g>
      {logo ? (
        <image href={logo} x={W / 2 - 62} y={y - 6} width={10} height={8} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <FgvMark x={W / 2 - 60} y={y - 6.2} size={7.6} />
      )}
      <text x={W / 2 - 49.5} y={y} fontSize={5.4} fontWeight={700} fill="#ffffff" fontFamily="Helvetica, Arial, sans-serif" letterSpacing={0.1}>
        {text}
      </text>
    </g>
  );
}

function Clock({ now, type }: { now: Date; type: MetroType }) {
  // El separador parpadea: encendido en los segundos pares.
  const text = clockText(now, now.getSeconds() % 2 === 0);
  const cols: number[] = [];
  for (const ch of text) cols.push(...(ch === " " ? [0, 0] : ch === ":" ? glyph(":").slice(1, 4) : glyph(ch)), 0);
  cols.pop();
  const width = cols.length * CLOCK.pitch;
  const winW = Math.max(54, width + 10);
  const x = (W - width) / 2;
  return (
    <g>
      <rect x={(W - winW) / 2} y={CLOCK.y - 4} width={winW} height={7 * CLOCK.pitch + 8} fill="#120607" stroke={type === "lcd" ? "#3a3a3a" : "#222"} strokeWidth={0.6} />
      <path d={dotsPath(cols, x, CLOCK.y, CLOCK.pitch, CLOCK.dot)} fill={CLOCK_RED} />
    </g>
  );
}

function Legends({ type }: { type: MetroType }) {
  const y = type === "lcd" ? 42 : 41;
  const style = { fontSize: 8.2, fontWeight: 700, fill: YELLOW, fontFamily: "Helvetica, Arial, sans-serif" } as const;
  const viaRight = CELL.x0 + 20 * CELL.pitch - (CELL.pitch - CELL.w);
  return (
    <g>
      <text x={CELL.x0} y={y} {...style}>Hores</text>
      <text x={CELL.x0 + 6.6 * CELL.pitch} y={y} {...style}>Destinació</text>
      <text x={viaRight} y={y} textAnchor="end" {...style}>Via</text>
    </g>
  );
}

/** Una fila de cristal líquido: 20 celdas, un carácter amarillo en cada una. */
function LcdRow({ text, y, dark = false }: { text: string; y: number; dark?: boolean }) {
  const dot = 1.15;
  const pitch = 1.3;
  let lit = "";
  const cells = [...text.padEnd(CELLS)].slice(0, CELLS);
  cells.forEach((ch, i) => {
    const cx = CELL.x0 + i * CELL.pitch + (CELL.w - (5 * pitch - (pitch - dot))) / 2;
    const cy = y + (CELL.h - (7 * pitch - (pitch - dot))) / 2;
    if (ch !== " ") lit += dotsPath(glyph(ch), cx, cy, pitch, dot);
  });
  return (
    <g>
      <rect x={CELL.x0 - 2} y={y - 1.6} width={20 * CELL.pitch + 2.6} height={CELL.h + 3.2} rx={0.8} fill="#141414" />
      {cells.map((_, i) => (
        <rect key={i} x={CELL.x0 + i * CELL.pitch} y={y} width={CELL.w} height={CELL.h} fill={LCD_CELL} stroke="#0c0c0c" strokeWidth={0.4} />
      ))}
      {!dark && <path d={lit} fill={LCD_LIT} />}
      <rect x={CELL.x0 - 2} y={y + CELL.h + 1.6} width={20 * CELL.pitch + 2.6} height={1.2} fill="#3a3a3a" />
    </g>
  );
}

/** Una fila LED: la misma línea de 20 caracteres en una matriz continua. */
function LedRow({ text, y, unlit, dark = false }: { text: string; y: number; unlit: string; dark?: boolean }) {
  const strip = textStrip(text.padEnd(CELLS));
  const width = strip.length * LED.pitch;
  const x = (W - width) / 2;
  const all = strip.map(() => 0x7f);
  return (
    <g>
      <path d={dotsPath(all, x, y, LED.pitch, LED.dot)} fill={unlit} />
      {!dark && <path d={dotsPath(strip, x, y, LED.pitch, LED.dot)} fill={LED_LIT} />}
    </g>
  );
}

function NoticeRow({ text, offset, type }: { text: string; offset: number; type: MetroType }) {
  const cols = scrollWindow(textStrip(text), NOTICE.cols, offset);
  const all = cols.map(() => 0x7f);
  return (
    <g>
      <rect x={NOTICE.x - 1.2} y={NOTICE.y - 1.2} width={NOTICE.cols * NOTICE.pitch + 2.2} height={7 * NOTICE.pitch + 2.2} fill={type === "lcd" ? "#2a0a0b" : "#120905"} />
      <path d={dotsPath(all, NOTICE.x, NOTICE.y, NOTICE.pitch, NOTICE.dot)} fill={NOTICE_UNLIT[type]} />
      <path d={dotsPath(cols, NOTICE.x, NOTICE.y, NOTICE.pitch, NOTICE.dot)} fill={NOTICE_LIT[type]} />
    </g>
  );
}

/** Panel de LED rojos: una matriz de 5 filas de texto; la última, los avisos que se desplazan. */
const RED = { cols: 120, pitch: 1.45, dot: 1.2, lit: "#ff3a1e", unlit: "#2a0d08", rowPitch: 12.2 };
const RED_W = RED.cols * RED.pitch + 16;
/** Segundos que el reloj se queda en la fila de abajo entre aviso y aviso. */
const CLOCK_HOLD_S = 8;
/** Columna donde empieza el reloj, bajo la hora y la línea, como en la foto. */
const CLOCK_COL = 26;

/**
 * La fila de abajo del panel con reloj: el reloj, y si hay texto, una pasada
 * del texto de derecha a izquierda y vuelta al reloj durante unos segundos.
 */
export function bottomRow(text: string, offset: number, clock: string, cols: number): number[] {
  const clockCols = Array<number>(cols).fill(0);
  textStrip(clock).forEach((c, i) => CLOCK_COL + i < cols && (clockCols[CLOCK_COL + i] = c));
  if (!text) return clockCols;
  const strip = textStrip(text);
  const run = strip.length + cols;
  const t = offset % (run + CLOCK_HOLD_S * SPEED);
  return t < run ? scrollWindow(strip, cols, t) : clockCols;
}

function RedBoard({ lines, dark, notice, offset, clock, lit = RED.lit, unlit = RED.unlit }: {
  lines: string[]; dark: boolean[]; notice: string; offset: number; clock?: string; lit?: string; unlit?: string;
}) {
  const header = clock !== undefined ? 11 : 0;
  const x = 8;
  const y0 = 7 + header;
  const H = 5 * RED.rowPitch + 14 + header;
  const all = Array<number>(RED.cols).fill(0x7f);
  const bottom = clock !== undefined ? bottomRow(notice, offset, clock, RED.cols) : scrollWindow(textStrip(notice), RED.cols, offset);
  const rows = [...lines.map((t) => textStrip(t).slice(0, RED.cols)), bottom];
  const legend = { fontSize: 6.4, fontWeight: 700, fill: "#f2f2f2", fontFamily: "Helvetica, Arial, sans-serif" } as const;
  return (
    <svg viewBox={`0 0 ${RED_W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" style={{ display: "block" }}>
      <title>{[...lines, clock, notice].filter(Boolean).join(" · ")}</title>
      <rect x={0} y={0} width={RED_W} height={H} rx={2} fill="#3a3a37" />
      <rect x={4} y={3.5} width={RED_W - 8} height={H - 7} rx={1} fill="#0d0605" />
      {header > 0 && (
        <g>
          <rect x={4} y={3.5} width={RED_W - 8} height={header + 1} fill="#1c1d1f" />
          <text x={x + 6 * RED.pitch} y={3.5 + header - 2.5} {...legend}>HORA</text>
          <text x={x + 36 * RED.pitch} y={3.5 + header - 2.5} {...legend}>LÍNIA</text>
          <text x={x + 75 * RED.pitch} y={3.5 + header - 2.5} textAnchor="middle" {...legend}>DESTINACIÓ</text>
        </g>
      )}
      {rows.map((cols, i) => (
        <g key={i}>
          <path d={dotsPath(all, x, y0 + i * RED.rowPitch, RED.pitch, RED.dot)} fill={unlit} />
          {!dark[i] && <path d={dotsPath(cols, x, y0 + i * RED.rowPitch, RED.pitch, RED.dot)} fill={lit} />}
        </g>
      ))}
    </svg>
  );
}

export function MetrovalenciaBoard({ data, type: typeParam }: { data: BoardData; type?: string | null }) {
  const { rows, loading, config, displayLanguages } = data;
  const type = metroTypeOf(typeParam || config?.metroType);
  const [now, setNow] = useState(() => displayNow());
  const [offset, setOffset] = useState(0);
  const notices = activeNotices(config, displayLanguages).map((n) => n.text);
  const red = type === "rojo" || type === "rojo_reloj";
  const shown = useMemo(() => metroRows(rows, now, red ? 4 : 2), [rows, now, red]);
  // Fila de debajo: avisos o, sin ellos, las observaciones de los trenes.
  const notice = bottomText(notices, shown);
  // Las filas de los trenes que se acercan parpadean (medio segundo encendidas, medio apagadas).
  const [blinkOff, setBlinkOff] = useState(false);
  const anyApproaching = shown.some((r) => r.approaching);
  useEffect(() => {
    if (!anyApproaching) {
      setBlinkOff(false);
      return;
    }
    const id = window.setInterval(() => setBlinkOff((b) => !b), 500);
    return () => window.clearInterval(id);
  }, [anyApproaching]);
  const dark = (i: number) => blinkOff && !!shown[i]?.approaching;

  useEffect(() => {
    const id = window.setInterval(() => setNow(displayNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // La fila de avisos se desplaza siempre, de derecha a izquierda.
  useEffect(() => {
    if (!notice) return;
    let raf = 0;
    let last = 0;
    const start = performance.now();
    const loop = (t: number) => {
      if (t - last > 33) {
        last = t;
        setOffset(Math.floor(((t - start) * SPEED) / 1000));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [notice]);

  const texts = [0, 1].map((i) => rowText(shown[i]));
  const logoRow = rows.find((r) => /fgv|metrovalencia|ferrocarrils/i.test(r.operator_name ?? "") && r.operator_logo);
  const logo = logoRow?.operator_logo ? fileUrl(logoRow.operator_logo) : null;
  const description = [clockText(now), ...texts.map((t) => t.trim()).filter(Boolean), notice].filter(Boolean).join(" · ");

  if (red) {
    return (
      <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin", display: "flex" }}>
        <RedBoard
          lines={[0, 1, 2, 3].map((i) => redRowText(shown[i]))}
          dark={[0, 1, 2, 3].map(dark)}
          notice={notice}
          offset={offset}
          {...(type === "rojo_reloj" ? { clock: clockText(now, now.getSeconds() % 2 === 0), lit: "#ff3b5c", unlit: "#2a0d12" } : {})}
        />
        {loading && !config && <BoardLoader />}
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin", display: "flex" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" style={{ display: "block" }}>
        <title>{description}</title>
        <rect x={0} y={0} width={W} height={H} rx={2} fill="#050505" />
        <rect x={2.5} y={2.5} width={W - 5} height={H - 5} rx={1.2} fill={FACE[type]} stroke="#2e2f31" strokeWidth={0.8} />
        <Clock now={now} type={type} />
        <Legends type={type} />
        {type === "lcd"
          ? ROW_Y.map((y, i) => <LcdRow key={i} text={texts[i]!} y={y} dark={dark(i)} />)
          : ROW_Y.map((y, i) => <LedRow key={i} text={texts[i]!} y={y + 2} unlit={LED_UNLIT} dark={dark(i)} />)}
        {(type === "lcd" || notice) && <NoticeRow text={notice} offset={offset} type={type} />}
        <FgvLegend y={H - 9} logo={logo} />
      </svg>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
