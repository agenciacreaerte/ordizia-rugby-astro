// Adaptado de Ordizia_Rugby/worker/src/content.ts: misma validación (checkedRow), sin Durable Object.
// Cada escritura incrementa content_revision en el mismo batch (plan §3): así se sabe si hay cambios sin publicar.
import { TABLES, PUBLIC_SETTING_KEYS, NEWS_STATUS, type ContentTable } from '../../shared/contentContract';
import { bodyJSON, fail, json } from '../../shared/http';
import { baselineStatement, purgeTrash, revisionStatements } from './cms';

const publicKeys = new Set<string>(PUBLIC_SETTING_KEYS);
const isTable = (table: string): table is ContentTable => Object.hasOwn(TABLES, table);
function decode(table: ContentTable, row: Record<string, unknown>) {
  const result = { ...row };
  for (const field of TABLES[table].json) if (typeof result[field] === 'string') result[field] = JSON.parse(result[field] as string);
  return result;
}
export function checkedRow(table: ContentTable, value: unknown, insert: boolean): Record<string, string | number | null> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'invalid');
  const input = value as Record<string, unknown>;
  const schema = TABLES[table];
  const fields: readonly string[] = schema.fields;
  const jsonFields: readonly string[] = schema.json;
  if (!Object.keys(input).length || Object.keys(input).some(key => !fields.includes(key))) fail(400, 'invalid_field');
  if (insert && schema.required.some(key => input[key] === undefined || input[key] === null)) fail(400, 'required');
  if (table === 'app_settings' && !publicKeys.has(String(input.key))) fail(403, 'private_setting');
  const row: Record<string, string | number | null> = {};
  for (const [key, val] of Object.entries(input)) {
    if (jsonFields.includes(key)) {
      if (val !== null && typeof val !== 'object' && typeof val !== 'string') fail(400, 'invalid');
      if (key !== 'content' || table === 'news') {
        if (val && typeof val === 'object' && (Array.isArray(val) || Object.entries(val).some(([lang, text]) => !['es', 'eu', 'en'].includes(lang) || typeof text !== 'string'))) fail(400, 'invalid');
      }
      row[key] = val === null ? null : JSON.stringify(val); continue;
    }
    if (key === 'id' || key === 'category_id') {
      if (val !== null && (!Number.isSafeInteger(val) || Number(val) <= 0)) fail(400, 'invalid_id');
      row[key] = val as number | null; continue;
    }
    if (val !== null && typeof val !== 'string') fail(400, 'invalid');
    row[key] = val as string | null;
  }
  if (table === 'hero' && row.id !== undefined && row.id !== 1) fail(400, 'invalid_id');
  if (table === 'news' && row.status !== undefined && !(NEWS_STATUS as readonly string[]).includes(String(row.status))) fail(400, 'invalid');
  if (table === 'sponsors' && row.tier !== undefined && !['main', 'partner'].includes(String(row.tier))) fail(400, 'invalid');
  if (table === 'news' && row.date !== undefined) {
    const date = String(row.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) fail(400, 'date');
  }
  if (table === 'app_settings' && row.key === 'google_analytics_id' && row.value && !/^G-[A-Z0-9]{4,20}$/.test(String(row.value))) fail(400, 'invalid');
  return row;
}

// changes() es el número de filas del INSERT/UPDATE/DELETE anterior del batch: un PATCH o DELETE que no encuentra la fila no cuenta como cambio.
const BUMP = 'UPDATE content_revision SET version=version+1 WHERE id=1 AND changes()>0';

// Noticias y páginas guardan además una revisión (L9) con el autor; la papelera caducada se vacía al leer las noticias.
export async function content(request: Request, db: D1Database, tableName: string, email = '') {
  if (!isTable(tableName)) return fail(404, 'not_found');
  const table = tableName; const schema = TABLES[table]; const fields: readonly string[] = schema.fields;
  const url = new URL(request.url);
  const filters: string[] = []; const bindings: (string | number)[] = [];
  for (const [field, value] of url.searchParams) {
    if (['select', 'limit', 'order'].includes(field)) continue;
    if (!fields.includes(field) || !value.startsWith('eq.')) fail(400, 'invalid_filter');
    filters.push(`"${field}"=?`); bindings.push(value.slice(3));
  }
  if (request.method === 'GET') {
    if (table === 'news') await purgeTrash(db);
    let projection = url.searchParams.get('select') || '*';
    if (projection !== '*' && projection.split(',').some(field => !fields.includes(field))) fail(400, 'invalid_field');
    if (projection !== '*') projection = projection.split(',').map(field => `"${field}"`).join(',');
    const order = url.searchParams.get('order'); let orderSQL = '';
    if (order) {
      const [field, direction, ...extra] = order.split('.');
      if (!fields.includes(field) || !['asc', 'desc'].includes(direction) || extra.length) fail(400, 'invalid_order');
      orderSQL = ` ORDER BY "${field}" ${direction}`;
    }
    const limit = Number(url.searchParams.get('limit') ?? 1000);
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > 1000) fail(400, 'invalid_limit');
    if (table === 'app_settings') { filters.push(`key IN (${PUBLIC_SETTING_KEYS.map(() => '?').join(',')})`); bindings.push(...PUBLIC_SETTING_KEYS); }
    const result = await db.prepare(`SELECT ${projection} FROM "${table}"${filters.length ? ` WHERE ${filters.join(' AND ')}` : ''}${orderSQL} LIMIT ?`).bind(...bindings, limit).all<Record<string, unknown>>();
    return json(result.results.map(row => decode(table, row)));
  }
  if (request.method === 'POST') {
    const value = await bodyJSON(request); const bulk = value.rows;
    const inputs: unknown[] = Array.isArray(bulk) ? bulk : [value];
    if (!inputs.length || inputs.length > 100 || (bulk && table !== 'app_settings')) fail(400, 'invalid');
    const upsert = request.headers.get('Prefer')?.includes('resolution=merge-duplicates');
    const statements = inputs.map(input => {
      const row = checkedRow(table, input, true); const keys = Object.keys(row);
      const updateKeys = keys.filter(key => key !== schema.key);
      const conflict = upsert && keys.includes(schema.key) ? ` ON CONFLICT("${schema.key}") DO ${updateKeys.length ? `UPDATE SET ${updateKeys.map(key => `"${key}"=excluded."${key}"`).join(',')}` : 'NOTHING'}` : '';
      return db.prepare(`INSERT INTO "${table}" (${keys.map(key => `"${key}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})${conflict} RETURNING *`).bind(...Object.values(row));
    });
    statements.push(db.prepare('UPDATE content_revision SET version=version+1 WHERE id=1'));
    // last_insert_rowid() sigue siendo el de la noticia: el UPDATE anterior no inserta filas.
    if (table === 'news') statements.push(...revisionStatements(db, 'news', 'id=last_insert_rowid()', [], email));
    const slugs = table === 'pages_content' ? inputs.map(input => String((input as Record<string, unknown>).slug)) : [];
    for (const slug of slugs) statements.push(...revisionStatements(db, 'page', 'slug=?', [slug], email));
    const baselines = slugs.map(slug => baselineStatement(db, 'page', 'slug=?', [slug]));
    const results = await db.batch<Record<string, unknown>>([...baselines, ...statements]);
    return json(results.slice(baselines.length, baselines.length + inputs.length).flatMap(result => result.results.map(row => decode(table, row))), 201);
  }
  if (!['PATCH', 'DELETE'].includes(request.method)) fail(405, 'method');
  if (filters.length !== 1 || !url.searchParams.has(schema.key)) fail(400, 'invalid_filter');
  if (table === 'app_settings') fail(405, 'method'); // Los ajustes solo usan upserts validados.
  let statement: D1PreparedStatement;
  if (request.method === 'DELETE') statement = db.prepare(`DELETE FROM "${table}" WHERE ${filters[0]} RETURNING *`).bind(...bindings);
  else {
    const row = checkedRow(table, await bodyJSON(request), false); if (schema.key in row) fail(400, 'immutable_id');
    const keys = Object.keys(row);
    statement = db.prepare(`UPDATE "${table}" SET ${keys.map(key => `"${key}"=?`).join(',')} WHERE ${filters[0]} RETURNING *`).bind(...Object.values(row), ...bindings);
  }
  const kind = request.method === 'PATCH' && (table === 'news' || table === 'pages_content') ? (table === 'news' ? 'news' : 'page') : null;
  const [result] = (await db.batch<Record<string, unknown>>([
    ...(kind ? [baselineStatement(db, kind, filters[0], bindings)] : []), statement, db.prepare(BUMP),
    ...(kind ? revisionStatements(db, kind, filters[0], bindings, email) : []),
  ])).slice(kind ? 1 : 0);
  if (result.results.length !== 1) fail(404, 'not_found');
  return json(result.results.map(row => decode(table, row)));
}
