// Metadatos por página: seo.ts + ajustes del sitio (como App.tsx / entry-server.tsx).
import { applySiteSettings, metadataForRoute, SITE_NAME, type Metadata } from '../../../shared/seo';
import type { Page } from '../../../shared/routes';
import { siteSettings, type NewsItem } from './content';
import { DEFAULT_LANG, text, type Language } from './i18n';

// Los ajustes del CMS (título y descripción por defecto) son de un solo idioma: se aplican solo a la raíz (ES), como en L3.
export const pageMeta = (page: Page, lang: Language = DEFAULT_LANG): Metadata => {
  const metadata = metadataForRoute({ page }, lang);
  return lang === DEFAULT_LANG ? applySiteSettings(metadata, page, siteSettings) : metadata;
};

export function newsMeta(item: NewsItem, lang: Language) {
  const base = pageMeta('NEWS', lang);
  const headline = text(item.title, lang) || 'Noticia de Ordizia Rugby';
  const metadata: Metadata = {
    ...metadataForRoute({ page: 'NEWS', newsId: item.id }, lang),
    title: `${headline} | ${(lang === DEFAULT_LANG && siteSettings.site_title_default) || SITE_NAME}`,
    description: (text(item.summary, lang) || base.description).replace(/<[^>]*>/g, '').slice(0, 300),
  };
  const datePublished = Number.isNaN(Date.parse(item.date)) ? undefined : new Date(item.date).toISOString();
  return { metadata, article: { headline, datePublished } };
}
