// sitemap.xml estático: rutas públicas y noticias de la raíz (como scripts/prerender.mjs) + sus versiones /eu y /en existentes (L4),
// sin las marcadas noindex en el panel (L9). L10: <lastmod> solo cuando hay una fecha real de cambio de contenido:
// noticias = su última revisión o su alta (created_at); portada y /noticias = la noticia modificada más reciente;
// historia, estadio, socios y contacto = la última revisión de su página (pages_content). El resto, sin lastmod.
import { pagePaths, type Page } from '../../../shared/routes';
import { SITE_URL } from '../../../shared/seo';
import { news, updatedAt } from '../lib/content';
import { newsAlternates, pageAlternates, type Alternates } from '../lib/alternates';
import { LANGUAGES } from '../lib/i18n';
import { noindexPaths } from '../lib/meta';

const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
const PAGE_SLUG: Partial<Record<Page, string>> = { HISTORY: 'history', STADIUM: 'stadium', MEMBERSHIP: 'membership', CONTACT: 'contact' };

export function GET() {
  const newsDates = news.map(item => updatedAt('news', item.id, item.created_at));
  const latestNews = newsDates.filter(Boolean).sort().at(-1);
  const groups: { alternates: Alternates; lastmod?: string }[] = [
    ...(Object.keys(pagePaths) as Page[]).map(page => ({
      alternates: pageAlternates(page),
      lastmod: page === 'HOME' || page === 'NEWS' ? latestNews : PAGE_SLUG[page] ? updatedAt('page', PAGE_SLUG[page]!) : undefined,
    })),
    ...news.map((item, index) => ({ alternates: newsAlternates(item), lastmod: newsDates[index] })),
  ];
  const noindex = noindexPaths();
  // Mismo orden que antes: primero todas las URLs de la raíz y después las de /eu y las de /en.
  const entries = LANGUAGES.flatMap(lang => groups.flatMap(group => {
    const path = lang === 'es' ? group.alternates['x-default'] : group.alternates[lang];
    return path && !noindex.has(path) ? [{ url: `${SITE_URL}${path}`, lastmod: group.lastmod }] : [];
  }));
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map(entry => `\n  <url><loc>${escape(entry.url)}</loc>${entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''}</url>`).join('')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
