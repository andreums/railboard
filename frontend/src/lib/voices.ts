/**
 * Voces del navegador agrupadas para el admin: primero las locales (funcionan
 * sin conexión, `localService`) y luego las en línea, filtradas por idioma.
 */
type VoiceLike = Pick<SpeechSynthesisVoice, "name" | "lang" | "voiceURI" | "localService" | "default">;

/** Prefijo de idioma (es, ca, en, fr, eu, gl) de una voz ("es-ES" → "es"). */
export const voiceLangPrefix = (lang: string) => String(lang || "").toLowerCase().split(/[-_]/)[0];

export function voicesForLanguage<T extends VoiceLike>(voices: T[], language?: string): T[] {
  if (!language) return voices;
  // El valenciano usa las voces catalanas (ca-ES).
  const want = language.toLowerCase() === "va" ? "ca" : language.toLowerCase();
  return voices.filter((v) => voiceLangPrefix(v.lang) === want);
}

const byName = <T extends VoiceLike>(a: T, b: T) => a.name.localeCompare(b.name, "es");

const isServerVoice = (v: VoiceLike) => v.voiceURI.startsWith("piper:");
const isBankVoice = (v: VoiceLike) => (v as { kind?: string }).kind === "bank";

/** «Que hable el navegador de cada pantalla», aunque la voz general sea del servidor. No es el nombre de ninguna voz. */
export const BROWSER_VOICE = "browser:";

export type VoiceMode = "auto" | "browser" | "piper" | "bank";

/** El modo de megafonía de una voz guardada. Si la voz ya no está en la lista, se deduce de su identificador. */
export function voiceModeOf(voiceURI: string, voices: VoiceLike[]): VoiceMode {
  if (!voiceURI) return "auto";
  if (!voiceURI.startsWith("piper:")) return "browser";
  const found = voices.find((v) => v.voiceURI === voiceURI);
  return (found ? isBankVoice(found) : voiceURI.startsWith("piper:banco-")) ? "bank" : "piper";
}

/** Las voces que se pueden elegir en un modo, para un idioma. */
export function voicesForMode<T extends VoiceLike>(voices: T[], mode: VoiceMode, language?: string): T[] {
  const own = voicesForLanguage(voices, language);
  if (mode === "bank") return own.filter(isBankVoice);
  if (mode === "piper") return own.filter((v) => isServerVoice(v) && !isBankVoice(v));
  if (mode === "browser") return own.filter((v) => !isServerVoice(v));
  return [];
}

/** Grupos para un <select>: sin conexión del servidor (Piper), locales del navegador y en línea. */
export function groupVoices<T extends VoiceLike>(voices: T[]): { bank: T[]; server: T[]; local: T[]; online: T[] } {
  return {
    bank: voices.filter(isBankVoice).sort(byName),
    server: voices.filter((v) => isServerVoice(v) && !isBankVoice(v)).sort(byName),
    local: voices.filter((v) => v.localService && !isServerVoice(v)).sort(byName),
    online: voices.filter((v) => !v.localService).sort(byName),
  };
}

/** Voz automática para un idioma: local si la hay (la marcada por defecto primero). */
export function pickVoiceForLanguage<T extends VoiceLike>(voices: T[], language: string): T | null {
  const own = voicesForLanguage(voices, language);
  const local = own.filter((v) => v.localService);
  return local.find((v) => v.default) || local[0] || own[0] || null;
}
