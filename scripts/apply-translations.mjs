// L10: escribe en la D1 LOCAL las traducciones de scripts/translations-l10.mjs con la API del panel (admin/worker),
// para que cada cambio de noticia deje su revisión (L9) con el autor traduccion-automatica@local.
// Uso: node scripts/apply-translations.mjs  (idempotente: lo que ya está igual no se toca ni crea revisión).
// Arranca un wrangler dev temporal del panel en 127.0.0.1:8790 (misma D1 local que el de 8788) con ACCESS_DEV_EMAIL = autor.
import { spawn, execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { AUTHOR, hero, news, settings } from './translations-l10.mjs';

const root = resolve(import.meta.dirname, '..');
const wrangler = resolve(root, 'node_modules/wrangler/bin/wrangler.js');
const PORT = 8790;
const BASE = `http://127.0.0.1:${PORT}`;
const api = async (path, init = {}) => {
  const response = await fetch(BASE + path, { ...init, headers: { 'Content-Type': 'application/json', Origin: BASE, ...init.headers } });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${response.status} ${JSON.stringify(body)}`);
  return body;
};
/** Une las traducciones a un campo multilingüe sin tocar los demás idiomas; null si no cambia nada. */
const merge = (current, translated) => {
  const value = current && typeof current === 'object' ? { ...current } : {};
  let changed = false;
  for (const [lang, text] of Object.entries(translated)) if (value[lang] !== text) { value[lang] = text; changed = true; }
  return changed ? value : null;
};

const dev = spawn(process.execPath, [wrangler, 'dev', '--ip', '127.0.0.1', '--port', String(PORT), '--inspector-port', '9330', '--persist-to', '../.wrangler/state', '--var', `ACCESS_DEV_EMAIL:${AUTHOR}`], { cwd: resolve(root, 'admin'), stdio: 'ignore' });
const stop = () => { process.platform === 'win32' ? execFileSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }) : dev.kill(); };
const summary = { news: [], hero: [], settings: [] };
try {
  let me = null;
  for (let i = 0; i < 90 && !me; i++) { me = await api('/api/admin/me').catch(() => null); if (!me) await new Promise(r => setTimeout(r, 1000)); }
  if (me?.email !== AUTHOR) throw new Error(`El panel temporal no usa el autor ${AUTHOR} (${JSON.stringify(me)})`);

  for (const [id, fields] of Object.entries(news)) {
    const [row] = await api(`/api/admin/content/news?id=eq.${id}`);
    if (!row) throw new Error(`No existe la noticia ${id}`);
    const patch = {};
    for (const [field, translated] of Object.entries(fields)) { const value = merge(row[field], translated); if (value) patch[field] = value; }
    if (!Object.keys(patch).length) continue;
    await api(`/api/admin/content/news?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    summary.news.push(`${id}: ${Object.entries(patch).map(([field]) => `${field}(${Object.keys(fields[field]).join('+')})`).join(', ')}`);
  }

  const [heroRow] = await api('/api/admin/content/hero?id=eq.1');
  const heroPatch = {};
  for (const [field, translated] of Object.entries(hero)) { const value = merge(heroRow?.[field], translated); if (value) heroPatch[field] = value; }
  if (Object.keys(heroPatch).length) { await api('/api/admin/content/hero?id=eq.1', { method: 'PATCH', body: JSON.stringify(heroPatch) }); summary.hero = Object.keys(heroPatch); }

  const current = Object.fromEntries((await api('/api/admin/content/app_settings')).map(row => [row.key, row.value]));
  const rows = Object.entries(settings).filter(([key, value]) => current[key] !== value).map(([key, value]) => ({ key, value }));
  if (rows.length) { await api('/api/admin/content/app_settings', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ rows }) }); summary.settings = rows.map(row => row.key); }

  const revisions = await Promise.all(Object.keys(news).map(id => api(`/api/admin/revisions?type=news&id=${id}`)));
  const authored = revisions.flat().filter(revision => revision.author === AUTHOR).length;
  console.log(JSON.stringify({ autor: AUTHOR, actualizado: summary, revisionesDelAutor: authored }, null, 2));
} finally { stop(); }
