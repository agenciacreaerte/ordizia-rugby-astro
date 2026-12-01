// Metadatos por página: seo.ts + ajustes del sitio (como App.tsx / entry-server.tsx).
import { applySiteSettings, metadataForRoute, SITE_NAME, type Metadata } from '../../../shared/seo';
import type { Page } from '../../../shared/routes';
import { siteSettings, type NewsItem } from './content';
import { text, type Language } from './i18n';

export const pageMeta = (page: Page): Metadata => applySiteSettings(metadataForRoute({ page }), page, siteSettings);

export function newsMeta(item: NewsItem, lang: Language) {
  const base = pageMeta('NEWS');
  const headline = text(item.title, lang) || 'Noticia de Ordizia Rugby';
  const metadata: Metadata = {
    ...metadataForRoute({ page: 'NEWS', newsId: item.id }),
    title: `${headline} | ${siteSettings.site_title_default || SITE_NAME}`,
    description: (text(item.summary, lang) || base.description).replace(/<[^>]*>/g, '').slice(0, 300),
  };
  const datePublished = Number.isNaN(Date.parse(item.date)) ? undefined : new Date(item.date).toISOString();
  return { metadata, article: { headline, datePublished } };
}
