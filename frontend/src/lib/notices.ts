/**
 * Avisos de texto libre, uno por idioma (p. ej. "Los trenes Madrid – Ciudad
 * Real – Puertollano salen de Atocha Cercanías").
 *
 * Se guardan en la configuración como claves sueltas `notice_<idioma>` para
 * que la configuración global y la de cada display funcionen igual.
 */
import { LANGUAGES, type Language } from "./i18n";

export const NOTICE_LANGUAGES = Object.keys(LANGUAGES) as Language[];

export const noticeKey = (lang: Language) => `notice_${lang}` as const;

type WithNotices = Partial<Record<`notice_${Language}`, string>>;

/** Texto del aviso para un idioma (sin espacios sobrantes; "" si no hay). */
export function noticeText(config: WithNotices | null | undefined, lang: Language): string {
  return String(config?.[noticeKey(lang)] ?? "").trim();
}

/**
 * Avisos a mostrar, en el orden de idiomas del display y luego el resto.
 * Cada idioma aparece una vez; los vacíos se omiten.
 */
export function activeNotices(config: WithNotices | null | undefined, displayLanguages: Language[] = []): { lang: Language; text: string }[] {
  const order = [...displayLanguages, ...NOTICE_LANGUAGES.filter((l) => !displayLanguages.includes(l))];
  return order.map((lang) => ({ lang, text: noticeText(config, lang) })).filter((n) => n.text !== "");
}
