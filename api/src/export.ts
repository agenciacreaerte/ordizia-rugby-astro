// GET /api/export: contenido público para el build de la web (plan §1). Solo lectura.
// Tablas y campos de shared/contentContract.ts; ajustes solo de PUBLIC_SETTING_KEYS; claves de R2 para copiar /media;
// mediaAlt: texto alternativo de la biblioteca (tabla media) por URL /media/<clave>, solo de los archivos que lo tienen.
import { json } from '../../shared/http';
import { PUBLIC_SETTING_KEYS, TABLES, type ContentTable } from '../../shared/contentContract';
import type { Env } from './index';

const EXPORTED = ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content'] as const satisfies readonly ContentTable[];

function parseRow(table: ContentTable, row: Record<string, unknown>): Record<string, unknown> {
  const spec = TABLES[table];
  const out: Record<string, unknown> = {};
  for (const field of spec.fields) {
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
    const { results } = await env.DB.prepare(`SELECT ${TABLES[table].fields.join(', ')} FROM ${table} ORDER BY ${TABLES[table].key}`).all<Record<string, unknown>>();
    tables[table] = results.map(row => parseRow(table, row));
  }
  const placeholders = PUBLIC_SETTING_KEYS.map(() => '?').join(', ');
  const { results } = await env.DB.prepare(`SELECT key, value FROM app_settings WHERE key IN (${placeholders})`).bind(...PUBLIC_SETTING_KEYS).all<{ key: string; value: string | null }>();
  const settings = Object.fromEntries(results.map(row => [row.key, row.value ?? '']));
  const alts = await env.DB.prepare("SELECT key, alt FROM media WHERE alt<>'{}' ORDER BY key").all<{ key: string; alt: string }>();
  const mediaAlt = Object.fromEntries(alts.results.map(row => [`/media/${row.key}`, JSON.parse(row.alt) as Record<string, string>]));
  return json({ schemaVersion: 1, exportedAt: new Date().toISOString(), tables, settings, media: await mediaKeys(env.MEDIA), mediaAlt });
}
