/**
 * Indicadores de andén LED de ADIF (ver lib/adifanden): el de Lleida-Pirineus,
 * con reloj de agujas, y el de Cercanías Madrid, con los minutos que faltan.
 * Sin logotipos ni la marca del reloj.
 */
import { useEffect, useMemo, useState } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { plain } from "../lib/adifled/railboard";
import { legendsFor } from "../lib/adifanden/legends";
import { aesysTrain } from "../lib/aesys/board";
import { dotsPath, scrollWindow } from "../lib/metrovalencia/board";
import { andenModelOf, cercaniasTime, destinationText, stopsText, strip, timeText, trainText, type AndenModel } from "../lib/adifanden/board";
import { regionalOf } from "./DisplayAdifLed";
import { displayNow } from "../lib/simClock";
import { ReplicaBoard } from "./DisplayPageIberica";
import { andenMpReloj } from "../lib/destinoteca/replicas/mp-electronics-adif-anden/def";

const HOUSING = "#2b2f35";
const GREEN = "#00843d";
const AMBER = "#ffbf1f";
const RED = "#ff2b25";
const ORANGE = "#ff7417";
const UNLIT = "#3a3631";
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const PITCH = 1.5;
const DOT = 1.2;
/** Columnas por segundo de la fila de paradas. */
const SPEED = 24;

/** Un panel LED de una línea: el texto a la izquierda, o desplazándose si no cabe (o si `scroll`). */
function Led({ x, y, w, text, color, offset, scroll = false }: { x: number; y: number; w: number; text: string; color: string; offset: number; scroll?: boolean }) {
  const cols = Math.floor((w - 2) / PITCH);
  const s = strip(text);
  // La columna de separación del último carácter no cuenta para saber si cabe.
  const shown = scroll || s.length - 1 > cols ? scrollWindow(s, cols, offset) : s.slice(0, cols);
  const all = useMemo(() => dotsPath(Array<number>(cols).fill(0x7f), x + 1.2, y + 1.6, PITCH, DOT), [cols, x, y]);
  return (
    <g>
      <rect x={x} y={y} width={w} height={7 * PITCH + 2.4} fill="#151413" />
      <path d={all} fill={UNLIT} />
      <path d={dotsPath(shown, x + 1.2, y + 1.6, PITCH, DOT)} fill={color} />
    </g>
  );
}

/** «Hora | TIME»: las palabras separadas por barras, la inglesa más pequeña y en versalitas. */
function Legend({ x, y, words, upper = false }: { x: number; y: number; words: string[]; upper?: boolean }) {
  const parts: JSX.Element[] = [];
  words.forEach((word, i) => {
    const en = i === words.length - 1;
    if (i > 0) parts.push(<tspan key={`b${i}`} dx={1.5} fontSize={6.4} fontWeight={300} fill="#e8e8e8">|</tspan>);
    parts.push(
      <tspan key={i} dx={i > 0 ? 1.5 : 0} fontSize={en ? 3.9 : 6} fontWeight={en ? 500 : 600} letterSpacing={en ? 0.15 : 0}>
        {en || upper ? word.toUpperCase() : word}
      </tspan>,
    );
  });
  return (
    <text x={x} y={y} fill="#f4f4f4" fontFamily={FONT}>
      {parts}
    </text>
  );
}

/** Reloj de agujas sin marca: esfera blanca, aro metálico, horas en números y marcas azules. */
function AnalogClock({ cx, cy, r, now }: { cx: number; cy: number; r: number; now: Date }) {
  const h = now.getHours() % 12, m = now.getMinutes(), s = now.getSeconds();
  const hand = (deg: number, len: number, width: number, color: string) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return <line x1={cx - Math.cos(a) * len * 0.15} y1={cy - Math.sin(a) * len * 0.15} x2={cx + Math.cos(a) * len} y2={cy + Math.sin(a) * len} stroke={color} strokeWidth={width} strokeLinecap="round" />;
  };
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 3} fill="#8d9096" />
      <circle cx={cx} cy={cy} r={r + 1.4} fill="#4b4e54" />
      <circle cx={cx} cy={cy} r={r} fill="#fbfbf8" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i * 6 * Math.PI) / 180;
        const big = i % 5 === 0;
        const r1 = r * (big ? 0.8 : 0.88);
        return big ? null : (
          <line key={i} x1={cx + Math.sin(a) * r1} y1={cy - Math.cos(a) * r1} x2={cx + Math.sin(a) * r * 0.94} y2={cy - Math.cos(a) * r * 0.94} stroke="#222" strokeWidth={0.5} />
        );
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i === 0 ? 12 : i;
        const a = (i * 30 * Math.PI) / 180;
        return (
          <text key={n} x={cx + Math.sin(a) * r * 0.72} y={cy - Math.cos(a) * r * 0.72 + r * 0.09} fontSize={r * 0.26} fontWeight={700} textAnchor="middle" fill="#1d1d1d" fontFamily={FONT}>
            {n}
          </text>
        );
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        return <rect key={i} x={cx + Math.sin(a) * (r + 1.4) - 1} y={cy - Math.cos(a) * (r + 1.4) - 1} width={2} height={2} fill="#2f55c8" transform={`rotate(${i * 30} ${cx + Math.sin(a) * (r + 1.4)} ${cy - Math.cos(a) * (r + 1.4)})`} />;
      })}
      {hand(h * 30 + m / 2, r * 0.5, 2.4, "#1d3f9e")}
      {hand(m * 6 + s / 10, r * 0.78, 1.6, "#1d3f9e")}
      {hand(s * 6, r * 0.82, 0.5, "#d22")}
      <circle cx={cx} cy={cy} r={1.4} fill="#1d3f9e" />
    </g>
  );
}

export function AdifAndenBoard({ data, model: modelParam, platform, lang }: { data: BoardData; model?: string | null; platform?: string | null; lang?: string | null }) {
  const model: AndenModel = andenModelOf(modelParam || data.config?.adifAndenModel);
  // El de reloj de agujas (Lleida, Barcelona Sants, Alcázar): la réplica de destinoteca.
  if (model === "lleida") return <MpRelojBoard data={data} platform={platform} lang={lang} />;
  return <CercaniasBoard data={data} model={model} platform={platform} lang={lang} />;
}

/**
 * Teleindicador de andén de MP Electronics para ADIF con reloj de agujas
 * (destinoteca, «mp-electronics-adif-anden-reloj»): vía y franja verde a un
 * lado, reloj al otro; el reloj marca la hora del display.
 */
function MpRelojBoard({ data, platform, lang }: { data: BoardData; platform?: string | null; lang?: string | null }) {
  const { config } = data;
  const overrides = {
    side: config?.adifAndenSide === "right" ? "right" : "left",
    regional: regionalOf(lang ?? config?.adifRegional ?? ""),
    dial: "festina",
  };
  return <ReplicaBoard data={data} def={andenMpReloj} platform={platform} overrides={overrides} />;
}

function CercaniasBoard({ data, model, platform, lang }: { data: BoardData; model: AndenModel; platform?: string | null; lang?: string | null }) {
  const { rows, loading, config, displayLanguages, boardStationName } = data;
  const regional = regionalOf(lang ?? config?.adifRegional ?? "");
  const [now, setNow] = useState(() => displayNow());
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setNow(displayNow()), 1000);
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      setOffset(Math.floor(((t - start) * SPEED) / 1000));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      window.clearInterval(id);
      cancelAnimationFrame(raf);
    };
  }, []);

  const via = platform || config?.screenPlatform || null;
  const minute = Math.floor(now.getTime() / 15000);
  const train = useMemo(() => aesysTrain(rows, via, displayNow()), [rows, via, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const notice = plain(activeNotices(config, displayLanguages).map((n) => n.text).join(" - "));
  const platformNumber = String(via || train?.platform || "").trim();
  const time = train ? (model === "cercanias" ? cercaniasTime(train, now) : timeText(train)) : "";
  const trainLine = train ? trainText(train) : "";
  const dest = train ? destinationText(train) : "";
  // Fila de abajo: las paradas; con avisos, los avisos detrás.
  const stops = [train ? stopsText(train, boardStationName || "", model) : "", notice].filter(Boolean).join(" - ");
  const L = legendsFor(regional);
  const ledColor = model === "lleida" ? AMBER : ORANGE;
  const stopsColor = model === "lleida" ? RED : ORANGE;

  const W = 320;
  const H = 112;
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin", display: "flex" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" style={{ display: "block" }}>
        <title>{[platformNumber && `Vía ${platformNumber}`, time, trainLine, dest, stops].filter(Boolean).join(" · ")}</title>
        <rect x={0} y={0} width={W} height={H} rx={2} fill="#17191c" />
        <rect x={2} y={2} width={W - 4} height={H - 4} rx={1.5} fill={HOUSING} />
        {model === "lleida" ? (
          <g>
            <AnalogClock cx={36} cy={52} r={27} now={now} />
            <Legend x={78} y={18} words={L.time} />
            <Led x={78} y={21} w={50} text={time} color={ledColor} offset={offset} />
            <Legend x={136} y={18} words={L.train} />
            <Led x={136} y={21} w={124} text={trainLine} color={ledColor} offset={offset} />
            <Legend x={78} y={45} words={L.destination} />
            <Led x={78} y={48} w={182} text={dest} color={ledColor} offset={offset} />
            <Led x={70} y={70} w={190} text={stops} color={stopsColor} offset={offset} scroll />
            <g fontFamily={FONT} fill="#f4f4f4">
              {L.platform.map((word, i) => {
                const en = i === L.platform.length - 1;
                return (
                  <text key={i} x={266} y={30 + i * 7} fontSize={en ? 3.9 : 6} fontWeight={en ? 500 : 600}>
                    {en ? word.toUpperCase() : word}
                  </text>
                );
              })}
              <text x={280} y={100} fontSize={platformNumber.length > 1 ? 30 : 40} fontWeight={300} textAnchor="middle">
                {platformNumber}
              </text>
            </g>
            <rect x={W - 22} y={6} width={16} height={H - 12} fill={GREEN} />
          </g>
        ) : (
          <g>
            <rect x={8} y={6} width={18} height={H - 12} fill={GREEN} />
            <g fontFamily={FONT} fill="#f4f4f4">
              <text x={34} y={30} fontSize={6.5} fontWeight={500}>
                {L.platform[0]!.toUpperCase()}
              </text>
              <text x={34} y={37} fontSize={4} fontWeight={600}>
                {L.platform[L.platform.length - 1]!.toUpperCase()}
              </text>
              <text x={56} y={96} fontSize={platformNumber.length > 1 ? 34 : 42} fontWeight={400} textAnchor="middle">
                {platformNumber}
              </text>
            </g>
            <Legend x={88} y={20} words={L.time} />
            <Led x={88} y={23} w={60} text={time} color={ledColor} offset={offset} />
            <Legend x={156} y={20} words={L.train} upper />
            <Led x={156} y={23} w={154} text={trainLine} color={ledColor} offset={offset} />
            <Legend x={88} y={50} words={L.destination} upper />
            <Led x={88} y={53} w={222} text={dest} color={ledColor} offset={offset} />
            <Led x={88} y={72} w={222} text={stops} color={stopsColor} offset={offset} scroll />
          </g>
        )}
      </svg>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
