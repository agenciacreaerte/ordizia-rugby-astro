// Versiones de cada página por idioma: alimentan hreflang, el selector de idioma, el sitemap y check-dist.
import { pagePaths, type Page } from '../../../shared/routes';
import type { NewsItem } from './content';
import { LANGUAGES, localePath, strictText, type Language } from './i18n';

export type Alternates = Partial<Record<Language | 'x-default', string>>;

/** Idiomas en los que una noticia tiene título y contenido (solo esos generan /eu/noticias/<id> o /en/noticias/<id>).
 *  Un campo ES o EN que repite literalmente el título y el contenido en euskera no cuenta como traducción (p. ej. la noticia 18). */
const copiesEu = (item: NewsItem, lang: Language) => lang !== 'eu' && strictText(item.title, lang) === strictText(item.title, 'eu') && strictText(item.content, lang) === strictText(item.content, 'eu');
export const newsLanguages = (item: NewsItem): Language[] => LANGUAGES.filter(lang => strictText(item.title, lang) && strictText(item.content, lang) && !copiesEu(item, lang));

/** Idioma real del texto que muestra /noticias/<id> en la raíz con el respaldo es → eu → en. */
export const newsDisplayLang = (item: NewsItem): Language => newsLanguages(item)[0] ?? 'es';

/** Páginas de interfaz: existen en los 3 idiomas (translations.ts está completo). */
export function pageAlternates(page: Page): Alternates {
  const path = pagePaths[page];
  return { ...Object.fromEntries(LANGUAGES.map(lang => [lang, localePath(path, lang)])), 'x-default': path };
}

/** Noticias: solo los idiomas con traducción; x-default es siempre la URL de la raíz, que existe para todas. */
export function newsAlternates(item: NewsItem): Alternates {
  const path = `${pagePaths.NEWS}/${item.id}`;
  return { ...Object.fromEntries(newsLanguages(item).map(lang => [lang, localePath(path, lang)])), 'x-default': path };
}
