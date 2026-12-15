import { useMemo, useState } from "react";
import { Plus, RotateCcw, Trash2, Volume2 } from "lucide-react";
import {
  AMBIENT_MESSAGES,
  toLang,
  type AmbientLang,
  type AmbientScope,
  type AmbientTexts,
} from "../../lib/ambientAnnouncements";
import { getVoiceURIForLanguage, loadVoiceSettings, speak, stopSpeaking } from "../../lib/tts";

const SCOPES: [AmbientScope, string][] = [
  ["platform", "Andén"],
  ["station", "Estación"],
  ["works", "Obras e incidencias"],
];

const LANG_NAMES: Record<AmbientLang, string> = {
  es: "Castellano", ca: "Català / valencià", en: "English", fr: "Français", eu: "Euskara", gl: "Galego",
};

type Props = {
  texts: AmbientTexts | undefined;
  onChange: (next: AmbientTexts) => void;
  /** Idiomas del display (se pide un texto por cada uno; valenciano comparte el de catalán). */
  languages: string[];
  config: any;
};

const newId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Textos de los avisos aleatorios de un display: editar o desactivar los de serie y añadir propios.
 * Los cambios van a la configuración local; se guardan con el botón «Guardar» del display.
 */
export default function RandomAnnounceEditor({ texts, onChange, languages, config }: Props) {
  const [open, setOpen] = useState(false);
  const langs = useMemo(() => Array.from(new Set(languages.map(toLang))), [languages]);
  const edits = texts?.edits || {};
  const custom = texts?.custom || [];

  const setEdit = (id: string, patch: { text?: Partial<Record<AmbientLang, string>>; off?: boolean } | null) => {
    const next = { ...edits };
    if (patch === null) delete next[id];
    else next[id] = { ...next[id], ...patch };
    onChange({ custom, edits: next });
  };
  const setCustom = (list: NonNullable<AmbientTexts["custom"]>) => onChange({ custom: list, edits });

  const test = (text: string, lang: AmbientLang) => {
    if (!text.trim()) return;
    stopSpeaking();
    speak(text, { ...loadVoiceSettings(config), voiceURI: getVoiceURIForLanguage(config, lang) }, lang);
  };

  const field = (value: string, placeholder: string, lang: AmbientLang, onText: (v: string) => void) => (
    <div key={lang} className="flex items-start gap-2">
      <span className="w-28 shrink-0 pt-1.5 text-xs text-slate-500">{LANG_NAMES[lang]}</span>
      <textarea
        rows={2}
        maxLength={600}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onText(e.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm placeholder:italic placeholder:text-slate-400"
      />
      <button
        type="button"
        title="Escuchar"
        aria-label={`Escuchar en ${LANG_NAMES[lang]}`}
        onClick={() => test(value || placeholder, lang)}
        className="mt-1 rounded p-1 text-slate-500 hover:bg-slate-200"
      >
        <Volume2 size={16} aria-hidden="true" />
      </button>
    </div>
  );

  const editedCount = Object.keys(edits).length + custom.length;

  return (
    <div className="mt-3">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm font-medium text-teal-700 hover:underline">
        {open ? "Ocultar los textos de los avisos" : "Ver y editar los textos de los avisos"}
        {editedCount > 0 ? ` (${editedCount} cambio${editedCount === 1 ? "" : "s"})` : ""}
      </button>
      {open && (
        <div className="mt-3 space-y-5">
          <p className="text-xs text-slate-500">
            Un texto vacío en un aviso de serie deja el original. Un aviso propio solo suena en los idiomas en que tenga texto.
            Los cambios se guardan con «Guardar».
          </p>
          {SCOPES.map(([scope, label]) => (
            <div key={scope}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">{label}</p>
                <button
                  type="button"
                  onClick={() => setCustom([...custom, { id: newId(), scope, text: {} }])}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                >
                  <Plus size={14} aria-hidden="true" /> Añadir aviso
                </button>
              </div>
              <ul className="space-y-3">
                {AMBIENT_MESSAGES.filter((m) => m.scope === scope).map((m) => {
                  const e = edits[m.id];
                  return (
                    <li key={m.id} className={`rounded-lg border border-slate-200 bg-white p-3 ${e?.off ? "opacity-60" : ""}`}>
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2 text-slate-700">
                          <input type="checkbox" checked={!e?.off} onChange={(ev) => setEdit(m.id, { off: !ev.target.checked })} />
                          Activo
                        </label>
                        {e && (
                          <button type="button" onClick={() => setEdit(m.id, null)} className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800">
                            <RotateCcw size={13} aria-hidden="true" /> Restaurar original
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {langs.map((l) =>
                          field(e?.text?.[l] ?? "", m.text[l], l, (v) => setEdit(m.id, { text: { ...e?.text, [l]: v } })),
                        )}
                      </div>
                    </li>
                  );
                })}
                {custom.filter((m) => m.scope === scope).map((m) => (
                  <li key={m.id} className="rounded-lg border-2 border-teal-500/60 bg-white p-3">
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-teal-800">Aviso propio</span>
                      <button
                        type="button"
                        onClick={() => setCustom(custom.filter((x) => x.id !== m.id))}
                        className="inline-flex items-center gap-1 text-red-600 hover:text-red-800"
                      >
                        <Trash2 size={13} aria-hidden="true" /> Eliminar
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {langs.map((l) =>
                        field(m.text[l] ?? "", "Escribe el aviso…", l, (v) =>
                          setCustom(custom.map((x) => (x.id === m.id ? { ...x, text: { ...x.text, [l]: v } } : x))),
                        ),
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
