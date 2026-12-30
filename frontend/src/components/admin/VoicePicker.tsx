import { BROWSER_VOICE, voiceModeOf, voicesForMode, type VoiceMode } from "../../lib/voices";

const SELECT = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";
const MODES: [VoiceMode, string][] = [["auto", "Automática"], ["browser", "Voz del navegador"], ["piper", "Voces Piper"], ["bank", "Locuciones a trozos"]];

/** Elige primero cómo se genera la megafonía y después con qué voz. */
export default function VoicePicker({ voices, language, value, label, onChange }: {
  voices: SpeechSynthesisVoice[]; language: string; value: string; label: string; onChange: (voiceURI: string) => void;
}) {
  const mode = voiceModeOf(value, voices);
  const options = voicesForMode(voices, mode, language);
  const missing = value && value !== BROWSER_VOICE && !options.some((v) => v.voiceURI === value);
  const first = (m: VoiceMode) => (m === "auto" ? "" : m === "browser" ? BROWSER_VOICE : voicesForMode(voices, m, language)[0]?.voiceURI);
  return (
    <div className="flex min-w-0 flex-1 flex-wrap gap-2">
      <select aria-label={`Modo de voz en ${label}`} className={SELECT} value={mode} onChange={(e) => onChange(first(e.target.value as VoiceMode) ?? value)}>
        {MODES.map(([m, text]) => (
          <option key={m} value={m} disabled={m !== mode && first(m) === undefined}>
            {text}{m !== mode && first(m) === undefined ? " (sin voces en este idioma)" : ""}
          </option>
        ))}
      </select>
      {mode !== "auto" && (
        <select aria-label={`Voz en ${label}`} className={`min-w-0 flex-1 ${SELECT}`} value={value} onChange={(e) => onChange(e.target.value)}>
          {mode === "browser" && <option value={BROWSER_VOICE}>La de cada pantalla</option>}
          {missing && <option value={value}>{value.replace(/^piper:/, "")}</option>}
          {options.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}
        </select>
      )}
    </div>
  );
}
