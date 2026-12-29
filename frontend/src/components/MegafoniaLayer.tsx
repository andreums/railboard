import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Volume2, VolumeX } from "lucide-react";
import type { BoardData } from "../hooks/useBoardData";
import { loadOfflineVoices } from "../lib/offlineVoices";
import type { Train } from "../lib/api";
import { announcementFor, announcementKey, minutesUntil, snapOf, timedAnnouncementFor, type TrainSnap } from "../lib/autoAnnounce";
import { announceTrain, announcementAudioUrl, displayJingle, getAnnouncementTemplate, playJingle, getVoiceURIForLanguage, loadVoiceSettings, placeholdersToAsk, resolveDisplayLanguage, sameStation, speak, stopSpeaking, type AnnouncementType } from "../lib/tts";

import { ambientMessages, ambientText, nextAmbientDelayMs, normalizeMinutes, pickAmbient, type AmbientScope } from "../lib/ambientAnnouncements";
import { displayNowMs } from "../lib/simClock";

const LAST_DISPLAY_KEY = "rb-last-display";
const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);

/** ¿Deja el navegador reproducir voz sin un gesto del usuario? (las PWA instaladas suelen poder). */
function probeAutoplay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve(false);
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    const done = setTimeout(() => resolve(true), 1500);
    u.onend = () => { clearTimeout(done); resolve(true); };
    u.onerror = (e) => { clearTimeout(done); resolve((e as SpeechSynthesisErrorEvent).error !== "not-allowed"); };
    window.speechSynthesis.speak(u);
  });
}

/**
 * Megafonía automática de un display: detecta cambios en los trenes (embarque, retraso, cancelación,
 * cambio de andén) y los anuncia en cola con las plantillas y voces del display.
 * Se activa con ?megafonia=1. Requiere que la pestaña esté abierta: un service worker no puede reproducir audio.
 */
export default function MegafoniaLayer({ data }: { data: BoardData }) {
  const [search] = useSearchParams();
  // Lo decide la configuración del display; ?megafonia=1 / ?megafonia=0 lo fuerzan para pruebas.
  const param = search.get("megafonia");
  const enabled = param === "1" ? true : param === "0" ? false : data.config?.autoAnnounce === true;
  const events = data.config?.autoAnnounceEvents ?? ["pre_departure", "ready_to_depart", "imminent_departure", "arriving", "delay", "cancelled", "platform_change"];
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const [unlocked, setUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const prev = useRef<Map<number, TrainSnap>>(new Map());
  const done = useRef<Set<string>>(new Set());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const dataRef = useRef(data);
  dataRef.current = data;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Voces del servidor: hace falta su revisión para no oír un perfil antiguo tras editarlo.
  useEffect(() => {
    if (!enabled) return;
    void loadOfflineVoices();
    const timer = window.setInterval(() => void loadOfflineVoices(), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  // Recuerda este display para que la PWA instalada arranque directamente en él.
  useEffect(() => {
    if (enabled) localStorage.setItem(LAST_DISPLAY_KEY, window.location.pathname + window.location.search);
  }, [enabled]);

  // En una PWA instalada se intenta sin pedir un toque; si el navegador lo impide, aparece el botón.
  useEffect(() => {
    if (!enabled) return;
    if (isStandalone()) probeAutoplay().then((ok) => ok && setUnlocked(true));
  }, [enabled]);

  // Avisos generales aleatorios de estación y andén, cada X minutos aproximadamente (±30 %).
  // Van por la misma cola que los trenes: nunca pisan un anuncio en curso.
  const randomOn = data.config?.randomAnnounce === true;
  const randomMinutes = normalizeMinutes(data.config?.randomAnnounceMinutes);
  const randomScopes = (data.config?.randomAnnounceScopes ?? ["platform", "station"]) as AmbientScope[];
  const randomScopesKey = randomScopes.join(",");
  const lastAmbient = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || !randomOn || !unlocked) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!mutedRef.current) {
          const msg = pickAmbient(
            randomScopesKey ? (randomScopesKey.split(",") as AmbientScope[]) : [],
            lastAmbient.current,
            Math.random,
            ambientMessages(dataRef.current.config?.randomAnnounceTexts),
          );
          if (msg) {
            lastAmbient.current = msg.id;
            queue.current = queue.current.then(async () => {
              const { config, displayLanguages } = dataRef.current;
              const langs = displayLanguages.length > 0 ? displayLanguages : [resolveDisplayLanguage(config as any)];
              // Solo los idiomas en que el aviso tiene texto (un aviso propio puede no estar traducido).
              const spoken = langs.map((lang) => resolveDisplayLanguage(config as any, lang)).filter((l) => ambientText(msg, l));
              if (spoken.length === 0) return;
              // Jingle de los avisos generales (una vez, antes del primer idioma)
              const jingle = displayJingle(config as any, "general");
              if (jingle) await playJingle(jingle, loadVoiceSettings(config as any).volume ?? 1);
              for (const l of spoken) {
                const vs = { ...loadVoiceSettings(config as any), voiceURI: getVoiceURIForLanguage(config as any, l) };
                await new Promise<void>((resolve) => {
                  const h = speak(ambientText(msg, l), vs, l);
                  h.onend = () => resolve();
                  h.onerror = () => resolve();
                });
              }
            }).catch(() => {});
          }
        }
        schedule();
      }, nextAmbientDelayMs(randomMinutes));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [enabled, randomOn, unlocked, randomMinutes, randomScopesKey]);

  // Mantiene la pantalla encendida mientras la megafonía está activa.
  useEffect(() => {
    if (!enabled || !unlocked || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const acquire = () => (navigator as any).wakeLock.request("screen").then((l: typeof lock) => { lock = l; }).catch(() => {});
    acquire();
    const onVisible = () => { if (document.visibilityState === "visible") acquire(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); lock?.release().catch(() => {}); };
  }, [enabled, unlocked]);

  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const prevMinutes = useRef<Map<number, number>>(new Map());

  /** Encola un anuncio (una vez por clave) en cada idioma del display. */
  const enqueue = (tr: Train, type: AnnouncementType, key: string) => {
    if (done.current.has(key)) return;
    done.current.add(key);
    queue.current = queue.current.then(async () => {
      const { config, displayLanguages } = dataRef.current;
      const langs = displayLanguages.length > 0 ? displayLanguages : [resolveDisplayLanguage(config as any)];
      let jinglePlayed = false; // el jingle suena solo antes del primer idioma que se diga de verdad
      for (const lang of langs) {
        // Sin paradas conocidas, el anuncio de 5 min usa la plantilla normal de salida.
        const effective: AnnouncementType = type === "pre_departure" && !(tr.stops && tr.stops.length > 0) ? "departures" : type;
        const template = getAnnouncementTemplate(config as any, effective, lang, tr as any);
        // Las plantillas que piden datos a mano no se pueden anunciar solas.
        if (placeholdersToAsk(template, tr as any, lang, effective).length > 0) continue;
        await announceTrain(tr as any, config as any, undefined, lang, effective, {}, { playPre: !jinglePlayed });
        jinglePlayed = true;
      }
    }).catch(() => {});
  };

  /** Compara con la lectura anterior (cambios de estado) y con el reloj (5 y 1 min antes de la salida). */
  const evaluate = () => {
    // Con «Alternar salidas y llegadas», todos los trenes (no solo los de la vista de ahora).
    const { allRows: rows, announceMode: mode, boardStationName } = dataRef.current;
    const listening = unlockedRef.current && !mutedRef.current;
    const allowed = eventsRef.current;
    const nextSnaps = new Map<number, TrainSnap>();
    const nextMinutes = new Map<number, number>();
    const nowMs = displayNowMs();
    for (const tr of rows as Train[]) {
      const now = snapOf(tr);
      nextSnaps.set(tr.id, now);

      // 1) Cambios de estado: embarque, retraso, cancelación, cambio de vía.
      // En un panel mixto, un tren que termina aquí se anuncia como llegada.
      const trainMode = mode === "mixed" ? (sameStation(tr.destination, boardStationName) ? "arrivals" : "departures") : mode;
      const type = announcementFor(prev.current.get(tr.id), now, trainMode);
      if (listening && type && allowed.includes(type === "at_platform" ? "boarding" : type)) {
        enqueue(tr, type, announcementKey(tr, type, now));
      }

      // 2) Cuenta atrás hacia la salida (no aplica a paneles de llegadas ni a trenes cancelados).
      if (trainMode === "arrivals" || tr.status === "Cancelled") continue;
      const minutes = minutesUntil(tr.expected_time !== "—" ? tr.expected_time : tr.scheduled_time, nowMs);
      if (minutes !== null) nextMinutes.set(tr.id, minutes);
      const timed = timedAnnouncementFor(prevMinutes.current.get(tr.id), minutes);
      if (listening && timed && allowed.includes(timed)) {
        enqueue(tr, timed, announcementKey(tr, timed, now));
      }
    }
    prev.current = nextSnaps;
    prevMinutes.current = nextMinutes;
  };

  // Pregeneración: con voz del servidor, los avisos de salida de los próximos 15 minutos se piden
  // antes, de uno en uno, para que suenen sin espera. Quedan en la caché del servidor y del navegador.
  const prefetched = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!enabled || !unlocked) return;
    let stopped = false;
    let running = false;
    const prefetch = async () => {
      if (running) return;
      running = true;
      try {
        const { allRows, announceMode, config, displayLanguages } = dataRef.current;
        const langs = displayLanguages.length > 0 ? displayLanguages : [resolveDisplayLanguage(config as any)];
        const types = (["pre_departure", "ready_to_depart", "imminent_departure"] as AnnouncementType[]).filter((t) => eventsRef.current.includes(t));
        for (const tr of (announceMode === "arrivals" ? [] : (allRows as Train[]))) {
          const minutes = minutesUntil(tr.expected_time !== "—" ? tr.expected_time : tr.scheduled_time, displayNowMs());
          if (minutes === null || minutes < 0 || minutes > 15 || tr.status === "Cancelled") continue;
          for (const type of types) {
            for (const lang of langs) {
              const effective: AnnouncementType = type === "pre_departure" && !(tr.stops && tr.stops.length > 0) ? "departures" : type;
              const url = announcementAudioUrl(tr as any, config as any, lang, effective);
              if (stopped || !url || prefetched.current.has(url)) continue;
              prefetched.current.add(url);
              await fetch(url).then((r) => { if (!r.ok) prefetched.current.delete(url); }).catch(() => prefetched.current.delete(url));
            }
          }
        }
      } finally {
        running = false;
      }
    };
    void prefetch();
    const timer = window.setInterval(() => void prefetch(), 60_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [enabled, unlocked]);

  // Al llegar datos nuevos o cambiar el estado de audio.
  useEffect(() => {
    if (enabled) evaluate();
  }, [data.allRows, data.announceMode, enabled, unlocked]);

  // Y cada 10 s, para que los avisos de 5 y 1 minuto suenen a su hora aunque no lleguen datos.
  // Con reloj ficticio cada segundo: a 15 s/s, 10 s reales son 2,5 min simulados y el
  // aviso de 1 minuto se saltaría.
  const fakeClock = data.config?.clockMode === "fake";
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(evaluate, fakeClock ? 1_000 : 10_000);
    return () => clearInterval(id);
  }, [enabled, fakeClock]);

  if (!enabled) return null;

  const unlock = () => {
    // Un gesto del usuario concede permiso de audio a toda la página.
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
    setUnlocked(true);
  };

  if (!unlocked) {
    return (
      <button
        type="button"
        onClick={unlock}
        style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(5,10,20,0.92)", color: "#fff", border: 0, cursor: "pointer", fontSize: "clamp(1.2rem, 3vw, 2.2rem)", fontWeight: 700 }}
      >
        <Volume2 size={56} aria-hidden="true" style={{ display: "block", margin: "0 auto 16px" }} />
        Toca para activar la megafonía automática
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => { setMuted((m) => !m); stopSpeaking(); }}
      aria-pressed={muted}
      aria-label={muted ? "Reactivar la megafonía" : "Silenciar la megafonía"}
      title={muted ? "Megafonía silenciada" : "Megafonía automática activa"}
      style={{ position: "fixed", right: 12, bottom: 12, zIndex: 9999, opacity: 0.35, background: "rgba(0,0,0,0.5)", color: "#fff", border: 0, borderRadius: 999, padding: 10, cursor: "pointer" }}
    >
      {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    </button>
  );
}
