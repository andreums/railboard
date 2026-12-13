import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Volume2, VolumeX } from "lucide-react";
import type { BoardData } from "../hooks/useBoardData";
import type { Train } from "../lib/api";
import { announcementFor, announcementKey, snapOf, type TrainSnap } from "../lib/autoAnnounce";
import { announceTrain, getAnnouncementTemplate, placeholdersToAsk, resolveDisplayLanguage, stopSpeaking } from "../lib/tts";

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
  const events = data.config?.autoAnnounceEvents ?? ["boarding", "delay", "cancelled", "platform_change"];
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

  // Recuerda este display para que la PWA instalada arranque directamente en él.
  useEffect(() => {
    if (enabled) localStorage.setItem(LAST_DISPLAY_KEY, window.location.pathname + window.location.search);
  }, [enabled]);

  // En una PWA instalada se intenta sin pedir un toque; si el navegador lo impide, aparece el botón.
  useEffect(() => {
    if (!enabled) return;
    if (isStandalone()) probeAutoplay().then((ok) => ok && setUnlocked(true));
  }, [enabled]);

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

  // Compara cada lectura con la anterior y encola los anuncios que correspondan.
  useEffect(() => {
    if (!enabled) return;
    const next = new Map<number, TrainSnap>();
    for (const tr of data.rows as Train[]) {
      const now = snapOf(tr);
      next.set(tr.id, now);
      if (!unlocked || mutedRef.current) continue;
      const type = announcementFor(prev.current.get(tr.id), now, data.mode);
      if (!type || !eventsRef.current.includes(type === "at_platform" ? "boarding" : type)) continue;
      const key = announcementKey(tr, type, now);
      if (done.current.has(key)) continue;
      done.current.add(key);
      queue.current = queue.current.then(async () => {
        const { config, displayLanguages } = dataRef.current;
        const langs = displayLanguages.length > 0 ? displayLanguages : [resolveDisplayLanguage(config as any)];
        for (const lang of langs) {
          const template = getAnnouncementTemplate(config as any, type, lang);
          // Las plantillas que piden datos a mano no se pueden anunciar solas.
          if (placeholdersToAsk(template, tr as any, lang, type).length > 0) continue;
          await announceTrain(tr as any, config as any, undefined, lang, type);
        }
      }).catch(() => {});
    }
    prev.current = next;
  }, [data.rows, data.mode, enabled, unlocked]);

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
