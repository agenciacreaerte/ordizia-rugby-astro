// Metadatos por página: seo.ts + ajustes del sitio (como App.tsx / entry-server.tsx) + datos SEO del panel (L9).
import { applySiteSettings, metadataForRoute, newsDefaultMetadata, ROBOTS_NOINDEX, withSeo, type Metadata } from '../../../shared/seo';
import { pagePaths, type Page } from '../../../shared/routes';
import { news, seoOf, siteSettings, updatedAt, type NewsItem } from './content';
import { newsDisplayLang, newsLanguages } from './alternates';
import { DEFAULT_LANG, LANGUAGES, localePath, text, type Language } from './i18n';

// Los ajustes del CMS (título y descripción por defecto) son de un solo idioma: se aplican solo a la raíz (ES), como en L3.
export const pageMeta = (page: Page, lang: Language = DEFAULT_LANG): Metadata => {
  const metadata = metadataForRoute({ page }, lang);
  return withSeo(lang === DEFAULT_LANG ? applySiteSettings(metadata, page, siteSettings) : metadata, seoOf('page', page, lang));
};

/** En la raíz, /noticias/<id> muestra el texto del idioma con respaldo es → eu → en: usa el SEO de ese idioma. */
const newsSeoLang = (item: NewsItem, lang: Language) => lang === DEFAULT_LANG ? newsDisplayLang(item) : lang;

export function newsMeta(item: NewsItem, lang: Language) {
  const headline = text(item.title, lang) || 'Noticia de Ordizia Rugby';
  const metadata: Metadata = withSeo({
    ...metadataForRoute({ page: 'NEWS', newsId: item.id }, lang),
    ...newsDefaultMetadata(headline, text(item.summary, lang), lang, lang === DEFAULT_LANG ? siteSettings.site_title_default : ''),
  }, seoOf('news', item.id, newsSeoLang(item, lang)));
  const datePublished = Number.isNaN(Date.parse(item.date)) ? undefined : new Date(item.date).toISOString();
  // L10: dateModified = última revisión (o alta) de la noticia, solo si es posterior a la fecha de publicación.
  const modified = updatedAt('news', item.id, item.created_at);
  const dateModified = modified && (!datePublished || modified > datePublished) ? modified : undefined;
  return { metadata, article: { headline, datePublished, dateModified } };
}

/** Rutas marcadas noindex en el panel: llevan <meta name="robots" content="noindex"> y no salen en sitemap.xml. */
export function noindexPaths(): Set<string> {
  const paths = new Set<string>();
  for (const page of Object.keys(pagePaths) as Page[]) for (const lang of LANGUAGES) if (pageMeta(page, lang).robots === ROBOTS_NOINDEX) paths.add(localePath(pagePaths[page], lang));
  for (const item of news) {
    for (const lang of [DEFAULT_LANG, ...newsLanguages(item).filter(l => l !== DEFAULT_LANG)]) {
      if (newsMeta(item, lang).metadata.robots === ROBOTS_NOINDEX) paths.add(localePath(`${pagePaths.NEWS}/${item.id}`, lang));
    }
  }
  return paths;
}
