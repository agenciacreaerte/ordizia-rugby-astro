// t() de context/LanguageContext.tsx sin estado: el idioma llega como prop desde la página (L3: solo 'es'; L4 añade /eu y /en).
import { translations } from '../../../shared/translations';
import { localizedText, type Language } from '../../../shared/localizedText';

export type { Language };
export const DEFAULT_LANG: Language = 'es';

export function translator(lang: Language) {
  return (path: string): string => {
    const lookup = (source: unknown) => path.split('.').reduce<unknown>((node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), source);
    const value = lookup(translations[lang]) ?? lookup(translations.es);
    return typeof value === 'string' ? value : path;
  };
}

export const text = (value: unknown, lang: Language) => localizedText(value, lang);
export const dateLocale = (lang: Language, long = false) => lang === 'eu' ? 'eu-ES' : lang === 'en' ? (long ? 'en-US' : 'en-GB') : 'es-ES';
export const isHtml = (value: string) => /<\/?[a-z][\s\S]*>/i.test(value);
