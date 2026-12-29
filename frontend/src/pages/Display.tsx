import { useEffect, useMemo, useState } from "react";
import { fileUrl, type Config, type Train } from "../lib/api";
import { useParams, useSearchParams } from "react-router-dom";
import Clock from "../components/Clock";
import BoardLoader from "../components/BoardLoader";
import { t } from "../lib/i18n";
import { handleImgError } from "../lib/svgPlaceholder";
import Marquee from "../components/board/Marquee";
import Blink from "../components/board/Blink";
import Flap from "../components/board/Flap";
import FitText from "../components/board/FitText";
import { computeBoardLayout, pct, UPPER, LOWER } from "../lib/boardLayout";
import { activeNotices } from "../lib/notices";
import { useBoardData, type BoardData } from "../hooks/useBoardData";
import BoardNotFound from "../components/board/BoardNotFound";
import { LedBoard } from "./DisplayLed";
import { PlatformVistaBoard } from "./DisplayPlatformVista";
import { SolariCercaniasBoard } from "./DisplaySolari";
import { SolariLargoBoard } from "./DisplaySolariLargo";
import { AdifLedBoard } from "./DisplayAdifLed";
import { AveLedBoard } from "./DisplayAveLed";
import { isPageModel, PageIbericaBoard } from "./DisplayPageIberica";
import { AesysBoard } from "./DisplayAesys";
import { AdifAndenBoard } from "./DisplayAdifAnden";
import { AdifTftBoard } from "./DisplayAdifTft";
import { MetrovalenciaBoard } from "./DisplayMetrovalencia";
import { ScreenBoard, SCREEN_TYPES, type ScreenType } from "./DisplayScreens";
import { isBusPlatform } from "../lib/trainOptions";
import { Bus } from "lucide-react";
import MegafoniaLayer from "../components/MegafoniaLayer";
import { productLabel } from "../lib/productNames";
import { displayNow } from "../lib/simClock";


if (!document.getElementById("board-fonts")) {
  const link = document.createElement("link");
  link.id = "board-fonts";
  link.rel = "stylesheet";
  link.href = "/fonts/fonts.css";
  document.head.appendChild(link);
}

function minutesUntil(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const now = displayNow();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = Math.round((target.getTime() - now.getTime()) / 60000);
  if (diff < -60) diff += 24 * 60;
  return diff;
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
  const fontSize = label.length > 12 ? 22 : label.length > 7 ? 30 : label.length > 5 ? 36 : 44;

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

/** Panel público: carga los datos una vez y los dibuja con el tipo de panel configurado. */
export default function Display() {
  const { stationId: stationIdParam } = useParams<{ stationId?: string }>();
  const data = useBoardData(stationIdParam);
  const [search] = useSearchParams();
  if (data.notFound) return <BoardNotFound />;
  return (
    <>
      <DisplayBoard data={data} search={search} />
      <MegafoniaLayer data={data} />
    </>
  );
}

function DisplayBoard({ data, search }: { data: BoardData; search: URLSearchParams }) {
  // ?style=led|platform|… permite previsualizar un tipo sin cambiar la configuración
  const style = (search.get("style") || data.config?.displayStyle) as Config["displayStyle"];
  if (style === "led") return <LedBoard data={data} />;
  if (style === "solari_cercanias") return <SolariCercaniasBoard data={data} word={search.get("tren")} rows={search.get("filas")} />;
  if (style === "solari_largo") return <SolariLargoBoard data={data} cards={search.get("tren")} rows={search.get("filas")} />;
  if (style === "adif_led") return <AdifLedBoard data={data} color={search.get("color")} lang={search.get("lengua")} />;
  if (style === "ave_led") return <AveLedBoard data={data} face={search.get("cara")} lang={search.get("lengua")} />;
  if (isPageModel(style)) return <PageIbericaBoard data={data} model={style} platform={search.get("via")} />;
  if (style === "adif_tft") return <AdifTftBoard data={data} model={search.get("modelo")} lang={search.get("lengua")} />;
  if (style === "adif_anden")
    return <AdifAndenBoard data={data} model={search.get("modelo")} platform={search.get("via")} lang={search.get("lengua")} />;
  if (style === "aesys") return <AesysBoard data={data} platform={search.get("via")} />;
  if (style === "metrovalencia") return <MetrovalenciaBoard data={data} type={search.get("tipo")} />;
  // ?platform=11 fija la vía sin tocar la configuración
  if (style === "platform_vista") return <PlatformVistaBoard data={data} platform={search.get("platform")} />;
  if (style && SCREEN_TYPES.includes(style as ScreenType)) {
    if (data.loading && !data.config) return <BoardLoader />;
    return <ScreenBoard data={data} type={style as ScreenType} />;
  }
  return <TftBoard data={data} />;
}

/** Paletas de las pantallas ADIF actuales: salidas y llegadas (invertida). */
const ADIF_DEPARTURES = {
  headerBg: "#BFEFD5", headerText: "#102341", altBg: "#102341", rowBg: "#1A3254",
  rowText: "#ffffff", status: "#5FE0AF", cancelled: "#FF8557",
};
const ADIF_ARRIVALS: typeof ADIF_DEPARTURES = {
  headerBg: "#102341", headerText: "#ffffff", altBg: "#BFEFD5", rowBg: "#ACDAC6",
  rowText: "#102341", status: "#4358E0", cancelled: "#521625",
};

/** Estilo ADIF actual (pantalla TFT). */
function TftBoard({ data }: { data: BoardData }) {
  const { config, rows, boardStationName, mode, lang, displayLanguages, loading, error, staleSince } = data;

  // Llegadas: paleta invertida de las pantallas ADIF (cabecera azul marino, filas
  // verde menta y texto azul). Los colores que se hayan personalizado se respetan;
  // los que siguen en el valor de salidas pasan a su equivalente de llegadas.
  const palette = mode === "arrivals" ? ADIF_ARRIVALS : ADIF_DEPARTURES;
  const pick = (value: unknown, key: keyof typeof ADIF_DEPARTURES) => {
    const v = String(value || "").trim();
    return !v || v.toUpperCase() === ADIF_DEPARTURES[key].toUpperCase() ? palette[key] : v;
  };
  const bgColor = (config?.bgColor as string) || "#050a14";
  const headerBg = pick(config?.headerBgColor, "headerBg");
  const headerColor = pick(config?.headerTextColor, "headerText");
  const rowBg = pick(config?.rowBgColor, "rowBg");
  const altBg = pick(config?.altBgColor, "altBg");
  const { rowText, status, cancelled } = palette;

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
          const isBoarding = train.status === "Boarding" || train.status === "ImminentDeparture";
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
                color: rowText,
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
                    <TrainTypeBadge code={productLabel(train.type_code, train.type_name)} color={train.type_color} />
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
                  <Flap flapKey={train.expected_time} style={{ color: status }}>
                    {train.expected_time}
                  </Flap>
                )}
                {isCancelled && (
                  <ScrollText key={`can-${lang}`} text={t("cancelled", lang)} color={cancelled} fontSize="100%" holdMs={2000} restMs={1500} />
                )}
              </div>

              {/* PARADAS (bajo el destino) */}
              <div style={cell(C.station, LO, { fontSize: "32%", opacity: dim })}>
                {hasStops && (
                  <ScrollText text={train.stops.join(" · ")} color={rowText} fontSize="100%" />
                )}
              </div>

              {/* MARGEN */}
              <div style={{ width: pct(C.margin), height: LO }} />

              {/* INFORMACIÓN (bajo producto + número + vía) */}
              <div style={cell(C.info, LO, { fontSize: "32%", gap: "0.4em" })}>
                {hasObservations ? (
                  <ScrollText text={train.observations!} color={status} fontSize="100%" />
                ) : isBus ? (
                  <ScrollText key={`bus-${lang}`} text={t("bus-route", lang)} color={status} fontSize="100%" />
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
              color: rowText,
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
