// Contenido del build: web/.content/content.json (lo escribe scripts/fetch-content.mjs desde GET /api/export).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Localized = Record<string, string | undefined>;
export interface NewsItem { id: number; slug: string; title: Localized; date: string; summary: Localized; content: Localized; image: string | null; created_at?: string | null }
export interface Sponsor { id: number; name: string; logo: string; url: string | null; tier: 'main' | 'partner' }
export interface InstagramPost { id: number; html: string; created_at: string }
export interface GalleryCategory { id: number; title: string; description: string | null; featured_image: string | null; created_at: string | null }
export interface Photo { id: number; title: string; url: string; category_id: number | null; created_at: string }
export interface Hero { season: Localized | null; title_prefix: Localized | null; title_highlight: Localized | null; description: Localized | null }

interface Export {
  schemaVersion: 1;
  tables: { news: NewsItem[]; sponsors: Sponsor[]; instagram_posts: InstagramPost[]; gallery_categories: GalleryCategory[]; photos: Photo[]; hero: Hero[]; pages_content: { slug: string; content: Record<string, any> }[] };
  settings: Record<string, string>;
  mediaAlt?: Record<string, Localized>;
  seo?: Record<'news' | 'page', Record<string, Record<string, SeoEntry>>>;
  updated?: Record<'news' | 'page', Record<string, string>>; // L10: última revisión (ISO) por noticia y por slug de página
}
/** Datos SEO del panel (L9) para una noticia o página fija en un idioma. */
export interface SeoEntry { title?: string; description?: string; image?: string; noindex?: boolean }

function load(): Export {
  const file = resolve(process.cwd(), '.content/content.json');
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch { throw new Error(`Falta ${file}. Arranca «npm run dev:api» y ejecuta «npm run content» antes de compilar.`); }
}

const data = load();
const byDateDesc = (a: string | null, b: string | null) => String(b ?? '').localeCompare(String(a ?? ''));

// Mismo orden que los servicios actuales: noticias por fecha desc., patrocinadores por id desc., Instagram los 3 más recientes.
export const news = data.tables.news.filter(item => Number.isSafeInteger(item.id) && item.id > 0).sort((a, b) => byDateDesc(a.date, b.date));
if (!news.length) throw new Error('Publicación bloqueada: no hay noticias en la exportación.');
export const sponsors = [...data.tables.sponsors].sort((a, b) => b.id - a.id);
export const instagramPosts = [...data.tables.instagram_posts].sort((a, b) => byDateDesc(a.created_at, b.created_at)).slice(0, 3);
export const categories = [...data.tables.gallery_categories].sort((a, b) => byDateDesc(a.created_at, b.created_at));
export const photos = [...data.tables.photos].sort((a, b) => byDateDesc(a.created_at, b.created_at));
export const hero: Hero | null = data.tables.hero[0] ?? null;
export const settings = data.settings;
/** Texto alternativo de la biblioteca de medios (L8) para una URL /media/..., en ese idioma; vacío si no lo hay. */
export const mediaAlt = (url: string | null, lang: string) => (url && data.mediaAlt?.[url]?.[lang]?.trim()) || '';
/** SEO del panel (L9): type 'page' con la clave de shared/routes.ts (HOME…) o 'news' con el id; null si no hay datos. */
export const seoOf = (type: 'news' | 'page', id: string | number, lang: string): SeoEntry | null => data.seo?.[type]?.[String(id)]?.[lang] ?? null;
/** Última modificación conocida (ISO) de una noticia (su última revisión o, si no tiene, created_at) o de una página (slug de pages_content). */
export const updatedAt = (type: 'news' | 'page', id: string | number, fallback?: string | null): string | undefined => {
  const dates = [data.updated?.[type]?.[String(id)], fallback].filter((value): value is string => Boolean(value) && !Number.isNaN(Date.parse(value!)));
  return dates.length ? new Date(Math.max(...dates.map(value => Date.parse(value)))).toISOString() : undefined;
};
export const pageContent = (slug: string): Record<string, any> | null => data.tables.pages_content.find(page => page.slug === slug)?.content ?? null;
export const siteSettings = {
  site_title_default: settings.site_title_default ?? '',
  site_description_default: settings.site_description_default ?? '',
  google_analytics_id: settings.google_analytics_id ?? '',
};
