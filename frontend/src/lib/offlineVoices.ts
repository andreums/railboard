/**
 * Voces sin conexión del servidor (Piper). Se presentan como voces más en los
 * selectores, con voiceURI "piper:<id>"; al hablar, el backend genera el WAV.
 * Si el servidor no tiene Piper instalado, la lista queda vacía.
 */
import { API_URL } from "./api";

export type OfflineVoice = { id: string; name: string; lang: string; quality?: string; rev?: string; kind?: "bank" };

export const PIPER_PREFIX = "piper:";
let cache: OfflineVoice[] = [];

export const isOfflineVoiceURI = (uri?: string | null) => String(uri || "").startsWith(PIPER_PREFIX);
export const offlineVoiceId = (uri: string) => uri.slice(PIPER_PREFIX.length);

export async function loadOfflineVoices(): Promise<OfflineVoice[]> {
  try {
    const r = await fetch(`${API_URL}/admin/tts/voices`);
    cache = r.ok ? await r.json() : [];
  } catch {
    cache = [];
  }
  return cache;
}

export const offlineVoices = () => cache;

export const offlineSpeakUrl = (voiceId: string, text: string) => {
  // La revisión del perfil cambia la URL al editarlo, para no oír audio antiguo de la caché.
  const rev = cache.find((v) => v.id === voiceId)?.rev;
  return `${API_URL}/admin/tts/speak?${new URLSearchParams({ voice: voiceId, text, ...(rev ? { rev } : {}) }).toString()}`;
};

/** Voz del servidor con la forma de SpeechSynthesisVoice, para los selectores. */
export const toVoiceLike = (v: OfflineVoice) =>
  ({ name: `${v.name} (${v.kind === "bank" ? "a trozos" : "Piper"})`, lang: v.lang, voiceURI: `${PIPER_PREFIX}${v.id}`, localService: true, default: false, kind: v.kind }) as SpeechSynthesisVoice & { kind?: "bank" };
