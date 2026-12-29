/**
 * Panel de estilo LED ámbar (como los paneles de matriz de puntos de ADIF):
 * franja verde con "Salidas · DEPARTURES", columnas en huecos oscuros, texto
 * ámbar en mayúsculas sin tildes y cinta roja inferior con los avisos.
 *
 * Usa los mismos datos que Display.tsx (hook useBoardData); solo cambia el dibujo.
 * Ruta: /display-led y /display-led/:stationId
 */
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import type { Train } from "../lib/api";
import { t, type Language } from "../lib/i18n";
import BoardLoader from "../components/BoardLoader";
import BoardNotFound from "../components/board/BoardNotFound";
import { useBoardData, type BoardData } from "../hooks/useBoardData";
import { activeNotices } from "../lib/notices";
import { isBusPlatform } from "../lib/trainOptions";
import { isCommuterTrain, commuterLine } from "../lib/tts";
import MegafoniaLayer from "../components/MegafoniaLayer";
import { displayNow } from "../lib/simClock";

const AMBER = "#FFB41F";
const AMBER_DIM = "rgba(255, 180, 31, 0.16)";
const RED_LED = "#FF4A3D";
const GREEN = "#0B9A5B";

/** Textos de observaciones por idioma (como el panel real). */
const REMARKS: Record<string, { delayed: string; expected: string; cancelled: string; boarding: string; next: string; imminent: string; arriving: string; bus: string }> = {
  es: { delayed: "DEMORADO", expected: "ESTIMADO", cancelled: "CANCELADO", boarding: "EMBARQUE", next: "PROXIMA SALIDA", imminent: "SALIDA INMEDIATA", arriving: "ENTRANDO", bus: "POR CARRETERA" },
  ca: { delayed: "RETARDAT", expected: "ESTIMAT", cancelled: "CANCEL·LAT", boarding: "EMBARCAMENT", next: "PROPERA SORTIDA", imminent: "SORTIDA IMMEDIATA", arriving: "ENTRANT", bus: "PER CARRETERA" },
  va: { delayed: "RETARDAT", expected: "ESTIMAT", cancelled: "CANCEL·LAT", boarding: "EMBARCAMENT", next: "PROXIMA EIXIDA", imminent: "EIXIDA IMMEDIATA", arriving: "ENTRANT", bus: "PER CARRETERA" },
  en: { delayed: "DELAYED", expected: "EXPECTED", cancelled: "CANCELLED", boarding: "BOARDING", next: "NEXT DEPARTURE", imminent: "DEPARTING NOW", arriving: "ARRIVING", bus: "BY ROAD" },
  fr: { delayed: "RETARDE", expected: "PREVU", cancelled: "SUPPRIME", boarding: "EMBARQUEMENT", next: "PROCHAIN DEPART", imminent: "DEPART IMMINENT", arriving: "ARRIVEE", bus: "PAR AUTOCAR" },
  eu: { delayed: "ATZERATUA", expected: "AURREIKUSIA", cancelled: "BERTAN BEHERA", boarding: "IGOTZEN", next: "HURRENGO IRTEERA", imminent: "IRTEERA BEREHALA", arriving: "SARTZEN", bus: "ERREPIDEZ" },
  gl: { delayed: "ATRASADO", expected: "ESTIMADO", cancelled: "CANCELADO", boarding: "EMBARQUE", next: "PROXIMA SAIDA", imminent: "SAIDA INMEDIATA", arriving: "ENTRANDO", bus: "POR ESTRADA" },
};

/** Cabeceras de columna: idioma en pantalla + inglés debajo. */
const HEADERS: Record<string, { time: string; destination: string; origin: string; train: string; platform: string; remarks: string }> = {
  es: { time: "Hora", destination: "Destino", origin: "Origen", train: "Tren", platform: "Vía", remarks: "Observaciones" },
  ca: { time: "Hora", destination: "Destinació", origin: "Origen", train: "Tren", platform: "Via", remarks: "Observacions" },
  va: { time: "Hora", destination: "Destinació", origin: "Origen", train: "Tren", platform: "Via", remarks: "Observacions" },
  en: { time: "Time", destination: "Destination", origin: "Origin", train: "Train", platform: "Platform", remarks: "Remarks" },
  fr: { time: "Heure", destination: "Destination", origin: "Provenance", train: "Train", platform: "Voie", remarks: "Observations" },
  eu: { time: "Ordua", destination: "Helmuga", origin: "Jatorria", train: "Trena", platform: "Bidea", remarks: "Oharrak" },
  gl: { time: "Hora", destination: "Destino", origin: "Orixe", train: "Tren", platform: "Vía", remarks: "Observacións" },
};

const COMMUTER_WORD: Record<string, string> = { es: "CERCANIAS", ca: "RODALIA", va: "RODALIA", eu: "ALDIRIKOAK", gl: "CERCANIAS", en: "CERCANIAS", fr: "CERCANIAS" };

/** Mayúsculas sin tildes (la matriz LED no las tiene), conservando la Ç y la Ñ. */
export function ledText(s: string): string {
  return String(s || "")
    .toUpperCase()
    .replace(/Ñ/g, "\u0000")
    .replace(/Ç/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0000/g, "Ñ")
    .replace(/\u0001/g, "Ç");
}

/**
 * Abrevia un nombre para que quepa en `max` caracteres, como hace el panel:
 * "Valencia Joaquín Sorolla" → "VALENCIA J.SOROLLA", "Valladolid-Campo Grande" → "VALLADOLID C. GR.".
 */
/** Nombres que el panel real escribe de forma corta. */
const SHORT_NAMES: [RegExp, string][] = [
  [/ESTACIO DEL NORD|ESTACION DEL NORTE/, "NORD"],
  [/JOAQUIN SOROLLA/, "J.SOROLLA"],
  [/CHAMARTIN-CLARA CAMPOAMOR/, "CHAMARTIN"],
  [/PUERTA DE ATOCHA(-ALMUDENA GRANDES)?/, "P.ATOCHA"],
  [/ESTACIO DE FRANÇA/, "FRANÇA"],
  [/PASSEIG DE GRACIA/, "P.GRACIA"],
  [/ALACANT\/ALICANTE TERMINAL|ALICANTE\/ALACANT-TERMINAL/, "ALICANTE"],
  [/CAMPO GRANDE/, "C.GRANDE"],
];

export function abbreviateStation(name: string, max = 18): string {
  let s = ledText(name).replace(/\s+/g, " ").trim();
  for (const [re, short] of SHORT_NAMES) s = s.replace(re, short);
  if (s.length <= max) return s;
  // Primero fuera las palabras pequeñas ("de", "del", "la"…)
  s = s.replace(/ (DE|DEL|LA|LAS|LOS|EL|I|Y) /g, " ");
  if (s.length <= max) return s;
  const SMALL = new Set(["DE", "DEL", "LA", "LAS", "LOS", "EL", "I", "Y", "D'", "L'"]);
  const words = s.split(/([ -])/); // conserva separadores
  // Abrevia de derecha a izquierda (menos la primera palabra) hasta que quepa
  for (let i = words.length - 1; i > 0 && s.length > max; i--) {
    const w = words[i];
    if (w === " " || w === "-" || w.length <= 2) continue;
    if (SMALL.has(w)) continue;
    words[i] = `${w[0]}.`;
    s = words.join("").replace(/\. /g, ".").replace(/\s+/g, " ");
  }
  return s.length > max ? `${s.slice(0, max - 1)}.` : s;
}

/** Abreviaturas de producto del panel real (máx. 8 caracteres). */
const PRODUCT_SHORT: Record<string, string> = {
  INTERCITY: "IC", IC: "IC", EMD: "EUROMED", ELECTROTREN: "ELECTRO", SEMIDIRECTO: "SEMIDIR",
  ESTRELLA: "ESTRELLA", FERROBUS: "FERROBUS", OMNIBUS: "OMNIBUS", TRANVIA: "TRANVIA", EXPRESO: "EXPRESO",
  RAPIDO: "RAPIDO", DIURNO: "DIURNO", TALGO: "TALGO", TER: "TER", MD: "MD", REG: "REG",
};

/** Texto de producto: AVE, AVLO, MD, IRYO… o RODALIA/CERCANIAS en cercanías. */
export function productText(train: Train, lang: Language): string {
  // Cercanías y Rodalies: solo la línea («C-3», «R1»), como en los LED modernos.
  if (isCommuterTrain(train)) return ledText(commuterLine(train)) || COMMUTER_WORD[lang] || "CERCANIAS";
  const code = ledText(String(train.type_code || ""));
  const name = ledText(String(train.type_name || ""));
  if (PRODUCT_SHORT[code]) return PRODUCT_SHORT[code];
  if (/REGIONAL EXPRES/.test(name)) return "REG.EXP";
  if (/MEDIA DISTANCIA/.test(name)) return "MD";
  if (/^REGIONAL/.test(name)) return "REG";
  if (code && code.length <= 8 && !/^[A-Z]{2,5}-\d/.test(code)) return code;
  return (name.split(" ")[0] || code).slice(0, 8);
}

/** Corta un texto por palabra completa para que quepa en `max` caracteres. */
const fitWords = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, "");
  return cut || s.slice(0, max);
};

function remarkFor(train: Train, lang: Language): { text: string; blink?: boolean } {
  const r = REMARKS[lang] || REMARKS.es;
  if (isBusPlatform(train.platform)) return { text: r.bus };
  if (train.status === "Cancelled") return { text: r.cancelled };
  const delayed = train.status === "Delayed" || (train.expected_time && train.expected_time !== train.scheduled_time);
  if (delayed) {
    return train.expected_time && train.expected_time !== "—" && train.expected_time !== train.scheduled_time
      ? { text: `${r.expected} ${train.expected_time.replace(":", ".")}` }
      : { text: r.delayed };
  }
  if (train.status === "Boarding") return { text: r.boarding, blink: true };
  if (train.status === "NextDeparture") return { text: r.next, blink: true };
  if (train.status === "ImminentDeparture") return { text: r.imminent, blink: true };
  if (train.status === "Arriving") return { text: r.arriving, blink: true };
  if (train.observations?.trim()) return { text: fitWords(ledText(train.observations), 15) };
  return { text: "" };
}

/** Texto ámbar con efecto de matriz de puntos (máscara de puntos sobre la letra). */
function Led({ children, color = AMBER, blink = false, align = "left" }: { children: React.ReactNode; color?: string; blink?: boolean; align?: "left" | "right" | "center" }) {
  return (
    <span
      className={`rb-led${blink ? " rb-led-blink" : ""}`}
      style={{ color, textAlign: align, textShadow: `0 0 0.18em ${color}66` }}
    >
      {children}
    </span>
  );
}

/** Hueco oscuro de una celda (como los módulos LED apagados del panel). */
function Slot({ children, width, align = "left" }: { children?: React.ReactNode; width: string; align?: "left" | "right" | "center" }) {
  return (
    <div
      style={{
        width,
        height: "100%",
        boxSizing: "border-box",
        padding: "0 0.25em",
        display: "flex",
        alignItems: "center",
        justifyContent: align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start",
        background: "linear-gradient(180deg, #121212, #1a1a1a)",
        boxShadow: "inset 0 0.08em 0.25em rgba(0,0,0,0.9), inset 0 -1px 0 rgba(255,255,255,0.04)",
        borderRadius: "0.12em",
        overflow: "hidden",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}

function LedClock() {
  const [now, setNow] = useState(() => displayNow());
  useEffect(() => {
    const id = setInterval(() => setNow(displayNow()), 1000);
    return () => clearInterval(id);
  }, []);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return (
    <Led>
      {hh}
      <span style={{ opacity: now.getSeconds() % 2 ? 0.25 : 1 }}>:</span>
      {mm}
    </Led>
  );
}

const COLS = { time: "10%", place: "29%", product: "14%", number: "11.5%", platform: "6.5%", remarks: "25%" };
const ROWS = 9;

/** /display-led: fuerza el estilo LED sea cual sea la configuración. */
export default function DisplayLed() {
  const { stationId } = useParams<{ stationId?: string }>();
  const data = useBoardData(stationId);
  if (data.notFound) return <BoardNotFound />;
  return (
    <>
      <LedBoard data={data} />
      <MegafoniaLayer data={data} />
    </>
  );
}

export function LedBoard({ data }: { data: BoardData }) {
  const { config, rows, boardStationName, mode, lang, displayLanguages, loading, error, staleSince } = data;

  const notices = activeNotices(config, displayLanguages);
  const notice = notices.find((n) => n.lang === lang) || notices[0] || null;
  const isDepartures = mode !== "arrivals";
  const h = HEADERS[lang] || HEADERS.es;
  const en = HEADERS.en;
  const tickerText = useMemo(() => {
    if (notice) return ledText(notice.text.replace(/\s*\n\s*/g, " · "));
    return `${ledText(t(isDepartures ? "departures" : "arrivals", lang))}/${isDepartures ? "DEPARTURES" : "ARRIVALS"}`;
  }, [notice, isDepartures, lang]);

  if (error) {
    return (
      <div role="alert" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#050505", color: AMBER, fontFamily: "ui-monospace, monospace", padding: "2rem", textAlign: "center" }}>
        <div>
          <p style={{ fontSize: "clamp(1.4rem, 4vw, 2.6rem)", margin: 0 }}>{ledText(error)}</p>
          <p style={{ opacity: 0.6, marginTop: "1rem" }}>REINTENTANDO…</p>
        </div>
      </div>
    );
  }
  if (loading) return <BoardLoader />;

  const visible = rows.slice(0, ROWS);
  const empty = Math.max(0, ROWS - visible.length);

  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        background: "radial-gradient(120% 100% at 50% 0%, #1b1d1f 0%, #0b0c0d 70%)",
        fontFamily: "'Inter', system-ui, sans-serif",
        overflow: "hidden",
        // tamaño base: todo escala con la altura de la pantalla
        fontSize: "min(4.6dvh, 2.6vw)",
      }}
    >
      <style>{`
        .rb-led {
          display: inline-block; width: 100%;
          font-family: 'Doto', 'DotGothic16', ui-monospace, 'SFMono-Regular', Menlo, monospace;
          font-weight: 800; letter-spacing: 0.01em; line-height: 1;
          /* puntos de la matriz: la letra solo se ve a través de una rejilla de círculos */
          -webkit-mask-image: radial-gradient(circle at center, #000 0.055em, transparent 0.07em);
          -webkit-mask-size: 0.135em 0.135em;
          mask-image: radial-gradient(circle at center, #000 0.055em, transparent 0.07em);
          mask-size: 0.135em 0.135em;
        }
        .rb-led-blink { animation: rb-led-blink 1s steps(2, start) infinite; }
        @keyframes rb-led-blink { to { visibility: hidden; } }
        .rb-led-ticker { display: inline-block; white-space: nowrap; padding-left: 100%; animation: rb-led-scroll 22s linear infinite; }
        @keyframes rb-led-scroll { from { transform: translateX(0); } to { transform: translateX(-100%); } }
        @media (prefers-reduced-motion: reduce) {
          .rb-led-blink, .rb-led-ticker { animation: none; padding-left: 0; }
        }
      `}</style>

      {/* ═══ Franja verde ═══ */}
      <header
        style={{
          flexShrink: 0,
          height: "11%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 1.2em",
          background: `linear-gradient(180deg, ${GREEN}, #07804a)`,
          color: "#fff",
          boxShadow: "0 0.15em 0.4em rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: "0.6em", minWidth: 0 }}>
          <span style={{ fontSize: "1.25em", fontWeight: 800 }}>{t(isDepartures ? "departures" : "arrivals", lang).replace(/^./, (c) => c.toUpperCase()).replace(/(?<=.)./g, (c) => c.toLowerCase())}</span>
          <span style={{ fontSize: "0.7em", fontWeight: 700, letterSpacing: "0.08em" }}>{isDepartures ? "DEPARTURES" : "ARRIVALS"}</span>
          <span style={{ fontSize: "0.65em", opacity: 0.85, marginLeft: "0.6em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{boardStationName}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.8em" }}>
          {config?.logo_url && <img src={config.logo_url} alt="" style={{ height: "1.4em", width: "auto", filter: "brightness(0) invert(1)" }} />}
          <div style={{ background: "#0d0d0d", padding: "0.15em 0.4em", borderRadius: "0.15em", fontSize: "1em" }}>
            <LedClock />
          </div>
        </div>
      </header>

      {/* ═══ Cabeceras de columna ═══ */}
      <div style={{ flexShrink: 0, display: "flex", gap: "0.25em", padding: "0.35em 0.6em 0.2em", color: "#e5e7eb" }}>
        {([
          [COLS.time, h.time, en.time],
          [COLS.place, isDepartures ? h.destination : h.origin, isDepartures ? en.destination : en.origin],
          [`calc(${COLS.product} + ${COLS.number} + 0.25em)`, h.train, en.train],
          [COLS.platform, h.platform, en.platform],
          [COLS.remarks, h.remarks, en.remarks],
        ] as const).map(([w, a, b], i) => (
          <div key={i} style={{ width: w, lineHeight: 1.05, padding: "0 0.35em" }}>
            <div style={{ fontSize: "0.62em", fontWeight: 700 }}>{a}</div>
            {lang !== "en" && <div style={{ fontSize: "0.42em", fontWeight: 600, letterSpacing: "0.06em", opacity: 0.7 }}>{b.toUpperCase()}</div>}
          </div>
        ))}
      </div>

      {/* ═══ Filas ═══ */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.22em", padding: "0.1em 0.6em 0.4em", minHeight: 0 }}>
        {visible.map((train) => {
          const place = isDepartures ? train.destination : train.origin;
          const remark = remarkFor(train, lang);
          const platform = String(train.platform || "").trim();
          const showPlatform = platform && platform !== "-" && !isBusPlatform(platform);
          return (
            <div key={`${train.id}-${train.number}`} style={{ flex: 1, display: "flex", gap: "0.25em", minHeight: 0 }}>
              <Slot width={COLS.time} align="right"><Led align="right">{String(train.scheduled_time || "").replace(":", ":")}</Led></Slot>
              <Slot width={COLS.place}><Led>{abbreviateStation(place, 18)}</Led></Slot>
              <Slot width={COLS.product}><Led>{productText(train, lang)}</Led></Slot>
              <Slot width={COLS.number} align="right"><Led align="right">{String(train.number || "").padStart(5, "0")}</Led></Slot>
              <Slot width={COLS.platform} align="right">
                {showPlatform ? <Led align="right">{platform.replace(/^0+(?=\d)/, "")}</Led> : <Led align="right" color={AMBER_DIM}>-</Led>}
              </Slot>
              <Slot width={COLS.remarks}><Led blink={remark.blink}>{remark.text}</Led></Slot>
            </div>
          );
        })}
        {Array.from({ length: empty }, (_, k) => (
          <div key={`e${k}`} style={{ flex: 1, display: "flex", gap: "0.25em", minHeight: 0 }}>
            {Object.values(COLS).map((w, i) => <Slot key={i} width={w} />)}
          </div>
        ))}
      </main>

      {/* ═══ Cinta roja ═══ */}
      <footer style={{ flexShrink: 0, height: "8%", margin: "0 0.6em 0.5em", display: "flex", alignItems: "center", overflow: "hidden" }}>
        <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center", overflow: "hidden", background: "linear-gradient(180deg, #121212, #1a1a1a)", boxShadow: "inset 0 0.08em 0.25em rgba(0,0,0,0.9)", borderRadius: "0.12em" }}>
          {notice ? (
            <span className="rb-led-ticker" style={{ fontSize: "0.85em" }}>
              <Led color={RED_LED}>{tickerText}</Led>
            </span>
          ) : (
            <div style={{ width: "100%", textAlign: "center", fontSize: "0.85em" }}>
              <Led color={RED_LED} align="center">{tickerText}</Led>
            </div>
          )}
        </div>
        {staleSince && (
          <span role="status" style={{ marginLeft: "0.5em", fontSize: "0.5em", color: "#fca5a5", whiteSpace: "nowrap" }}>
            {t("offline", lang)} {String(staleSince.getHours()).padStart(2, "0")}:{String(staleSince.getMinutes()).padStart(2, "0")}
          </span>
        )}
      </footer>
    </div>
  );
}
