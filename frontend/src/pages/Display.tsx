import { useEffect, useMemo, useState, useRef } from "react";
import { api, connectWS, fileUrl, type Config, type Train, type Place, type Station } from "../lib/api";
import { useParams } from "react-router-dom";
import Clock from "../components/Clock";
import BoardLoader from "../components/BoardLoader";
import { t, type Language } from "../lib/i18n";
import { resolveDisplayLanguage } from "../lib/tts";
import { handleImgError } from "../lib/svgPlaceholder";
import Marquee from "../components/board/Marquee";
import Blink from "../components/board/Blink";
import Flap from "../components/board/Flap";
import FitText from "../components/board/FitText";
import { departureOrderKey } from "../lib/boardOrder";
import { computeBoardLayout, pct, UPPER, LOWER } from "../lib/boardLayout";
import { activeNotices } from "../lib/notices";
import { isBusPlatform } from "../lib/trainOptions";
import { Bus } from "lucide-react";

const SUPPORTED_LANGUAGES = new Set<string>(["es", "ca", "en", "fr", "eu", "gl"]);

function resolveDisplayLanguages(config: Config | null): Language[] {
  const rawList = Array.isArray(config?.languages)
    ? config.languages
    : typeof config?.languages === "string" && (config.languages as string).trim().startsWith("[")
      ? (() => {
          try {
            const parsed = JSON.parse(config.languages as string);
            return Array.isArray(parsed) ? parsed : [config.languages];
          } catch {
            return [config.languages];
          }
        })()
      : typeof config?.languages === "string" && (config.languages as string).includes(",")
        ? (config.languages as string).split(",")
        : config?.languages != null
          ? [config.languages]
          : [];

  return rawList
    .map((v) => String(v || "").toLowerCase().trim())
    .filter((v): v is Language => SUPPORTED_LANGUAGES.has(v))
    .filter((v, i, arr) => arr.indexOf(v) === i);
}

if (!document.getElementById("board-fonts")) {
  const link = document.createElement("link");
  link.id = "board-fonts";
  link.rel = "stylesheet";
  link.href = "/fonts/fonts.css";
  document.head.appendChild(link);
}

function minutesUntil(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = Math.round((target.getTime() - now.getTime()) / 60000);
  if (diff < -60) diff += 24 * 60;
  return diff;
}

function parseStopsText(stopsText?: string | null) {
  return String(stopsText || "")
    .split(/[·|;/\n]+/g)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Tamaño común de los logos de producto (proporción 265:80, la de los logos de
 * servicio como "Regional Exprés"). La pastilla generada usa exactamente esta
 * caja para que todos los trenes ocupen el mismo ancho en la columna.
 */
const PRODUCT_LOGO_HEIGHT_EM = 1.7;
const PRODUCT_LOGO_RATIO = 265 / 80;

function TrainTypeBadge({
  code,
  color,
}: {
  code: string;
  color?: string | null;
}) {
  const label = code.toUpperCase().trim();
  // Color de la BD; por defecto, azul para cercanías/regionales y granate para el resto
  const isCommuter = /^(C(-\d+)?[A-Z]?|R\d+[A-Z]?)$/i.test(label);
  const bg = color && color.trim() ? color : (isCommuter ? "#2E4DA7" : "#7C1D2E");
  // Ajuste del texto al ancho de la pastilla (viewBox 265×80)
  const fontSize = label.length > 7 ? 30 : label.length > 5 ? 36 : 44;

  return (
    <svg
      viewBox="0 0 265 80"
      aria-label={label}
      role="img"
      style={{
        display: "block",
        height: `${PRODUCT_LOGO_HEIGHT_EM}em`,
        width: `${(PRODUCT_LOGO_HEIGHT_EM * PRODUCT_LOGO_RATIO).toFixed(4)}em`,
        maxWidth: "94%",
      }}
    >
      <rect x="0" y="0" width="265" height="80" rx="10" fill={bg} />
      <text
        x="132.5"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Inter, Arial, sans-serif"
        fontSize={fontSize}
        fontWeight="700"
        fill="#fff"
        textLength={label.length > 9 ? 235 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {label}
      </text>
    </svg>
  );
}

/** Scrolls horizontally only when text overflows (hold → scroll → rest → fade). */
const ScrollText = Marquee;

export default function Display() {
  const { stationId: stationIdParam } = useParams<{ stationId?: string }>();
  const [config, setConfig] = useState<Config | null>(null);
  const [trains, setTrains] = useState<Train[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [boardStationName, setBoardStationName] = useState<string>("—");
  const [boardMode, setBoardMode] = useState<"departures" | "arrivals" | "mixed">("departures");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Hora de los últimos datos buenos cuando la conexión falla (se siguen mostrando).
  const [staleSince, setStaleSince] = useState<Date | null>(null);
  const hasDataRef = useRef(false);
  const [, setTick] = useState(0);
  const [langIndex, setLangIndex] = useState(0);

  const refresh = async () => {
    try {
      const [c, st, p] = await Promise.all([api.getConfig(), api.listStations(), api.listPlaces()]);
      setStations(st);
      setPlaces(p);

      // Respect displayMode: "single" ignores URL param, "multiple" uses it
      const displayMode = c?.displayMode || "multiple";
      let stationId = 1;
      if (displayMode === "single") {
        // Single mode: always use the configured station (ignore URL param)
        if (c?.station_name && st?.length) {
          const found = st.find(s => s.name.includes(c.station_name) || c.station_name.includes(s.name));
          if (found) stationId = found.id;
        } else if (st?.length) {
          stationId = st[0].id;
        }
      } else {
        // Multiple mode: use URL param, fall back to config or first station
        const parsedStationId = Number(stationIdParam);
        if (Number.isFinite(parsedStationId) && parsedStationId > 0 && st.some((s) => s.id === parsedStationId)) {
          stationId = parsedStationId;
        } else if (c?.station_name && st?.length) {
          const found = st.find(s => s.name.includes(c.station_name) || c.station_name.includes(s.name));
          if (found) stationId = found.id;
        } else if (st?.length) {
          stationId = st[0].id;
        }
      }

      let stationConfig = c;
      try {
        stationConfig = await api.getStationDisplayConfig(stationId);
      } catch {
        stationConfig = c;
      }
      setConfig(stationConfig);

      // Get board data already normalized by backend
      const mode = stationConfig?.mode || c?.mode || "departures";
      try {
        const boardData = await api.getStationBoard(stationId, mode as "departures" | "arrivals");
        const normalizedRows: Train[] = (boardData.rows || []).map((row: any, idx: number) => ({
          id: Number(row.stopId || row.serviceId || idx + 1),
          number: row.number,
          operator_id: null,
          operator_name: row.operatorName,
          operator_logo: row.operatorLogo || null,
          train_type_id: null,
          type_code: row.trainTypeCode,
          type_name: row.trainTypeName,
          type_color: row.trainTypeColor || null,
          type_logo: row.trainTypeLogo || null,
          type_destination_icon: row.trainTypeDestinationIcon || null,
          custom_icon_url: row.customIcon || null,
          icon_mode: row.iconMode || "destination",
          origin: row.origin || "",
          destination: row.destination || "—",
          stops: parseStopsText(row.stopsText),
          scheduled_time: row.time,
          expected_time: row.expectedTime || row.time,
          platform: row.platform || "",
          sector: row.sector || "",
          status: row.status || "Scheduled",
          observations: row.observations || row.notes || "",
        }));
        setTrains(normalizedRows);
        setBoardStationName(boardData?.station?.displayName || boardData?.station?.name || stationConfig?.station_name || c?.station_name || "—");
        setBoardMode((boardData?.mode || mode) as "departures" | "arrivals" | "mixed");
        setError(null);
        setStaleSince(null);
        hasDataRef.current = true;
      } catch (boardError) {
        // Fallback to legacy trains if board endpoint fails
        try {
          // Solo los trenes de ESTA estación (antes mezclaba todas).
          const tr = await api.listTrains(stationId);
          setTrains(tr);
          setBoardStationName(stationConfig?.station_name || c?.station_name || "—");
          setBoardMode((mode as "departures" | "arrivals") || "departures");
          setError(null);
          setStaleSince(null);
          hasDataRef.current = true;
        } catch (fallbackError) {
          console.error("Both board and legacy trains failed:", fallbackError);
          markOffline("No se pudieron cargar los trenes");
        }
      }

      setLoading(false);
    } catch (error) {
      console.error("Refresh error:", error);
      markOffline("No se pudo conectar con el servidor");
      setLoading(false);
    }
  };

  /**
   * Fallo de conexión: si ya había datos, se mantienen en pantalla con un aviso
   * discreto (un sondeo fallido no debe vaciar el panel). Solo sin datos previos
   * se muestra la pantalla de error.
   */
  function markOffline(message: string) {
    if (hasDataRef.current) {
      setStaleSince((prev) => prev ?? new Date());
    } else {
      setError(message);
    }
  }

  useEffect(() => {
    refresh();
    const ws = connectWS(refresh);
    const unsubscribe = ws?.on?.("service_updated", refresh);
    const poll = setInterval(refresh, 5000);
    const tick = setInterval(() => setTick((x) => x + 1), 30_000);
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
      if (ws && typeof ws.close === "function") ws.close();
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [stationIdParam]);

  // ── Language rotation: cycle every 5s when multiple languages configured ──
  const displayLanguages = useMemo(() => resolveDisplayLanguages(config), [config]);
  const hasMultipleLanguages = displayLanguages.length > 1;

  useEffect(() => {
    if (!hasMultipleLanguages) return;
    setLangIndex(0);
    const interval = setInterval(() => {
      setLangIndex((prev) => (prev + 1) % displayLanguages.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [hasMultipleLanguages, displayLanguages.length]);

  const mode = boardMode || (config?.mode as "departures" | "arrivals") || "departures";
  const lang = hasMultipleLanguages
    ? displayLanguages[langIndex] || displayLanguages[0]
    : (resolveDisplayLanguage(config) as Language);
  const rows = useMemo(() => [
    ...trains.filter((tr) => !["Departed", "Arrived"].includes(tr.status)),
  ]
    .sort((a, b) => {
      // Orden por hora programada (como los paneles de ADIF): un tren
      // retrasado conserva su posición y muestra la estimada debajo.
      const aTime = a.scheduled_time !== "—" ? a.scheduled_time : a.expected_time;
      const bTime = b.scheduled_time !== "—" ? b.scheduled_time : b.expected_time;
      if (aTime === "—" || bTime === "—") return 0;
      const aExp = a.expected_time !== "—" ? a.expected_time : aTime;
      const bExp = b.expected_time !== "—" ? b.expected_time : bTime;
      return departureOrderKey(aTime, aExp) - departureOrderKey(bTime, bExp);
    }),
    [trains]);

  const bgColor = (config?.bgColor as string) || "#050a14";
  const headerBg = (config?.headerBgColor as string) || "#BFEFD5";
  const headerColor = (config?.headerTextColor as string) || "#102341";
  const rowBg = (config?.rowBgColor as string) || "#1A3254";
  const altBg = (config?.altBgColor as string) || "#102341";

  // ── Geometría del panel: líneas de igual altura y columnas en % del ancho ──
  // Cabecera y filas comparten los mismos anchos → todo queda alineado
  // verticalmente (ver lib/boardLayout.ts).
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1920,
    h: typeof window !== "undefined" ? window.innerHeight : 1080,
  }));
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const FOOTER_DVH = 4.5;
  const layout = useMemo(
    () => computeBoardLayout(viewport.w, viewport.h * (1 - FOOTER_DVH / 100)),
    [viewport.w, viewport.h],
  );
  const lineH = `${(((100 - FOOTER_DVH) * layout.lineHeight) / 100).toFixed(4)}dvh`;
  const C = layout.col;
  const BOARD_FONT = "'Inter', system-ui, sans-serif";

  if (error) {
    return (
      <div style={{
        height: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        backgroundColor: "#050a14",
        color: "#fff",
        fontFamily: "'Roboto Condensed', sans-serif",
        gap: "2rem",
        padding: "2rem",
      }}>
        <div style={{ textAlign: "center" }} role="alert">
          <h1 style={{ fontSize: "clamp(1.5rem, 4vw, 3rem)", margin: "0 0 0.75rem 0" }}>{error}</h1>
          <p style={{ fontSize: "clamp(1rem, 2vw, 1.5rem)", opacity: 0.7, margin: 0 }}>Reintentando automáticamente…</p>
        </div>
      </div>
    );
  }

  if (loading) return <BoardLoader />;

  // Como en ADIF ("show-all-trains"): se listan TODOS los trenes y la tabla
  // se desplaza (rueda/táctil) con la cabecera fija.
  const visibleRows = rows;
  // Aviso de texto libre (como la franja "i" de ADIF): el del idioma actual o,
  // si ese idioma no tiene, el primero configurado. Ocupa la última línea.
  const notices = activeNotices(config, displayLanguages);
  const notice = notices.find((n) => n.lang === lang) || notices[0] || null;
  const [noticeTitle, ...noticeRest] = notice ? notice.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
  const noticeBody = noticeRest.join(" ");
  const tableRows = notice ? Math.max(1, layout.trainRows - 1) : layout.trainRows;
  // Si no hay trenes, la fila del aviso ocupa una línea.
  const emptyRows = Math.max(0, tableRows - Math.max(1, visibleRows.length));
  const cell = (width: number, height: string, extra?: React.CSSProperties): React.CSSProperties => ({
    width: pct(width),
    height,
    display: "flex",
    alignItems: "center",
    overflow: "hidden",
    whiteSpace: "nowrap",
    boxSizing: "border-box",
    ...extra,
  });
  const UP = `${UPPER * 100}%`;
  const LO = `${LOWER * 100}%`;
  // Hora y estado comparten margen izquierdo → quedan alineados (como ADIF).
  const timePad = pct(C.time * 0.16);
  const isCercanias = (train: Train) => /cercan[ií]as/i.test(train.type_name || "");

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: bgColor,
      fontFamily: BOARD_FONT,
      fontWeight: 500,
      overflow: "hidden",
    }}>

      {/* ══════════ CABECERA — 1 línea; bloques alineados con las columnas ══════════ */}
      <header style={{
        backgroundColor: headerBg,
        color: headerColor,
        height: lineH,
        fontSize: lineH,
        display: "flex",
        flexShrink: 0,
        width: "100%",
      }}>
        {/* Bloque logo = ancho de la columna de hora */}
        <div style={cell(layout.header.logo, "100%", { justifyContent: "center" })}>
          {config?.logo_url && (
            <img
              src={config.logo_url}
              alt="Logo"
              style={{ width: "80%", maxHeight: "70%", objectFit: "contain" }}
              onError={(e) => handleImgError(e, config?.station_name || "Logo")}
            />
          )}
        </div>

        {/* Título: empieza exactamente donde empieza la columna de destino */}
        <div style={cell(layout.header.title, "100%", { fontSize: "66%" })}>
          <FitText minScale={0.3} style={{ lineHeight: 1, fontWeight: 700, paddingRight: "0.3em" }}>
            {t(mode === "departures" ? "departures" : "arrivals", lang)}
            <span style={{ fontWeight: 400, fontSize: "45%", margin: "0 0.35em 0 0.5em" }}>
              {t("station-of", lang)}
            </span>
            <span style={{ fontWeight: 500 }}>{boardStationName}</span>
          </FitText>
        </div>

        {/* Reloj + leyenda "Vía" (alineada sobre la columna de vía) */}
        <div style={{ width: pct(layout.header.clock), height: "100%", display: "flex", alignItems: "center" }}>
          <div style={{
            width: "100%",
            fontSize: "66%",
            fontWeight: 700,
            lineHeight: 1,
          }}>
            <FitText minScale={0.2} style={{ textAlign: "right", padding: "0 0.25em" }}>
              <Clock
                inline
                mode={config?.clockMode === "fake" ? "fake" : "real"}
                fakeTime={config?.clockFakeTime || "12:00:00"}
                fakeStepSeconds={Number(config?.clockFakeStepSeconds || 1)}
              />
            </FitText>
          </div>
        </div>
      </header>

      {/* ══════════ TABLA — N líneas visibles, resto con scroll ══════════ */}
      <div
        className="rb-scroll-hidden"
        style={{
          flexShrink: 0,
          height: `calc(${lineH} * ${tableRows})`,
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {visibleRows.map((train, i) => {
          const place = mode === "departures" ? train.destination : train.origin;
          const minutes = minutesUntil(train.expected_time);
          const isCancelled = train.status === "Cancelled";
          const isDelayed = train.expected_time !== train.scheduled_time;
          const isBoarding = train.status === "Boarding";
          const isLeaving = !isCancelled && (isBoarding || (minutes >= 0 && minutes <= 2));
          const padNum = train.number ? String(train.number).padStart(5, "0") : "00000";
          const showCountdown = !isCancelled && !isDelayed && minutes >= 0 && minutes <= 15;
          const hasStops = train.stops?.length > 0;
          const hasObservations = Boolean(train.observations?.trim());
          const dim = isCancelled ? 0.5 : 1;

          const platform = train.platform && train.platform !== "-" && train.platform !== "?" ? train.platform : "";
          // Vía "BUS": el servicio se hace por carretera (icono de autobús, como ADIF).
          const isBus = isBusPlatform(platform);
          const sector = train.sector && train.sector !== "-" ? train.sector : "";
          const platText = platform
            ? sector
              ? /^\d+$/.test(platform) && /^\d+$/.test(sector)
                ? `${platform}-${sector}`
                : `${platform}${sector}`
              : platform
            : "";

          const iconMode = train.icon_mode || (config?.showDestinationIcon !== false ? "destination" : "none");
          let placeIcon: string | undefined | null = null;
          if (iconMode === "custom") placeIcon = train.custom_icon_url;
          // Solo el icono de línea del tipo: si no tiene (p. ej. lo quitaste en el admin), no se muestra nada.
          else if (iconMode === "destination") placeIcon = train.type_destination_icon;
          else if (iconMode === "type") placeIcon = train.type_logo;
          else if (iconMode === "operator") placeIcon = train.operator_logo;

          return (
            <div
              key={train.id}
              style={{
                fontSize: lineH,
                height: lineH,
                width: "100%",
                display: "flex",
                flexWrap: "wrap",
                backgroundColor: i % 2 === 0 ? altBg : rowBg,
                overflow: "hidden",
                color: "white",
                lineHeight: 1,
              }}
            >
              {/* ═══ LÍNEA SUPERIOR — 60% ═══ */}

              {/* HORA */}
              <div style={cell(C.time, UP, { fontSize: "50%", paddingLeft: timePad, opacity: dim, fontVariantNumeric: "tabular-nums" })}>
                <Blink active={isLeaving} style={{
                  textDecoration: isCancelled ? "line-through" : "none",
                }}>
                  <Flap flapKey={showCountdown ? `cd-${minutes}-${lang}` : `t-${train.scheduled_time}`}>
                    {showCountdown
                      ? <>{Math.max(0, minutes)}<span style={{ fontSize: "50%", marginLeft: "0.15em" }}>{t("minute-short", lang)}</span></>
                      : train.scheduled_time}
                  </Flap>
                </Blink>
              </div>

              {/* DESTINO / ORIGEN */}
              <div style={cell(C.station, UP, { fontSize: "50%", gap: "0.3em", opacity: dim })}>
                {placeIcon && (
                  <img
                    src={fileUrl(placeIcon)!}
                    alt=""
                    style={{ height: "0.9em", width: "auto", flexShrink: 0, objectFit: "contain" }}
                    onError={(e) => handleImgError(e, train.destination || "Destino")}
                  />
                )}
                <span style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  textDecoration: isCancelled ? "line-through" : "none",
                }}>
                  {place}
                </span>
              </div>

              {/* MARGEN */}
              <div style={{ width: pct(C.margin), height: UP }} />

              {/* PRODUCTO (logo) — alineado a la derecha, junto al número */}
              <div style={cell(C.product, UP, { fontSize: "30%", justifyContent: "flex-end" })}>
                {/* Cercanías: solo su logo de producto si lo tiene; sin logo no se pone nada en su lugar. */}
                {(train.type_logo || !isCercanias(train)) && (
                  train.type_logo ? (
                    <img
                      src={fileUrl(train.type_logo)!}
                      alt={train.type_code || ""}
                      style={{ height: `${PRODUCT_LOGO_HEIGHT_EM}em`, maxWidth: "94%", width: "auto", objectFit: "contain", borderRadius: "0.25em" }}
                      onError={(e) => handleImgError(e, train.type_code || train.type_name || "Tren")}
                    />
                  ) : train.type_code ? (
                    <TrainTypeBadge code={train.type_code} color={train.type_color} />
                  ) : train.operator_logo ? (
                    <img
                      src={fileUrl(train.operator_logo)!}
                      alt={train.operator_name || ""}
                      style={{ height: `${PRODUCT_LOGO_HEIGHT_EM}em`, maxWidth: "94%", width: "auto", objectFit: "contain", borderRadius: "0.25em" }}
                      onError={(e) => handleImgError(e, train.operator_name || "Logo")}
                    />
                  ) : train.operator_name ? (
                    <span style={{ textTransform: "uppercase", fontWeight: 700 }}>{train.operator_name}</span>
                  ) : null
                )}
              </div>

              {/* NÚMERO */}
              <div style={cell(C.number, UP, { fontSize: "30%", justifyContent: "center", opacity: dim, fontVariantNumeric: "tabular-nums" })}>
                {padNum}
              </div>

              {/* VÍA */}
              <div style={cell(C.platform, UP, { fontSize: "50%", justifyContent: "center" })}>
                {isBus ? (
                  <Flap flapKey="bus">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.15em", fontSize: "70%" }}>
                      <Bus aria-hidden="true" style={{ width: "1.2em", height: "1.2em" }} strokeWidth={1.75} />
                      BUS
                    </span>
                  </Flap>
                ) : (
                  <Flap flapKey={platText}>{platText}</Flap>
                )}
              </div>

              {/* ═══ LÍNEA INFERIOR — 40%, letra 32% ═══ */}

              {/* ESTADO (bajo la hora) */}
              <div style={cell(C.time, LO, { fontSize: "32%", paddingLeft: timePad, fontVariantNumeric: "tabular-nums" })}>
                {isDelayed && !isCancelled && (
                  <Flap flapKey={train.expected_time} style={{ color: "#5FE0AF" }}>
                    {train.expected_time}
                  </Flap>
                )}
                {isCancelled && (
                  <ScrollText key={`can-${lang}`} text={t("cancelled", lang)} color="#FF8557" fontSize="100%" holdMs={2000} restMs={1500} />
                )}
              </div>

              {/* PARADAS (bajo el destino) */}
              <div style={cell(C.station, LO, { fontSize: "32%", opacity: dim })}>
                {hasStops && (
                  <ScrollText text={train.stops.join(" · ")} color="#ffffff" fontSize="100%" />
                )}
              </div>

              {/* MARGEN */}
              <div style={{ width: pct(C.margin), height: LO }} />

              {/* INFORMACIÓN (bajo producto + número + vía) */}
              <div style={cell(C.info, LO, { fontSize: "32%", gap: "0.4em" })}>
                {hasObservations ? (
                  <ScrollText text={train.observations!} color="#5FE0AF" fontSize="100%" />
                ) : isBus ? (
                  <ScrollText key={`bus-${lang}`} text={t("bus-route", lang)} color="#5FE0AF" fontSize="100%" />
                ) : null}
              </div>
            </div>
          );
        })}

        {visibleRows.length === 0 && (
          <div
            role="status"
            style={{
              height: lineH,
              fontSize: lineH,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: altBg,
              color: "#ffffff",
            }}
          >
            <span style={{ fontSize: "32%", opacity: 0.85 }}>{t("no-trains", lang)}</span>
          </div>
        )}

        {/* Filas vacías: mantienen el rayado y la altura fija de la tabla */}
        {Array.from({ length: emptyRows }, (_, k) => {
          const i = visibleRows.length + k;
          return (
            <div
              key={`empty-${k}`}
              style={{ height: lineH, backgroundColor: i % 2 === 0 ? altBg : rowBg }}
            />
          );
        })}
      </div>

      {/* ══════════ AVISO (franja "i", una línea del panel) ══════════ */}
      {notice && (
        <section
          role="status"
          aria-label="Aviso"
          lang={notice.lang}
          style={{
            flexShrink: 0,
            height: lineH,
            fontSize: lineH,
            display: "flex",
            alignItems: "center",
            backgroundColor: "#86DDB2",
            color: headerColor,
            overflow: "hidden",
          }}
        >
          <div aria-hidden="true" style={{ width: pct(C.time * 0.75), display: "flex", justifyContent: "center", fontSize: "70%", fontWeight: 900, fontFamily: "Georgia, 'Times New Roman', serif", lineHeight: 1 }}>
            i
          </div>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: "0.04em", paddingRight: "1%" }}>
            <div style={{ fontSize: "40%", fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.1 }}>
              {noticeTitle}
            </div>
            {noticeBody && (
              <div style={{ fontSize: "36%", fontWeight: 600, height: "1.2em", lineHeight: 1.2 }}>
                <ScrollText key={`notice-${notice.lang}`} text={noticeBody} color={headerColor} fontSize="100%" />
              </div>
            )}
          </div>
        </section>
      )}

      {/* ══════════ PIE (rótulo deslizante) ══════════ */}
      <footer style={{
        flex: 1,
        position: "relative",
        backgroundColor: "rgba(0,0,0,0.35)",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
      }}>
        <div
          className="animate-marquee-full"
          style={{
            whiteSpace: "nowrap",
            color: "#3d5a80",
            fontSize: "clamp(1rem, 2.2dvh, 2rem)",
            textTransform: "uppercase",
            letterSpacing: "0.2em",
            fontWeight: 700,
          }}
        >
          <span>
            {config?.footerText ||
              `${t("welcome", lang)} ${boardStationName} · ${t("ticket", lang)} · ${t("tracks", lang)} · ${t("wifi", lang)} · ${t("event", lang)}`}
          </span>
        </div>
              {staleSince && (
          <div
            role="status"
            style={{
              position: "absolute",
              right: "0.75rem",
              top: "50%",
              transform: "translateY(-50%)",
              padding: "0.15em 0.6em",
              borderRadius: "0.4em",
              backgroundColor: "#FF8557",
              color: "#102341",
              fontWeight: 700,
              fontSize: "clamp(0.8rem, 1.8dvh, 1.4rem)",
              whiteSpace: "nowrap",
            }}
          >
            {t("offline", lang)} {String(staleSince.getHours()).padStart(2, "0")}:{String(staleSince.getMinutes()).padStart(2, "0")}
          </div>
        )}
      </footer>
    </div>
  );
}
