// t() de context/LanguageContext.tsx sin estado: el idioma llega como prop desde la página (ES en la raíz; /eu y /en en L4).
import { translations } from '../../../shared/translations';
import { localizedText, type Language } from '../../../shared/localizedText';
import { LANGUAGES, localePath } from '../../../shared/routes';

export type { Language };
export const DEFAULT_LANG: Language = 'es';
export { LANGUAGES, localePath };
/** Idiomas con prefijo de URL (/eu, /en). */
export const PREFIXED_LANGS = LANGUAGES.filter(lang => lang !== DEFAULT_LANG);

export function translator(lang: Language) {
  return (path: string): string => {
    const lookup = (source: unknown) => path.split('.').reduce<unknown>((node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), source);
    const value = lookup(translations[lang]) ?? lookup(translations.es);
    return typeof value === 'string' ? value : path;
  };
}

/** Texto del CMS en ese idioma exacto, sin respaldo ('' si falta). */
export function strictText(value: unknown, lang: Language): string {
  if (typeof value === 'string') return value;
  const text = value && typeof value === 'object' ? (value as Record<string, unknown>)[lang] : undefined;
  return typeof text === 'string' && text.trim() ? text : '';
}

/** En la raíz (ES) se mantiene el respaldo es → eu → en de L3; en /eu y /en solo el texto de ese idioma. */
export const text = (value: unknown, lang: Language) => lang === DEFAULT_LANG ? localizedText(value, lang) : strictText(value, lang);
/** Textos fijos de los componentes que no están en translations.ts (mismo patrón que Hero/LiveMatch). Traducciones EU/EN de L4, pendientes de revisión. */
export const l10n = (lang: Language, es: string, eu: string, en: string) => lang === 'eu' ? eu : lang === 'en' ? en : es;
export const dateLocale = (lang: Language, long = false) => lang === 'eu' ? 'eu-ES' : lang === 'en' ? (long ? 'en-US' : 'en-GB') : 'es-ES';
export const isHtml = (value: string) => /<\/?[a-z][\s\S]*>/i.test(value);
