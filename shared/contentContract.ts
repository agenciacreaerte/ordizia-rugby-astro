import type { Page } from './routes';

export const PUBLIC_SETTING_KEYS = [
  'bylaws_url', 'bylaws_document_url', 'home_video_desktop', 'home_video_mobile', 'home_video_link', 'live_match_url',
  'next_match_date', 'next_match_opponent', 'next_match_is_home', 'next_match_ordizia_logo', 'next_match_opponent_logo',
  'next_match_category', 'next_match_2_date', 'next_match_2_opponent', 'next_match_2_is_home',
  'next_match_2_ordizia_logo', 'next_match_2_opponent_logo', 'next_match_2_category', 'live_match_2_url',
  'promo_video_desktop', 'promo_video_mobile', 'promo_video_link',
  'site_title_default', 'site_description_default', 'google_analytics_id',
] as const;

export const TABLES = {
  news: { key: 'id', fields: ['id','slug','title','date','summary','content','image','created_at','status'], json: ['title','summary','content'], required: ['slug','title','date','summary','content'] },
  sponsors: { key: 'id', fields: ['id','name','logo','url','tier','created_at'], json: [], required: ['name','logo'] },
  instagram_posts: { key: 'id', fields: ['id','html','created_at'], json: [], required: ['html'] },
  gallery_categories: { key: 'id', fields: ['id','title','description','featured_image','created_at'], json: [], required: ['title'] },
  photos: { key: 'id', fields: ['id','title','url','category_id','created_at'], json: [], required: ['url','title'] },
  hero: { key: 'id', fields: ['id','season','title_prefix','title_highlight','description','created_at'], json: ['season','title_prefix','title_highlight','description'], required: [] },
  pages_content: { key: 'slug', fields: ['slug','content','updated_at'], json: ['content'], required: ['slug','content'] },
  app_settings: { key: 'key', fields: ['key','value'], json: [], required: ['key'] },
} as const;
export type ContentTable = keyof typeof TABLES;
/** Páginas editables (pages_content.slug) y su nombre en el panel. */
export const PAGE_LABELS = { history: 'Historia', stadium: 'Estadio', membership: 'Socios', contact: 'Contacto', footer: 'Pie de página' } as const;
export type PageSlug = keyof typeof PAGE_LABELS;
/** Las 13 páginas fijas de la web (shared/routes.ts) y su nombre en el panel (L9: SEO por página). */
export const PAGE_NAMES: Record<Page, string> = {
  HOME: 'Inicio', HISTORY: 'Historia', STADIUM: 'Estadio', NEWS: 'Noticias', LIVE: 'En directo', PHOTOS: 'Fotos', SPONSORS: 'Patrocinadores',
  CONTACT: 'Contacto', MEMBERSHIP: 'Socios', PRIVACY: 'Privacidad', COOKIES: 'Cookies', LEGAL: 'Aviso legal', BYLAWS: 'Estatutos',
};
/** Página fija → fila de pages_content con sus textos (las demás se componen solas). */
export const PAGE_CONTENT: Partial<Record<Page, PageSlug>> = { HISTORY: 'history', STADIUM: 'stadium', MEMBERSHIP: 'membership', CONTACT: 'contact' };
/** Texto editable de una página fija en un idioma, como HTML para el análisis SEO; null si la página no tiene texto propio. */
export function pageHtml(page: Page, content: Record<string, unknown> | null | undefined, lang: string): string | null {
  const slug = PAGE_CONTENT[page];
  if (!slug || !content) return null;
  const parts = slug === 'history' || slug === 'stadium' ? ['content', 'p1', 'p2', 'p3'] : slug === 'membership' ? ['description', 'notice'] : ['address', 'schedule'];
  const at = (value: unknown) => { const text = value && typeof value === 'object' ? (value as Record<string, unknown>)[lang] : undefined; return typeof text === 'string' ? text : ''; };
  return parts.map(key => at(content[key])).filter(text => text.trim()).map(text => /^\s*</.test(text) ? text : `<p>${text}</p>`).join('');
}
/** Estados de una noticia (L9): solo las publicadas salen en la web. */
export const NEWS_STATUS = ['draft', 'published'] as const;
export const MEDIA_TYPES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm',
} as const;
