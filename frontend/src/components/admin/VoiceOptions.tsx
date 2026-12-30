/**
 * Opciones de un <select> de voces: locales (sin conexión) y en línea.
 * Si `language` no tiene voces propias se muestran todas; la voz ya elegida
 * siempre aparece aunque sea de otro idioma.
 */
import { BROWSER_VOICE, groupVoices, voicesForLanguage } from "../../lib/voices";

export default function VoiceOptions({ voices, language, selected }: { voices: SpeechSynthesisVoice[]; language?: string; selected?: string }) {
  const own = voicesForLanguage(voices, language);
  const pool = own.length ? own : voices;
  const extra = selected && !pool.some((v) => v.voiceURI === selected) ? voices.filter((v) => v.voiceURI === selected) : [];
  const { bank, server, local, online } = groupVoices([...pool, ...extra]);
  const label = (v: SpeechSynthesisVoice) => `${v.name}${v.lang ? ` · ${v.lang}` : ""}${v.default ? " (predeterminada)" : ""}`;
  return (
    <>
      {language && !own.length && voices.length > 0 && <option disabled value="__none__">— No hay voces de este idioma: se muestran todas —</option>}
      <option value={BROWSER_VOICE}>Voz del navegador de cada pantalla</option>
      {bank.length > 0 && (
        <optgroup label={`Locuciones a trozos (${bank.length})`}>
          {bank.map((v) => <option key={`b-${v.voiceURI}`} value={v.voiceURI}>{label(v)}</option>)}
        </optgroup>
      )}
      {server.length > 0 && (
        <optgroup label={`Voces Piper · servidor RailBoard (${server.length})`}>
          {server.map((v) => <option key={`s-${v.voiceURI}`} value={v.voiceURI}>{label(v)}</option>)}
        </optgroup>
      )}
      {local.length > 0 && (
        <optgroup label={`Locales, sin conexión (${local.length})`}>
          {local.map((v) => <option key={`l-${v.voiceURI}`} value={v.voiceURI}>{label(v)}</option>)}
        </optgroup>
      )}
      {online.length > 0 && (
        <optgroup label={`En línea, requieren Internet (${online.length})`}>
          {online.map((v) => <option key={`o-${v.voiceURI}`} value={v.voiceURI}>{label(v)}</option>)}
        </optgroup>
      )}
    </>
  );
}
