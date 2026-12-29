/**
 * Datos de un panel de salidas/llegadas: configuración del display, trenes
 * ordenados como los paneles de ADIF, idioma en pantalla (rota cada 5 s si hay
 * varios) y estado de la conexión. Lo comparten todos los estilos de display
 * (Display.tsx, DisplayLed.tsx…), que solo cambian cómo se dibuja.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { api, connectWS, type Config, type Train } from "../lib/api";
import type { Language } from "../lib/i18n";
import { resolveDisplayLanguage, sameStation } from "../lib/tts";
import { departureOrderKey } from "../lib/boardOrder";
import { setDisplayClock } from "../lib/simClock";

const SUPPORTED_LANGUAGES = new Set<string>(["es", "ca", "va", "en", "fr", "eu", "gl"]);

export function resolveDisplayLanguages(config: Config | null): Language[] {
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

export function parseStopsText(stopsText?: string | null) {
  return String(stopsText || "")
    .split(/[·|;/\n]+/g)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function useBoardData(stationIdParam?: string) {
  const [config, setConfig] = useState<Config | null>(null);
  const [trains, setTrains] = useState<Train[]>([]);
  const [boardStationName, setBoardStationName] = useState<string>("—");
  const [boardMode, setBoardMode] = useState<"departures" | "arrivals" | "mixed">("departures");
  const [loading, setLoading] = useState(true);
  // La dirección pide una pantalla que no existe: se dice, en vez de enseñar otra o reintentar sin explicación.
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Hora de los últimos datos buenos cuando la conexión falla (se siguen mostrando).
  const [staleSince, setStaleSince] = useState<Date | null>(null);
  const hasDataRef = useRef(false);
  const [, setTick] = useState(0);
  const [langIndex, setLangIndex] = useState(0);

  const refresh = async () => {
    try {
      const [c, st, p] = await Promise.all([api.getConfig(), api.listStations(), api.listPlaces()]);

      // Respect displayMode: "single" ignores URL param, "multiple" uses it
      const displayMode = c?.displayMode || "multiple";
      // Identificador público del display: su UUID (las lecturas públicas no usan ids numéricos).
      let stationId = "";
      if (displayMode === "single") {
        // Single mode: always use the configured station (ignore URL param)
        if (c?.station_name && st?.length) {
          const found = st.find(s => s.name.includes(c.station_name) || c.station_name.includes(s.name));
          if (found?.uuid) stationId = found.uuid;
        } else if (st?.length) {
          stationId = st[0].uuid ?? "";
        }
      } else {
        // Multiple mode: use URL param, fall back to config or first station
        const ref = String(stationIdParam ?? "");
        const missing = Boolean(ref) && !st.some((s) => s.uuid === ref);
        setNotFound(missing);
        if (missing) {
          setLoading(false);
          return;
        }
        if (ref && st.some((s) => s.uuid === ref)) {
          stationId = ref;
        } else if (c?.station_name && st?.length) {
          const found = st.find(s => s.name.includes(c.station_name) || c.station_name.includes(s.name));
          if (found?.uuid) stationId = found.uuid;
        } else if (st?.length) {
          stationId = st[0].uuid ?? "";
        }
      }

      let stationConfig = c;
      try {
        stationConfig = await api.getStationDisplayConfig(stationId);
      } catch {
        stationConfig = c;
      }
      setDisplayClock(stationConfig);
      setConfig(stationConfig);

      // Get board data already normalized by backend
      const configured = stationConfig?.mode || c?.mode || "departures";
      // Alternar: se piden todos los trenes y el panel enseña salidas o llegadas por turnos.
      const mode = configured === "alternate" ? "mixed" : configured;
      try {
        const boardData = await api.getStationBoard(stationId, mode as "departures" | "arrivals");
        const normalizedRows: Train[] = (boardData.rows || []).map((row: any, idx: number) => ({
          id: Number(row.stopId || row.trainId || row.serviceId || idx + 1),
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
          from_places: row.fromPlaces || "",
          short_train: !!row.shortTrain,
          accessible: !!row.accessible,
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

  // «Alternar salidas y llegadas»: cada alternateSeconds (30 s por defecto) cambia la vista.
  const alternate = config?.mode === "alternate";
  const alternateMs = Math.max(5, Number(config?.alternateSeconds) || 30) * 1000;
  const [showArrivals, setShowArrivals] = useState(false);
  useEffect(() => {
    if (!alternate) return;
    setShowArrivals(false);
    const id = setInterval(() => setShowArrivals((prev) => !prev), alternateMs);
    return () => clearInterval(id);
  }, [alternate, alternateMs]);

  const mode: "departures" | "arrivals" | "mixed" = alternate
    ? showArrivals ? "arrivals" : "departures"
    : boardMode || (config?.mode as "departures" | "arrivals") || "departures";
  /** Modo para la megafonía: alternando, todos los trenes como en el modo mixto. */
  const announceMode: "departures" | "arrivals" | "mixed" = alternate ? "mixed" : mode;
  const lang = hasMultipleLanguages
    ? displayLanguages[langIndex] || displayLanguages[0]
    : (resolveDisplayLanguage(config) as Language);
  const allRows = useMemo(() => [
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
  // Alternando: en salidas no van los trenes que terminan aquí; en llegadas, los que salen de aquí.
  const rows = useMemo(
    () => (alternate
      ? allRows.filter((tr) => !sameStation(showArrivals ? tr.origin : tr.destination, boardStationName))
      : allRows),
    [allRows, alternate, showArrivals, boardStationName],
  );

  return { config, rows, allRows, boardStationName, mode, announceMode, lang, displayLanguages, loading, error, staleSince, notFound };
}

export type BoardData = ReturnType<typeof useBoardData>;
