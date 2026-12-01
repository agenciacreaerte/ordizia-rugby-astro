// GET /api/export: contenido público para el build de la web (plan §1). Solo lectura.
// Tablas y campos de shared/contentContract.ts; ajustes solo de PUBLIC_SETTING_KEYS; claves de R2 para copiar /media;
// mediaAlt: texto alternativo de la biblioteca (tabla media) por URL /media/<clave>, solo de los archivos que lo tienen.
// L9: solo las noticias publicadas y fuera de la papelera (sin el campo status); seo: título, descripción, imagen y noindex por
// noticia (publicada) y página fija, en cada idioma: { news: { "<id>": { es: {...} } }, page: { HOME: { eu: {...} } } }.
// L10: updated = fecha ISO de la última revisión guardada de cada noticia publicada y de cada página (pages_content.slug), para
// el lastmod del sitemap y dateModified: { news: { "<id>": "2026-12-01T…" }, page: { history: "…" } }.
import { json } from '../../shared/http';
import { PUBLIC_SETTING_KEYS, TABLES, type ContentTable } from '../../shared/contentContract';
import type { Env } from './index';

const EXPORTED = ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content'] as const satisfies readonly ContentTable[];

const PANEL_ONLY = new Set(['status']); // campos del panel que no van a la web
const fieldsOf = (table: ContentTable) => (TABLES[table].fields as readonly string[]).filter(field => !PANEL_ONLY.has(field));
const WHERE: Partial<Record<ContentTable, string>> = { news: "WHERE status='published' AND deleted_at IS NULL" };

function parseRow(table: ContentTable, row: Record<string, unknown>): Record<string, unknown> {
  const spec = TABLES[table];
  const out: Record<string, unknown> = {};
  for (const field of fieldsOf(table)) {
    const value = row[field];
    out[field] = (spec.json as readonly string[]).includes(field) && typeof value === 'string' ? JSON.parse(value) : value ?? null;
  }
  return out;
}

async function mediaKeys(bucket: R2Bucket): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ cursor, limit: 1000 });
    keys.push(...page.objects.map(object => object.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys.sort();
}

export async function exportContent(env: Env): Promise<Response> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const table of EXPORTED) {
    const { results } = await env.DB.prepare(`SELECT ${fieldsOf(table).join(', ')} FROM ${table} ${WHERE[table] ?? ''} ORDER BY ${TABLES[table].key}`).all<Record<string, unknown>>();
    tables[table] = results.map(row => parseRow(table, row));
  }
  const placeholders = PUBLIC_SETTING_KEYS.map(() => '?').join(', ');
  const { results } = await env.DB.prepare(`SELECT key, value FROM app_settings WHERE key IN (${placeholders})`).bind(...PUBLIC_SETTING_KEYS).all<{ key: string; value: string | null }>();
  const settings = Object.fromEntries(results.map(row => [row.key, row.value ?? '']));
  const alts = await env.DB.prepare("SELECT key, alt FROM media WHERE alt<>'{}' ORDER BY key").all<{ key: string; alt: string }>();
  const mediaAlt = Object.fromEntries(alts.results.map(row => [`/media/${row.key}`, JSON.parse(row.alt) as Record<string, string>]));
  const seoRows = await env.DB.prepare(`SELECT type, item_id, lang, title, description, image, noindex FROM seo
    WHERE (title<>'' OR description<>'' OR image IS NOT NULL OR noindex=1)
      AND (type='page' OR item_id IN (SELECT CAST(id AS TEXT) FROM news ${WHERE.news})) ORDER BY type, item_id, lang`)
    .all<{ type: 'news' | 'page'; item_id: string; lang: string; title: string; description: string; image: string | null; noindex: number }>();
  const seo: Record<'news' | 'page', Record<string, Record<string, Record<string, string | boolean>>>> = { news: {}, page: {} };
  for (const row of seoRows.results) {
    const entry: Record<string, string | boolean> = {};
    if (row.title) entry.title = row.title;
    if (row.description) entry.description = row.description;
    if (row.image) entry.image = row.image;
    if (row.noindex) entry.noindex = true;
    (seo[row.type][row.item_id] ??= {})[row.lang] = entry;
  }
  const revised = await env.DB.prepare(`SELECT type, item_id, MAX(created_at) AS at FROM revisions
    WHERE type='page' OR item_id IN (SELECT CAST(id AS TEXT) FROM news ${WHERE.news}) GROUP BY type, item_id ORDER BY type, item_id`)
    .all<{ type: 'news' | 'page'; item_id: string; at: number }>();
  const updated: Record<'news' | 'page', Record<string, string>> = { news: {}, page: {} };
  for (const row of revised.results) updated[row.type][row.item_id] = new Date(row.at).toISOString();
  return json({ schemaVersion: 1, exportedAt: new Date().toISOString(), tables, settings, media: await mediaKeys(env.MEDIA), mediaAlt, seo, updated });
}
