/**
 * Monitor TFT de salidas y llegadas de ADIF, como el de Zaragoza-Delicias
 * (ver lib/adiftft). Escenario de 1920 × 1080 escalado a la pantalla. Sin el
 * logotipo de ADIF; los de los trenes salen del logotipo de su tipo de tren.
 */
import { useEffect, useState } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { fileUrl } from "../lib/api";
import { tftModelOf, tftRows, type TftRow } from "../lib/adiftft/board";
import { activeNotices } from "../lib/notices";
import { plain } from "../lib/adifled/railboard";
import { columnLegend, TITLES } from "../lib/adifled/labels";
import { regionalOf } from "./DisplayAdifLed";
import { displayNow } from "../lib/simClock";

const STAGE = { w: 1920, h: 1080 };
const HEADER = 190;
const ROW_H = (STAGE.h - HEADER) / 10;
/** Columna de las horas: verde en salidas, granate en llegadas. */
export const TIME_COLUMN = { departures: "#23794a", arrivals: "#9e2128" } as const;
const BODY = "#eaf2e6";
const TEAL = "#127466";
const RED = "#b1141c";
const MONO = "'Courier New', Courier, 'Nimbus Mono PS', monospace";
const SANS = "Ubuntu, 'Trebuchet MS', 'Segoe UI', Arial, sans-serif";

/** Columnas: [izquierda, ancho]. */
const COL = { time: [0, 272], place: [284, 660], train: [935, 150], number: [1080, 200], via: [1290, 130], remark: [1440, 470] } as const;

function useScale(): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / STAGE.w, window.innerHeight / STAGE.h));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
}

function HeadLabel({ left, width, es, en, center = false }: { left: number; width: number; es: string; en: string; center?: boolean }) {
  return (
    <div style={{ position: "absolute", left, width, top: 100, textAlign: center ? "center" : "left", color: TEAL, fontFamily: SANS, lineHeight: 1 }}>
      <div style={{ fontSize: 40, fontWeight: 700 }}>{es}</div>
      <div style={{ fontSize: 21, fontWeight: 700, marginTop: 4 }}>{en}</div>
    </div>
  );
}

function TrainMark({ row, w = 96, h = 62 }: { row: TftRow; w?: number; h?: number }) {
  const [broken, setBroken] = useState(false);
  const src = row.logo ? fileUrl(row.logo) : null;
  if (src && !broken) return <img src={src} alt={row.badge.text} onError={() => setBroken(true)} style={{ width: w, height: h, objectFit: "contain" }} />;
  if (!row.badge.text) return null;
  return (
    <div style={{ width: w, height: h, background: row.badge.color, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 700, fontSize: (row.badge.text.length > 4 ? 22 : 30) * (h / 62) }}>
      {row.badge.text}
    </div>
  );
}

export function AdifTftBoard({ data, model, lang }: { data: BoardData; model?: string | null; lang?: string | null }) {
  if (tftModelOf(model || data.config?.adifTftModel) === "moderno") return <ModernTftBoard data={data} lang={lang} />;
  return <ZaragozaTftBoard data={data} />;
}

function ZaragozaTftBoard({ data }: { data: BoardData }) {
  const { rows, mode, loading, config } = data;
  const arrivals = mode === "arrivals";
  const scale = useScale();
  const [now, setNow] = useState(() => displayNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(displayNow()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const shown = tftRows(rows, arrivals ? "arrivals" : "departures", now);
  const cell = (key: keyof typeof COL, extra: React.CSSProperties = {}): React.CSSProperties => ({
    position: "absolute", left: COL[key][0], width: COL[key][1], top: 0, height: ROW_H, display: "flex", alignItems: "center", whiteSpace: "nowrap", overflow: "hidden", ...extra,
  });

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: STAGE.w, height: STAGE.h, transform: `translate(-50%, -50%) scale(${scale})`, background: BODY, overflow: "hidden" }}>
        {/* Cabecera */}
        <div style={{ position: "absolute", inset: `0 0 auto 0`, height: HEADER, background: "linear-gradient(180deg, #d9e7f4 0%, #eef4fa 70%, #f4f8fb 100%)" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: 272, height: 88, background: "#1c2433" }} />
        <div style={{ position: "absolute", left: 330, top: 10, height: 78, display: "flex", alignItems: "center", color: "#222b38", fontFamily: SANS, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: 74, fontWeight: 700, letterSpacing: 7 }}>{arrivals ? "Llegadas" : "Salidas"}</span>
          <span style={{ width: 2, height: 52, background: "#55606e", margin: "0 22px 0 24px" }} />
          <span style={{ fontSize: 50, fontWeight: 400, letterSpacing: 11 }}>{arrivals ? "ARRIVALS" : "DEPARTURES"}</span>
        </div>
        <HeadLabel left={COL.time[0]} width={COL.time[1]} es="Hora" en="TIME" center />
        <HeadLabel left={COL.place[0]} width={COL.place[1]} es={arrivals ? "Procedencia" : "Destino"} en={arrivals ? "ORIGIN" : "DESTINATION"} />
        <HeadLabel left={COL.train[0] + 6} width={COL.train[1]} es="Tren" en="TRAIN" />
        <HeadLabel left={COL.number[0] + 30} width={COL.number[1]} es="Número" en="NUMBER" />
        <HeadLabel left={COL.via[0]} width={COL.via[1]} es="Vía" en="PLATFORM" />
        <HeadLabel left={COL.remark[0]} width={COL.remark[1]} es="Observaciones" en="OBSERVATIONS" />

        {/* Columna de las horas: verde en salidas, granate en llegadas */}
        <div style={{ position: "absolute", left: 0, top: HEADER, width: COL.time[1], bottom: 0, background: TIME_COLUMN[arrivals ? "arrivals" : "departures"] }} />

        {shown.map((row, i) => (
          <div key={row.id} style={{ position: "absolute", left: 0, right: 0, top: HEADER + i * ROW_H, height: ROW_H, fontFamily: MONO, fontWeight: 700 }}>
            <div style={cell("time", { justifyContent: "center", color: "#fff", fontSize: 64, letterSpacing: 2 })}>{row.time}</div>
            <div style={cell("place", { color: "#111", fontSize: 58 })}>{row.place}</div>
            <div style={cell("train", { justifyContent: "center" })}>
              <TrainMark row={row} w={140} h={66} />
            </div>
            <div style={cell("number", { justifyContent: "center", color: "#111", fontSize: 58 })}>{row.number}</div>
            <div style={cell("via", { justifyContent: "center", color: "#111", fontSize: 58 })}>{row.via}</div>
            <div style={cell("remark", { color: row.alert ? RED : "#111", fontSize: row.remark.length > 13 ? 40 : 56 })}>{row.remark}</div>
          </div>
        ))}
      </div>
      {loading && !config && <BoardLoader />}
    </div>
  );
}

// --- Modelo moderno (Cataluña) ---------------------------------------------------

const M = {
  header: 205,
  ticker: 100,
  rows: 8,
  body: "#efedd3",
  rule: "#cfccb3",
  ink: "#3b3b3b",
  green: "#1f9a5c",
  maroon: "#9e2128",
  red: "#d3262c",
  teal: "#2b7f78",
  yellow: "#e9f516",
};
const M_ROW = (STAGE.h - M.header - M.ticker) / M.rows;
const COND = "'DIN Condensed', 'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif";
const MCOL = { time: [0, 190], place: [204, 770], train: [985, 285], number: [1272, 180], via: [1452, 112], remark: [1590, 320] } as const;
/** Píxeles por segundo de la franja de avisos. */
const TICKER_SPEED = 160;

function ModernLabel({ left, width, words, right = false }: { left: number; width: number; words: string[]; right?: boolean }) {
  const [es, ...rest] = words;
  const en = rest.pop()!;
  return (
    <div style={{ position: "absolute", left, width, top: 118, textAlign: right ? "right" : "left", fontFamily: COND, color: M.teal, lineHeight: 1.05 }}>
      <div style={{ fontSize: 30, fontWeight: 300, color: "#5b8c86" }}>{es}</div>
      {rest.map((w) => (
        <div key={w} style={{ fontSize: 30, fontWeight: 700 }}>{w}</div>
      ))}
      <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: 2.5, marginTop: 2 }}>{en.toUpperCase()}</div>
    </div>
  );
}

function Ticker({ text }: { text: string }) {
  const [x, setX] = useState(0);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!text) return;
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      setX(((t - start) / 1000) * TICKER_SPEED);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  const run = width + STAGE.w;
  const left = STAGE.w - (run > STAGE.w ? x % run : 0);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: M.ticker, background: "#000", overflow: "hidden" }}>
      {text && (
        <div
          ref={(el) => el && el.offsetWidth !== width && setWidth(el.offsetWidth)}
          style={{ position: "absolute", left, top: 0, height: M.ticker, display: "flex", alignItems: "center", whiteSpace: "nowrap", color: M.yellow, fontFamily: COND, fontWeight: 700, fontSize: 86, letterSpacing: 1 }}
        >
          {text}
        </div>
      )}
    </div>
  );
}

function ModernTftBoard({ data, lang }: { data: BoardData; lang?: string | null }) {
  const { rows, mode, loading, config, displayLanguages } = data;
  const arrivals = mode === "arrivals";
  const scale = useScale();
  const [now, setNow] = useState(() => displayNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(displayNow()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const regional = regionalOf(lang ?? config?.adifRegional);
  const shown = tftRows(rows, arrivals ? "arrivals" : "departures", now, M.rows, "moderno");
  const notice = plain(activeNotices(config, displayLanguages).map((n) => n.text).join(" - "));
  const words = (column: Parameters<typeof columnLegend>[0]) => {
    const l = columnLegend(column, arrivals ? "arrivals" : "departures", "OBSERVATIONS");
    return [l.es, ...(regional ? [l.regional[regional]] : []), l.en];
  };
  const title = TITLES[arrivals ? "arrivals" : "departures"];
  // El reloj: los dos puntos parpadean.
  const clock = `${String(now.getHours()).padStart(2, "0")}${now.getSeconds() % 2 ? " " : ":"}${String(now.getMinutes()).padStart(2, "0")}`;
  const cell = (key: keyof typeof MCOL, extra: React.CSSProperties = {}): React.CSSProperties => ({
    position: "absolute", left: MCOL[key][0], width: MCOL[key][1], top: 0, height: M_ROW, display: "flex", alignItems: "center", whiteSpace: "nowrap", overflow: "hidden", ...extra,
  });
  const bar = <span style={{ width: 2, height: 66, background: "#666", margin: "0 22px", alignSelf: "center" }} />;

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: STAGE.w, height: STAGE.h, transform: `translate(-50%, -50%) scale(${scale})`, background: M.body, overflow: "hidden", fontFamily: COND }}>
        <div style={{ position: "absolute", inset: "0 0 auto 0", height: M.header, background: "linear-gradient(180deg, #ffffff 0%, #f6f6f4 100%)" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: MCOL.time[1], height: 108, background: "#4b4e58", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 66, fontWeight: 700, whiteSpace: "pre" }}>
          {clock}
        </div>
        <div style={{ position: "absolute", left: 230, top: 8, height: 100, display: "flex", alignItems: "center", whiteSpace: "nowrap", color: "#4a4a4a" }}>
          <span style={{ fontSize: 84, fontWeight: 300 }}>{title.es}</span>
          {regional && (
            <>
              {bar}
              <span style={{ fontSize: 84, fontWeight: 700 }}>{title.regional[regional]}</span>
            </>
          )}
          {bar}
          <span style={{ fontSize: 46, fontWeight: 700, letterSpacing: 6, marginTop: 14 }}>{title.en}</span>
        </div>
        <ModernLabel left={14} width={170} words={words("time")} />
        <ModernLabel left={MCOL.place[0] + 10} width={MCOL.place[1]} words={words("place")} />
        <ModernLabel left={MCOL.train[0]} width={MCOL.train[1]} words={words("train")} />
        <ModernLabel left={MCOL.number[0] + 40} width={MCOL.number[1]} words={["Número", ...(regional ? ["Número"] : []), "NUMBER"]} />
        <ModernLabel left={MCOL.via[0] - 40} width={MCOL.via[1] + 40} words={words("platform")} right />
        <ModernLabel left={MCOL.remark[0] - 10} width={MCOL.remark[1]} words={words("remarks")} />

        {/* Columna de las horas: verde en salidas, granate en llegadas */}
        <div style={{ position: "absolute", left: 0, top: M.header, width: MCOL.time[1], bottom: M.ticker, background: arrivals ? M.maroon : M.green }} />

        {shown.map((row, i) => (
          <div key={row.id} style={{ position: "absolute", left: 0, right: 0, top: M.header + i * M_ROW, height: M_ROW, fontWeight: 700 }}>
            {i > 0 && <div style={{ position: "absolute", left: MCOL.place[0], right: 40, top: 0, height: 2, background: M.rule }} />}
            <div style={cell("time", { justifyContent: "center", color: "#fff", fontSize: 76 })}>{row.time}</div>
            <div style={cell("place", { color: M.ink, fontSize: 70, paddingLeft: 12 })}>{row.place}</div>
            <div style={cell("train", { justifyContent: "center" })}>
              <TrainMark row={row} w={270} h={M_ROW - 10} />
            </div>
            <div style={cell("number", { justifyContent: "center", color: "#5a5a5a", fontSize: 52 })}>{row.number}</div>
            <div style={cell("via", { justifyContent: "flex-end", color: M.ink, fontSize: 80 })}>{row.via}</div>
            <div style={cell("remark", { color: row.alert ? M.red : "#5a5a5a", fontSize: 48 })}>{row.remark}</div>
          </div>
        ))}
        <Ticker text={notice} />
      </div>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
