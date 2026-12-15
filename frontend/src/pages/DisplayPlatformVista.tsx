/**
 * Monitor de vía al estilo de los paneles de andén actuales de ADIF: un solo
 * tren a pantalla completa —hora programada enorme, hora estimada en verde,
 * icono de línea + destino, logo de producto y número— y debajo su recorrido
 * vertical (hora · punto sobre la línea del color del tren · estación), que
 * baja solo cuando no cabe: espera, se desplaza despacio, se queda quieto al
 * final, se desvanece y vuelve a empezar. Vía y puntos llevan el color del
 * tren con un fino contorno blanco.
 *
 * Código propio: solo se reproduce la composición, sin hojas de estilo,
 * tipografías ni logotipos de ADIF.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fileUrl, type Train } from "../lib/api";
import { normalizeStops, type TrainStop } from "../lib/trainStops";
import { handleImgError } from "../lib/svgPlaceholder";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import Flap from "../components/board/Flap";
import { productLabel } from "../lib/productNames";

const BG = "#102341";
const MINT = "#5FE0AF";
const FONT = "'Inter', system-ui, sans-serif";

/**
 * Ciclo del recorrido, medido en una grabación del panel real: espera 3 s,
 * baja ~media fila por segundo, se queda quieto ~3 s al final, se funde en
 * ~1 s y reaparece arriba de golpe.
 */
export const SCROLL = { startDelay: 3000, holdEnd: 3000, fade: 1000, vhPerSec: 5.3 };
const ROW_VH = 10.6;
/** Contorno blanco de la vía y los puntos del recorrido. */
const OUTLINE = "0.4vh";

const hhmm = (time?: string | null) => (time ? String(time).slice(0, 5) : "");

/** Vía real: "-", "—" o vacío = sin asignar. */
function platformOf(train: Pick<Train, "platform">): string {
  const p = String(train.platform ?? "").trim();
  return p === "-" || p === "—" || p === "–" ? "" : p;
}

/**
 * Tren que muestra el monitor: el primero de la vía configurada que aún no ha
 * salido ni está cancelado. Sin vía configurada, la próxima salida.
 */
/**
 * Paradas con hora opcional. Además de {station, time}, admite textos
 * "22:25 Tarragona" o "Tarragona 22:25" (o "Tarragona (22:25)").
 */
export function journeyStops(raw: unknown): TrainStop[] {
  return normalizeStops(raw).map((stop) => {
    if (stop.time) return stop;
    const lead = stop.station.match(/^(\d{1,2}[:.]\d{2})\s+(.+)$/);
    if (lead) return { station: lead[2].trim(), time: lead[1].replace(".", ":").padStart(5, "0") };
    const tail = stop.station.match(/^(.+?)\s*\(?(\d{1,2}[:.]\d{2})\)?$/);
    if (tail) return { station: tail[1].trim(), time: tail[2].replace(".", ":").padStart(5, "0") };
    return stop;
  });
}

/** El recorrido acaba siempre en el destino; se añade si falta. */
export function withTerminus(stops: TrainStop[], destination?: string | null): TrainStop[] {
  const dest = String(destination ?? "").trim();
  if (!dest || dest === "—") return stops;
  const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (stops.length && norm(stops[stops.length - 1].station) === norm(dest)) return stops;
  return [...stops, { station: dest }];
}

export function pickPlatformTrain(rows: Train[], platform?: string | null): Train | null {
  const wanted = String(platform ?? "").trim().toLowerCase();
  const live = rows.filter((r) => r.status !== "Departed" && r.status !== "Cancelled");
  const pool = wanted ? live.filter((r) => platformOf(r).toLowerCase() === wanted) : live;
  return pool[0] ?? null;
}

/** Ciclo espera → baja → pausa → fundido → vuelta arriba. */
function useJourneyScroll(distance: number) {
  const [phase, setPhase] = useState<"wait" | "scroll" | "hold" | "fade">("wait");
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    setPhase("wait");
    setOffset(0);
  }, [distance]);
  useEffect(() => {
    if (distance <= 0) return;
    if (phase === "scroll") {
      // Desplazamiento a velocidad constante, fotograma a fotograma
      let raf = 0;
      const t0 = performance.now();
      const step = (now: number) => {
        const y = Math.min(distance, ((now - t0) / 1000) * (SCROLL.vhPerSec * window.innerHeight) / 100);
        setOffset(y);
        if (y >= distance) setPhase("hold");
        else raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }
    const next = { wait: ["scroll", SCROLL.startDelay], hold: ["fade", SCROLL.holdEnd], fade: ["wait", SCROLL.fade] } as const;
    const [to, ms] = next[phase];
    const id = window.setTimeout(() => {
      if (to === "wait") setOffset(0);
      setPhase(to);
    }, ms);
    return () => window.clearTimeout(id);
  }, [phase, distance]);
  return {
    transform: `translateY(${-offset}px)`,
    transition: "none",
    opacity: phase === "fade" ? 0 : 1,
    // se funde al salir; al volver arriba aparece de golpe
    opacityTransition: phase === "fade" ? `opacity ${SCROLL.fade}ms ease` : "none",
  };
}

function Journey({ stops, color }: { stops: TrainStop[]; color: string }) {
  const viewRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const view = viewRef.current;
      const list = listRef.current;
      if (!view || !list) return;
      setDistance(Math.max(0, Math.round(list.scrollHeight - view.clientHeight)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (viewRef.current) ro.observe(viewRef.current);
    if (listRef.current) ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [stops]);

  const motion = useJourneyScroll(distance);
  const hasTimes = stops.some((s) => s.time);

  return (
    <div ref={viewRef} style={{ flex: 1, minHeight: 0, overflow: "hidden", position: "relative" }}>
      <div style={{ opacity: motion.opacity, transition: motion.opacityTransition }}>
        <div
          ref={listRef}
          style={{ transform: motion.transform, transition: motion.transition, willChange: "transform" }}
        >
          {stops.map((stop, i) => {
            const last = i === stops.length - 1;
            return (
              <div key={`${stop.station}-${i}`} style={{ display: "flex", alignItems: "center", height: `${ROW_VH}vh` }}>
                {hasTimes && (
                  <div style={{ width: "14.5vw", paddingRight: "2.2vw", textAlign: "right", fontSize: "6.2vh", fontWeight: 600, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                    {hhmm(stop.time)}
                  </div>
                )}
                <div style={{ position: "relative", width: "5.4vh", height: "100%", flexShrink: 0, marginLeft: hasTimes ? 0 : "2.2vw" }}>
                  {/* tramo de vía hasta la parada anterior y la siguiente */}
                  <span style={{ position: "absolute", left: "50%", width: "1.8vh", marginLeft: "-0.9vh", top: 0, bottom: last ? "50%" : 0, boxSizing: "border-box", background: color, borderLeft: `${OUTLINE} solid #fff`, borderRight: `${OUTLINE} solid #fff` }} />
                  {/* punto del color de la línea con un fino contorno blanco, también en el destino */}
                  <span style={{ position: "absolute", left: "50%", top: "50%", width: "5.4vh", height: "5.4vh", margin: "-2.7vh 0 0 -2.7vh", borderRadius: "50%", boxSizing: "border-box", background: color, border: `${OUTLINE} solid #fff` }} />
                </div>
                <div style={{ paddingLeft: "3.4vw", fontSize: "6.6vh", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {stop.station}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function LineBadge({ train }: { train: Train }) {
  if (train.type_destination_icon) {
    return (
      <img
        src={fileUrl(train.type_destination_icon)!}
        alt=""
        style={{ height: "12.4vh", width: "auto", objectFit: "contain", flexShrink: 0 }}
        onError={(e) => handleImgError(e, train.type_code || "")}
      />
    );
  }
  return null;
}

function ProductBox({ train }: { train: Train }) {
  const logo = train.type_logo || train.operator_logo;
  if (!logo && !train.type_code) return null;
  return (
    <div style={{ background: "#fff", borderRadius: "1.1vh", height: "9.6vh", padding: "0.6vh 1.2vh", display: "flex", alignItems: "center", boxSizing: "border-box" }}>
      {logo ? (
        <img
          src={fileUrl(logo)!}
          alt={train.type_name || train.operator_name || ""}
          style={{ height: "100%", width: "auto", maxWidth: "24vw", objectFit: "contain" }}
          onError={(e) => handleImgError(e, train.type_code || train.type_name || "Tren")}
        />
      ) : (
        <span style={{ color: train.type_color || BG, fontWeight: 800, fontSize: "6vh" }}>{productLabel(train.type_code, train.type_name)}</span>
      )}
    </div>
  );
}

export function PlatformVistaBoard({ data, platform }: { data: BoardData; platform?: string | null }) {
  const { config, rows, loading } = data;
  const wanted = platform ?? config?.screenPlatform ?? "";
  const train = useMemo(() => pickPlatformTrain(rows, wanted), [rows, wanted]);
  const stops = useMemo(() => (train ? withTerminus(journeyStops(train.stops), train.destination) : []), [train]);

  if (loading && !config) return <BoardLoader />;

  const shell: React.CSSProperties = {
    height: "100dvh",
    width: "100vw",
    overflow: "hidden",
    background: BG,
    color: "#fff",
    fontFamily: FONT,
    display: "flex",
    flexDirection: "column",
    lineHeight: 1,
    boxSizing: "border-box",
    padding: "1.4vh 1.6vw 0",
  };

  if (!train) {
    return (
      <div style={{ ...shell, alignItems: "center", justifyContent: "center", gap: "3vh" }}>
        {platformOf({ platform: wanted }) && (
          <div style={{ fontSize: "22vh", fontWeight: 700 }}>{wanted}</div>
        )}
        <div style={{ fontSize: "4vh", color: MINT }}>{data.boardStationName}</div>
      </div>
    );
  }

  const scheduled = hhmm(train.scheduled_time);
  const expected = hhmm(train.expected_time);
  const late = expected && expected !== scheduled;
  const number = train.number ? String(train.number).padStart(5, "0") : "";
  const lineColor = train.type_color || "#A6243A";
  const destinations = [train.destination, (train as any).destination2].filter(Boolean) as string[];

  return (
    <div style={shell}>
      {/* Cabecera del tren */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "2.4vw" }}>
          <span style={{ fontSize: "13.6vh", fontWeight: 600, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>{scheduled}</span>
          {late && <span style={{ fontSize: "8.4vh", fontWeight: 600, color: MINT, fontVariantNumeric: "tabular-nums" }}>{expected}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "2vw", paddingTop: "1vh" }}>
          <ProductBox train={train} />
          {number && <span style={{ fontSize: "8vh", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{number}</span>}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "1.6vw", height: "15.6vh", flexShrink: 0, overflow: "hidden" }}>
        <LineBadge train={train} />
        <DestinationFlap destinations={destinations} />
      </div>

      {/* Recorrido */}
      {stops.length > 0 ? (
        <Journey stops={stops} color={lineColor} />
      ) : (
        <div style={{ flex: 1 }} />
      )}

      {train.observations?.trim() && (
        <div style={{ flexShrink: 0, color: MINT, fontSize: "4.4vh", padding: "1.2vh 0 1.6vh", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {train.observations}
        </div>
      )}
    </div>
  );
}

/** El destino alterna con un giro vertical si hay segundo destino. */
function DestinationFlap({ destinations }: { destinations: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (destinations.length < 2) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % destinations.length), 6000);
    return () => window.clearInterval(id);
  }, [destinations.join("|")]);
  const text = destinations[i] || "";
  return (
    <div style={{ fontSize: "13.4vh", lineHeight: 1.16, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, letterSpacing: "-0.01em" }}>
      <Flap flapKey={text}>{text}</Flap>
    </div>
  );
}
