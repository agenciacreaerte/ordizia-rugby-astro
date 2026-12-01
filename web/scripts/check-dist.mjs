// Comprueba web/dist (criterio de L3): cada ruta pública y cada noticia tiene un solo <h1>, canonical correcto y JSON-LD válido;
// existe 404.html (noindex, sin canonical); sitemap.xml lista todas las URLs públicas; no hay scripts en línea (CSP script-src 'self');
// los enlaces y recursos internos (/...) existen en dist.
// L4 (idiomas): las 13 rutas existen también en /eu y /en; una noticia solo tiene /eu o /en si tiene título y contenido en ese idioma
// (no puede haber versiones sin traducir); canonical propio de cada versión; <html lang> e inLanguage = idioma de la URL (en la raíz,
// el del texto mostrado con el respaldo es → eu → en); hreflang (es/eu/en/x-default) exacto, recíproco y apuntando a archivos existentes.
// L9 (SEO del panel, content.seo): el <title>, la descripción, og:title/og:description y og:image son los guardados; lo marcado noindex
// lleva <meta name="robots" content="noindex">, sin JSON-LD, y no sale en sitemap.xml.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const web = resolve(import.meta.dirname, '..');
const dist = resolve(web, 'dist');
const SITE = 'https://ordiziarugby.eus';
const PAGES = ['HOME', 'HISTORY', 'STADIUM', 'NEWS', 'LIVE', 'PHOTOS', 'SPONSORS', 'CONTACT', 'MEMBERSHIP', 'PRIVACY', 'COOKIES', 'LEGAL', 'BYLAWS']; // mismo orden que ROUTES
const ROUTES = ['/', '/historia', '/estadio', '/noticias', '/en-directo', '/fotos', '/patrocinadores', '/contacto', '/socios', '/privacidad', '/cookies', '/aviso-legal', '/estatutos'];
const content = JSON.parse(readFileSync(resolve(web, '.content/content.json'), 'utf8'));
const newsItems = content.tables.news.filter(item => Number.isSafeInteger(item.id) && item.id > 0);
const newsIds = newsItems.map(item => item.id);
const errors = [];
const fileFor = path => path === '/' ? join(dist, 'index.html') : join(dist, path, 'index.html');

// Páginas esperadas, calculadas desde content.json sin reutilizar el código de la web.
const LANGS = ['es', 'eu', 'en'];
const loc = (path, lang) => lang === 'es' ? path : `/${lang}${path === '/' ? '' : path}`;
const strict = (value, lang) => typeof value?.[lang] === 'string' && value[lang].trim() !== '';
const copiesEu = (item, lang) => lang !== 'eu' && item.title[lang] === item.title.eu && item.content[lang] === item.content.eu; // copia literal del euskera ≠ traducción
const newsLangs = item => LANGS.filter(lang => strict(item.title, lang) && strict(item.content, lang) && !copiesEu(item, lang));
const seo = (type, id, lang) => content.seo?.[type]?.[String(id)]?.[lang] ?? null;
const expected = new Map(); // ruta → { lang, article, alternates, seo }
ROUTES.forEach((route, index) => {
  const alternates = { ...Object.fromEntries(LANGS.map(lang => [lang, loc(route, lang)])), 'x-default': route };
  for (const lang of LANGS) expected.set(loc(route, lang), { lang, article: false, alternates, seo: seo('page', PAGES[index], lang) });
});
for (const item of newsItems) {
  const root = `/noticias/${item.id}`;
  const langs = newsLangs(item);
  const alternates = { ...Object.fromEntries(langs.map(lang => [lang, loc(root, lang)])), 'x-default': root };
  expected.set(root, { lang: langs[0] ?? 'es', article: true, alternates, seo: seo('news', item.id, langs[0] ?? 'es') });
  for (const lang of langs.filter(lang => lang !== 'es')) expected.set(loc(root, lang), { lang, article: true, alternates, seo: seo('news', item.id, lang) });
}
const foundAlternates = new Map();
const unescape = value => value.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, code) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[code]);
const metaContent = (html, attribute, name) => { const match = html.match(new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`)); return match ? unescape(match[1]) : null; };
let seoChecked = 0;

function checkPage(path, { article = false, lang, alternates, seo }) {
  const file = fileFor(path);
  if (!existsSync(file)) return errors.push(`${path}: falta ${file}`);
  const html = readFileSync(file, 'utf8');
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) errors.push(`${path}: ${h1} <h1>`);
  const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map(match => match[1]);
  const canonical = `${SITE}${path === '/' ? '/' : path}`;
  if (canonicals.length !== 1 || canonicals[0] !== canonical) errors.push(`${path}: canonical ${JSON.stringify(canonicals)} ≠ ${canonical}`);
  const htmlLang = html.match(/<html lang="([^"]*)"/)?.[1];
  if (htmlLang !== lang) errors.push(`${path}: <html lang="${htmlLang}"> ≠ ${lang}`);
  const links = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  const found = Object.fromEntries(links.map(match => [match[1], match[2]]));
  const wantedLinks = Object.fromEntries(Object.entries(alternates).map(([code, target]) => [code, `${SITE}${target}`]));
  if (links.length !== Object.keys(found).length || JSON.stringify(Object.entries(found).sort()) !== JSON.stringify(Object.entries(wantedLinks).sort())) errors.push(`${path}: hreflang ${JSON.stringify(found)} ≠ ${JSON.stringify(wantedLinks)}`);
  for (const target of Object.values(found)) if (!target.startsWith(SITE) || !existsSync(fileFor(target.slice(SITE.length) || '/'))) errors.push(`${path}: hreflang a un archivo inexistente (${target})`);
  if (!found[lang] && !(found['x-default'] === `${SITE}${path}`)) errors.push(`${path}: no se incluye a sí misma en hreflang`);
  foundAlternates.set(path, found);
  if (path !== '/' && canonicals[0]?.endsWith('/')) errors.push(`${path}: canonical con barra final`);
  const schemas = [...html.matchAll(/<script id="site-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (seo?.noindex) { if (schemas.length) errors.push(`${path}: noindex con JSON-LD`); }
  else if (schemas.length !== 1) errors.push(`${path}: ${schemas.length} bloques JSON-LD`);
  else {
    try {
      const data = JSON.parse(schemas[0][1]);
      const page = data['@graph']?.find(node => node['@type'] === (article ? 'NewsArticle' : 'WebPage'));
      if (data['@context'] !== 'https://schema.org' || !data['@graph']?.some(node => node['@type'] === 'SportsOrganization')) errors.push(`${path}: JSON-LD sin club`);
      if (!page || page.url !== canonical || page['@id'] !== canonical || !page.name || !page.description) errors.push(`${path}: JSON-LD de la página incompleto`);
      if (page && page.inLanguage !== lang) errors.push(`${path}: inLanguage ${page.inLanguage} ≠ ${lang}`);
      if (article && (!page?.headline || !page?.datePublished)) errors.push(`${path}: NewsArticle sin headline o datePublished`);
    } catch (error) { errors.push(`${path}: JSON-LD no válido (${error.message})`); }
  }
  for (const property of ['og:title', 'og:description', 'og:url', 'og:image']) if (!new RegExp(`<meta property="${property}" content="[^"]+"`).test(html)) errors.push(`${path}: falta ${property}`);
  if (seo?.noindex) { if (metaContent(html, 'name', 'robots') !== 'noindex') errors.push(`${path}: marcada noindex sin <meta name="robots" content="noindex">`); }
  else if (!/<meta name="robots" content="index, follow/.test(html)) errors.push(`${path}: robots no indexable`);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${path}: sin <title>`);
  if (seo) {
    seoChecked++;
    const title = unescape(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
    if (seo.title && (title !== seo.title || metaContent(html, 'property', 'og:title') !== seo.title)) errors.push(`${path}: <title> u og:title ≠ título SEO (${JSON.stringify(title)})`);
    if (seo.description && (metaContent(html, 'name', 'description') !== seo.description || metaContent(html, 'property', 'og:description') !== seo.description)) errors.push(`${path}: description u og:description ≠ metadescripción SEO`);
    if (seo.image && metaContent(html, 'property', 'og:image') !== new URL(seo.image, SITE).href) errors.push(`${path}: og:image ≠ imagen para redes del SEO`);
  }
}

for (const [path, page] of expected) checkPage(path, page);

// hreflang recíproco: cada versión enlazada declara exactamente el mismo grupo.
for (const [path, found] of foundAlternates) {
  for (const target of Object.values(found)) {
    const other = foundAlternates.get(target.slice(SITE.length) || '/');
    if (other && JSON.stringify(Object.entries(other).sort()) !== JSON.stringify(Object.entries(found).sort())) errors.push(`${path}: hreflang no recíproco con ${target}`);
  }
}

// Sin versiones EU/EN de noticias sin traducir ni páginas de idioma inesperadas.
for (const lang of LANGS.filter(lang => lang !== 'es')) {
  const dir = join(dist, lang, 'noticias');
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir)) {
    if (statSync(join(dir, name)).isDirectory() && !expected.has(`/${lang}/noticias/${name}`)) errors.push(`/${lang}/noticias/${name}: noticia sin traducir a ${lang} (no debe generarse)`);
  }
}

// 404
const notFound = join(dist, '404.html');
if (!existsSync(notFound)) errors.push('Falta 404.html');
else {
  const html = readFileSync(notFound, 'utf8');
  if (!/<meta name="robots" content="noindex/.test(html)) errors.push('404.html sin noindex');
  if (/rel="canonical"/.test(html)) errors.push('404.html con canonical');
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) errors.push('404.html sin un solo <h1>');
}

// Sitemap
const sitemapFile = join(dist, 'sitemap.xml');
const wanted = [...expected].filter(([, page]) => !page.seo?.noindex).map(([path]) => `${SITE}${path}`);
if (!existsSync(sitemapFile)) errors.push('Falta sitemap.xml');
else {
  const locs = [...readFileSync(sitemapFile, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  for (const url of wanted) if (!locs.includes(url)) errors.push(`sitemap.xml: falta ${url}`);
  for (const url of locs) if (!wanted.includes(url)) errors.push(`sitemap.xml: sobra ${url}`);
}
if (!existsSync(join(dist, 'robots.txt'))) errors.push('Falta robots.txt');

// PWA retirada (L7): solo el kill-switch sw.js y el .htaccess de Plesk.
if (!existsSync(join(dist, 'sw.js')) || !readFileSync(join(dist, 'sw.js'), 'utf8').includes('registration.unregister()')) errors.push('Falta el kill-switch sw.js');
for (const file of ['manifest.webmanifest', 'offline.html', 'app-shell.html']) if (existsSync(join(dist, file))) errors.push(`Sobra ${file} (PWA retirada)`);
if (!existsSync(join(dist, '.htaccess'))) errors.push('Falta .htaccess (scripts/build-htaccess.mjs)');

// Todos los HTML: scripts en línea y enlaces internos rotos.
const htmlFiles = [];
const walk = dir => { for (const name of readdirSync(dir)) { const full = join(dir, name); if (statSync(full).isDirectory()) walk(full); else if (name.endsWith('.html')) htmlFiles.push(full); } };
walk(dist);
const exists = path => {
  const clean = decodeURIComponent(path.split(/[?#]/)[0]);
  return clean === '/' || existsSync(join(dist, clean)) && statSync(join(dist, clean)).isFile() || existsSync(join(dist, clean, 'index.html'));
};
const missing = new Set();
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/\bsrc=/.test(match[1]) && !/type="application\/ld\+json"/.test(match[1]) && match[2].trim()) errors.push(`${file}: script en línea`);
  }
  if (/\son[a-z]+="/.test(html)) errors.push(`${file}: manejador de eventos en línea`);
  for (const match of html.matchAll(/\s(?:href|src|poster|data-src|data-src-mobile|data-fallback|data-photo)="(\/[^"/][^"]*|\/)"/g)) {
    if (match[1] !== '/admin' && !exists(match[1])) missing.add(match[1]);
  }
}
for (const path of missing) errors.push(`Enlace o recurso interno inexistente: ${path}`);

if (errors.length) { console.error(`check-dist: ${errors.length} errores\n- ${errors.join('\n- ')}`); process.exit(1); }
const prefixOf = path => path.match(/^\/(eu|en)(?:\/|$)/)?.[1] ?? 'es';
const count = lang => [...expected].filter(([path]) => prefixOf(path) === lang).reduce((sum, [, page]) => { sum[page.article ? 1 : 0]++; return sum; }, [0, 0]);
const perLang = LANGS.map(lang => { const [pages, articles] = count(lang); return `${lang === 'es' ? 'raíz (ES)' : `/${lang}`}: ${pages} rutas + ${articles} noticias`; }).join('; ');
console.log(`check-dist OK: ${expected.size} páginas con un <h1>, canonical, lang, JSON-LD y hreflang recíproco (${perLang}); 404.html; sitemap con ${wanted.length} URLs (${expected.size - wanted.length} noindex fuera); SEO del panel comprobado en ${seoChecked} páginas; ${htmlFiles.length} HTML sin scripts en línea ni enlaces internos rotos.`);
