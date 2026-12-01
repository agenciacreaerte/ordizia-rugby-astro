// Descarga el contenido público del Worker api a web/.content/content.json y los medios a web/public/media/ (ambos fuera de git).
// Uso: node scripts/fetch-content.mjs   (ORDIZIA_API=http://127.0.0.1:8787 por defecto: el wrangler dev local)
// Como scripts/prerender.mjs del proyecto actual, bloquea el build si la exportación no trae noticias.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const web = resolve(import.meta.dirname, '..');
const api = (process.env.ORDIZIA_API ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');

const response = await fetch(`${api}/api/export`).catch(error => { throw new Error(`No se puede leer ${api}/api/export (¿está arrancado «npm run dev:api»?): ${error.message}`); });
if (!response.ok) throw new Error(`${api}/api/export respondió ${response.status}`);
const content = await response.json();
if (content.schemaVersion !== 1 || !content.tables || !content.settings || !Array.isArray(content.media)) throw new Error('Exportación con formato inesperado.');
const news = (content.tables.news ?? []).filter(item => Number.isSafeInteger(item.id) && item.id > 0);
if (!news.length) throw new Error('Publicación bloqueada: la exportación no trae noticias. Revisa los datos antes de publicar.');

const mediaDir = resolve(web, 'public/media');
await rm(mediaDir, { recursive: true, force: true });
let bytes = 0;
for (const key of content.media) {
  if (key.includes('..') || key.startsWith('/') || key.includes('\\')) throw new Error(`Clave de medio no válida: ${key}`);
  const file = await fetch(`${api}/media/${key.split('/').map(encodeURIComponent).join('/')}`);
  if (!file.ok) throw new Error(`/media/${key} respondió ${file.status}`);
  const data = Buffer.from(await file.arrayBuffer());
  const destination = resolve(mediaDir, key);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, data);
  bytes += data.length;
}
await mkdir(resolve(web, '.content'), { recursive: true });
await writeFile(resolve(web, '.content/content.json'), JSON.stringify(content));
console.log(`Contenido: ${news.length} noticias, ${Object.keys(content.settings).length} ajustes; ${content.media.length} medios (${(bytes / 1048576).toFixed(1)} MB).`);
