// Adaptado de Ordizia_Rugby/scripts/prepare-cloudflare-migration.mjs (plan §10).
// Uso: node scripts/prepare-import.mjs [ruta/a/content.sql] [salida]
// Lee el content.sql preparado (volcado de Supabase) y escribe en .import/ (fuera de git) un SQL para migrations/0001_init.sql:
// - URLs absolutas del Worker antiguo -> /media/... relativas.
// - Sin profiles (la tabla no existe) ni operational.sql.
// - Sin las claves hero_* de app_settings: no están en PUBLIC_SETTING_KEYS y la portada lee la tabla hero.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const DEFAULT_PREPARED = resolve(root, process.env.ORDIZIA_PREPARED ?? '../Ordizia_Rugby/artifacts/migration/prepared');
const OLD_MEDIA = 'https://ordizia-api.jbaezfe.workers.dev/media/';
const source = resolve(process.argv[2] ?? resolve(DEFAULT_PREPARED, 'content.sql'));
const out = resolve(process.argv[3] ?? resolve(root, '.import/content.sql'));
const TABLES = ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content', 'app_settings'];

// Divide en sentencias por ';' fuera de literales '...' (los valores tienen saltos de línea y comillas '').
function statements(sql) {
  const list = []; let start = 0; let quoted = false;
  for (let i = 0; i < sql.length; i++) {
    if (sql[i] === "'") quoted = !quoted;
    else if (sql[i] === ';' && !quoted) { list.push(sql.slice(start, i + 1).trim()); start = i + 1; }
  }
  if (quoted || sql.slice(start).trim()) throw new Error('content.sql mal formado: literal o sentencia sin cerrar.');
  return list.filter(Boolean);
}

const kept = []; const skipped = { profiles: 0, hero_settings: [] }; const counts = {};
for (const statement of statements(await readFile(source, 'utf8'))) {
  if (/^PRAGMA /i.test(statement)) { kept.push(statement); continue; }
  const table = /^INSERT INTO "?([a-z_]+)"?/i.exec(statement)?.[1];
  if (table === 'profiles') { skipped.profiles++; continue; }
  if (!TABLES.includes(table)) throw new Error(`Sentencia inesperada: ${statement.slice(0, 80)}`);
  if (table === 'app_settings') {
    const key = /VALUES \('([^']*)'/.exec(statement)?.[1];
    if (!key) throw new Error('No se pudo leer la clave de app_settings.');
    if (key.startsWith('hero_')) { skipped.hero_settings.push(key); continue; }
  }
  counts[table] = (counts[table] ?? 0) + 1;
  kept.push(statement.replaceAll(OLD_MEDIA, '/media/'));
}
const sql = kept.join('\n') + '\n';
for (const old of ['workers.dev', 'supabase.co', 'cloudinary']) if (sql.includes(old)) throw new Error(`Queda una URL antigua (${old}).`);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, sql);
console.log(JSON.stringify({ out, counts, skipped }));
