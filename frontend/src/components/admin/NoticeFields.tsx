/**
 * Avisos de texto libre, uno por idioma. La primera línea es el título y el
 * resto el texto (se desplaza si no cabe), como la franja "i" de ADIF.
 */
import { LANGUAGES } from "../../lib/i18n";
import { NOTICE_LANGUAGES, noticeKey } from "../../lib/notices";
import type { Config } from "../../lib/api";

export default function NoticeFields({
  config,
  onChange,
  disabled = false,
}: {
  config: Partial<Config> | null | undefined;
  onChange: (patch: Partial<Config>) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Avisos (uno por idioma)</legend>
      <p className="text-xs text-slate-500">
        Se muestran en una franja al pie del panel, en el idioma que esté en pantalla (si un idioma no tiene aviso, se usa el primero que haya).
        Primera línea: título. Resto: texto. Déjalo vacío para no mostrar aviso.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {NOTICE_LANGUAGES.map((lang) => {
          const key = noticeKey(lang);
          return (
            <label key={lang} className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              {LANGUAGES[lang]}
              <textarea
                rows={3}
                lang={lang}
                value={(config?.[key] as string) || ""}
                onChange={(e) => onChange({ [key]: e.target.value } as Partial<Config>)}
                placeholder={lang === "es" ? "Servicios entre Madrid - Ciudad Real - Puertollano\nLos trenes salen de Atocha Cercanías y los autobuses de la calle Méndez Álvaro." : ""}
                className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100"
              />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
