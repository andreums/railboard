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

/** Grupos para un <select>: sin conexión del servidor (Piper), locales del navegador y en línea. */
export function groupVoices<T extends VoiceLike>(voices: T[]): { server: T[]; local: T[]; online: T[] } {
  return {
    server: voices.filter(isServerVoice).sort(byName),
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
