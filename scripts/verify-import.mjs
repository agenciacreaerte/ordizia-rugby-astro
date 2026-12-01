// Verifica la importación LOCAL (plan §10, criterio de L2) o, con ORDIZIA_REMOTE, la REMOTA (C1).
// Uso: node scripts/verify-import.mjs [carpeta prepared]  (usa expected-rows.json, manifest.json y objects/)
//      ORDIZIA_REMOTE=https://ordizia-api.<subdominio>.workers.dev node scripts/verify-import.mjs  → D1 de env.production y /media del Worker desplegado.
// - Recuentos y ajustes de la D1 frente a expected-rows.json.
// - 0 URLs de supabase.co, workers.dev o cloudinary en la D1.
// - La tabla media (biblioteca del panel) tiene una fila por objeto, con su tipo y tamaño.
// - L9: las noticias importadas están publicadas y fuera de la papelera; revisions (≤ 20 por elemento) y seo existen y son válidas.
// - L10: los ajustes traducidos por scripts/apply-translations.mjs (translations-l10.mjs) valen el del volcado o su traducción.
//   Las traducciones de noticias, portada y páginas no cambian ningún recuento (mismas filas; solo campos de idioma).
// - Los objetos descargados por /media del wrangler dev de api (lo arranca si no está en marcha) tienen el SHA-256 de los archivos.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { settings as translatedSettings } from './translations-l10.mjs';

const root = resolve(import.meta.dirname, '..');
const prepared = resolve(process.argv[2] ?? resolve(root, process.env.ORDIZIA_PREPARED ?? '../Ordizia_Rugby/artifacts/migration/prepared'));
const expected = JSON.parse(await readFile(resolve(prepared, 'expected-rows.json'), 'utf8'));
const manifest = JSON.parse(await readFile(resolve(prepared, 'manifest.json'), 'utf8'));
const wrangler = resolve(root, 'node_modules/wrangler/bin/wrangler.js');
const REMOTE = process.env.ORDIZIA_REMOTE?.replace(/\/+$/, '');
const BASE = REMOTE || 'http://127.0.0.1:8787';
const TARGET = REMOTE ? ['--remote', '--env', 'production'] : ['--local', '--persist-to', '.wrangler/state'];
const OLD_MEDIA = 'https://ordizia-api.jbaezfe.workers.dev/media/';
const TABLES = ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content', 'app_settings'];
const errors = [];

function query(sql) {
  const out = execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'ordizia', ...TARGET, '--config', 'api/wrangler.jsonc', '--json', '--command', sql], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out)[0].results;
}

// 1. Recuentos (app_settings sin las hero_*, que no se importan).
const counts = {};
const rows = {};
for (const table of TABLES) {
  rows[table] = query(`SELECT * FROM "${table}"`);
  counts[table] = rows[table].length;
  const want = expected[table].filter(row => table !== 'app_settings' || !row.key.startsWith('hero_')).length;
  if (counts[table] !== want) errors.push(`${table}: ${counts[table]} filas, se esperaban ${want}`);
}
const ids = rows.news.map(row => row.id).sort((a, b) => a - b).join(',');
if (ids !== expected.news.map(row => row.id).sort((a, b) => a - b).join(',')) errors.push('Los IDs de las noticias no coinciden.');

// 2. Ajustes: mismo valor que el volcado, con /media relativo.
const settings = Object.fromEntries(rows.app_settings.map(row => [row.key, row.value]));
let settingsOk = 0;
for (const { key, value } of expected.app_settings) {
  if (key.startsWith('hero_')) continue;
  const want = typeof value === 'string' ? value.replaceAll(OLD_MEDIA, '/media/') : value;
  if (settings[key] !== want && settings[key] !== translatedSettings[key]) errors.push(`app_settings.${key}: ${JSON.stringify(settings[key])} ≠ ${JSON.stringify(want)}`);
  else settingsOk++;
}

// 3. URLs antiguas en cualquier columna.
const dump = JSON.stringify(rows);
const oldUrls = Object.fromEntries(['supabase.co', 'workers.dev', 'cloudinary'].map(text => [text, dump.split(text).length - 1]));
for (const [text, n] of Object.entries(oldUrls)) if (n) errors.push(`${n} apariciones de ${text} en la D1`);

// 4. Biblioteca de medios (L8): una fila de media por objeto del manifiesto, con su tipo y tamaño.
const library = Object.fromEntries(query('SELECT key, type, size FROM media').map(row => [row.key, row]));
let libraryOk = 0;
for (const object of manifest.objects) {
  const row = library[`${object.bucket}/${object.key}`];
  if (!row || row.type !== object.contentType || row.size !== object.bytes) errors.push(`media ${object.bucket}/${object.key}: ${row ? `${row.type} ${row.size}` : 'sin fila'}`);
  else libraryOk++;
}
if (Object.keys(library).length !== manifest.objects.length) errors.push(`media: ${Object.keys(library).length} filas, se esperaban ${manifest.objects.length}`);

// 5. Borradores, papelera, revisiones y SEO (L9, migrations/0003_cms.sql).
const importedIds = new Set(expected.news.map(row => row.id));
const newsState = { published: 0, draft: 0, trashed: 0 };
for (const row of query('SELECT id, status, deleted_at FROM news')) {
  if (row.deleted_at !== null) newsState.trashed++; else newsState[row.status]++;
  if (importedIds.has(row.id) && (row.status !== 'published' || row.deleted_at !== null)) errors.push(`news ${row.id}: ${row.status}${row.deleted_at !== null ? ' en la papelera' : ''}, se esperaba publicada`);
}
const revisions = query("SELECT type, item_id, COUNT(*) AS n FROM revisions GROUP BY type, item_id HAVING n > 20");
for (const row of revisions) errors.push(`revisions ${row.type}/${row.item_id}: ${row.n} versiones (máximo 20)`);
const cms = query('SELECT (SELECT COUNT(*) FROM revisions) AS revisions, (SELECT COUNT(*) FROM seo) AS seo, (SELECT COUNT(*) FROM revisions WHERE NOT json_valid(snapshot)) AS badSnapshots')[0];
if (cms.badSnapshots) errors.push(`revisions: ${cms.badSnapshots} instantáneas no válidas`);

// 6. Objetos por /media.
const up = () => fetch(`${BASE}/api/live`).then(r => r.ok, () => false);
let dev = null;
if (!REMOTE && !(await up())) {
  dev = spawn(process.execPath, [wrangler, 'dev', '--ip', '127.0.0.1', '--port', '8787', '--persist-to', '../.wrangler/state'], { cwd: resolve(root, 'api'), stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise(r => setTimeout(r, 1000));
}
let mediaOk = 0;
try {
  for (const object of manifest.objects) {
    const path = `/media/${object.bucket}/${object.key.split('/').map(encodeURIComponent).join('/')}`;
    const response = await fetch(BASE + path);
    const sha256 = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
    const local = createHash('sha256').update(await readFile(resolve(prepared, object.localPath))).digest('hex');
    const type = response.headers.get('content-type');
    if (response.status !== 200 || sha256 !== local || type !== object.contentType) errors.push(`${path}: ${response.status} ${type} ${sha256 === local ? 'hash OK' : 'hash distinto'}`);
    else mediaOk++;
  }
} finally {
  if (dev) process.platform === 'win32' ? execFileSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }) : dev.kill();
}

console.log(JSON.stringify({ counts, newsIds: ids, settings: `${settingsOk}/${Object.keys(settings).length}`, oldUrls, library: `${libraryOk}/${manifest.objects.length}`, news: newsState, revisions: cms.revisions, seo: cms.seo, media: `${mediaOk}/${manifest.objects.length}` }, null, 2));
if (errors.length) { console.error(`FALLO (${errors.length}):\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log(`OK: importación ${REMOTE ? 'remota' : 'local'} verificada.`);
