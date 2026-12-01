// sitemap.xml estático: rutas públicas + noticias (como scripts/prerender.mjs).
import { pagePaths } from '../../../shared/routes';
import { SITE_URL } from '../../../shared/seo';
import { news } from '../lib/content';

const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

export function GET() {
  const urls = [...Object.values(pagePaths), ...news.map(item => `${pagePaths.NEWS}/${item.id}`)].map(path => `${SITE_URL}${path}`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `\n  <url><loc>${escape(url)}</loc></url>`).join('')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
