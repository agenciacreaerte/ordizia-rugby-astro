// Comprueba web/dist (criterio de L3): cada ruta pública y cada noticia tiene un solo <h1>, canonical correcto y JSON-LD válido;
// existe 404.html (noindex, sin canonical); sitemap.xml lista todas las URLs públicas; no hay scripts en línea (CSP script-src 'self');
// los enlaces y recursos internos (/...) existen en dist.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const web = resolve(import.meta.dirname, '..');
const dist = resolve(web, 'dist');
const SITE = 'https://ordiziarugby.eus';
const ROUTES = ['/', '/historia', '/estadio', '/noticias', '/en-directo', '/fotos', '/patrocinadores', '/contacto', '/socios', '/privacidad', '/cookies', '/aviso-legal', '/estatutos'];
const content = JSON.parse(readFileSync(resolve(web, '.content/content.json'), 'utf8'));
const newsIds = content.tables.news.map(item => item.id).filter(id => Number.isSafeInteger(id) && id > 0);
const errors = [];
const fileFor = path => path === '/' ? join(dist, 'index.html') : join(dist, path, 'index.html');

function checkPage(path, { article = false } = {}) {
  const file = fileFor(path);
  if (!existsSync(file)) return errors.push(`${path}: falta ${file}`);
  const html = readFileSync(file, 'utf8');
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) errors.push(`${path}: ${h1} <h1>`);
  const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map(match => match[1]);
  const expected = `${SITE}${path === '/' ? '/' : path}`;
  if (canonicals.length !== 1 || canonicals[0] !== expected) errors.push(`${path}: canonical ${JSON.stringify(canonicals)} ≠ ${expected}`);
  if (path !== '/' && canonicals[0]?.endsWith('/')) errors.push(`${path}: canonical con barra final`);
  const schemas = [...html.matchAll(/<script id="site-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (schemas.length !== 1) errors.push(`${path}: ${schemas.length} bloques JSON-LD`);
  else {
    try {
      const data = JSON.parse(schemas[0][1]);
      const page = data['@graph']?.find(node => node['@type'] === (article ? 'NewsArticle' : 'WebPage'));
      if (data['@context'] !== 'https://schema.org' || !data['@graph']?.some(node => node['@type'] === 'SportsOrganization')) errors.push(`${path}: JSON-LD sin club`);
      if (!page || page.url !== expected || page['@id'] !== expected || !page.name || !page.description) errors.push(`${path}: JSON-LD de la página incompleto`);
      if (article && (!page?.headline || !page?.datePublished)) errors.push(`${path}: NewsArticle sin headline o datePublished`);
    } catch (error) { errors.push(`${path}: JSON-LD no válido (${error.message})`); }
  }
  for (const property of ['og:title', 'og:description', 'og:url', 'og:image']) if (!new RegExp(`<meta property="${property}" content="[^"]+"`).test(html)) errors.push(`${path}: falta ${property}`);
  if (!/<meta name="robots" content="index, follow/.test(html)) errors.push(`${path}: robots no indexable`);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${path}: sin <title>`);
}

for (const path of ROUTES) checkPage(path);
for (const id of newsIds) checkPage(`/noticias/${id}`, { article: true });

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
const wanted = [...ROUTES, ...newsIds.map(id => `/noticias/${id}`)].map(path => `${SITE}${path}`);
if (!existsSync(sitemapFile)) errors.push('Falta sitemap.xml');
else {
  const locs = [...readFileSync(sitemapFile, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  for (const url of wanted) if (!locs.includes(url)) errors.push(`sitemap.xml: falta ${url}`);
  for (const url of locs) if (!wanted.includes(url)) errors.push(`sitemap.xml: sobra ${url}`);
}
if (!existsSync(join(dist, 'robots.txt'))) errors.push('Falta robots.txt');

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
console.log(`check-dist OK: ${ROUTES.length} rutas y ${newsIds.length} noticias con un <h1>, canonical y JSON-LD; 404.html; sitemap con ${wanted.length} URLs; ${htmlFiles.length} HTML sin scripts en línea ni enlaces internos rotos.`);
