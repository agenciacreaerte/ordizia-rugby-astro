// sitemap.xml estático: rutas públicas y noticias de la raíz (como scripts/prerender.mjs) + sus versiones /eu y /en existentes (L4),
// sin las marcadas noindex en el panel (L9).
import { pagePaths, type Page } from '../../../shared/routes';
import { SITE_URL } from '../../../shared/seo';
import { news } from '../lib/content';
import { newsAlternates, pageAlternates } from '../lib/alternates';
import { PREFIXED_LANGS } from '../lib/i18n';
import { noindexPaths } from '../lib/meta';

const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

export function GET() {
  const alternates = [...(Object.keys(pagePaths) as Page[]).map(pageAlternates), ...news.map(newsAlternates)];
  const root = alternates.map(item => item['x-default']!);
  const translated = PREFIXED_LANGS.flatMap(lang => alternates.flatMap(item => item[lang] ?? []));
  const noindex = noindexPaths();
  const urls = [...root, ...translated].filter(path => !noindex.has(path)).map(path => `${SITE_URL}${path}`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `\n  <url><loc>${escape(url)}</loc></url>`).join('')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
