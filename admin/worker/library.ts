// Biblioteca de medios (plan §5.1, L8): listado con «Usado en», texto alternativo ES/EU/EN y borrado bloqueado si el archivo está en uso.
// «Usado en» busca /media/<clave> en todo el contenido (noticias, páginas, patrocinadores, galería y ajustes).
import { PAGE_LABELS } from '../../shared/contentContract';
import { bodyJSON, fail, json } from '../../shared/http';

type Row = { key: string; name: string; type: string; size: number; width: number | null; height: number | null; alt: string; created_at: number; created_by: string | null };
export type Usage = { type: 'news' | 'page' | 'sponsor' | 'category' | 'photo' | 'setting'; id: string; label: string };
type Source = { usage: Usage; text: string };

const SETTING_LABELS: Record<string, string> = {
  home_video_desktop: 'Vídeo de portada (escritorio)', home_video_mobile: 'Vídeo de portada (móvil)',
  promo_video_desktop: 'Vídeo promocional (escritorio)', promo_video_mobile: 'Vídeo promocional (móvil)',
  next_match_ordizia_logo: 'Partido 1: logo de Ordizia', next_match_opponent_logo: 'Partido 1: logo del rival',
  next_match_2_ordizia_logo: 'Partido 2: logo de Ordizia', next_match_2_opponent_logo: 'Partido 2: logo del rival',
  bylaws_url: 'Estatutos',
};
export const BUMP = 'UPDATE content_revision SET version=version+1 WHERE id=1 AND changes()>0';
export const KEY = /^(news-images|gallery|logos|videos)\/[\w.-]{1,200}$/;

/** Primer texto no vacío de un JSON multilingüe guardado como texto. */
export function firstText(value: unknown): string {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (typeof parsed === 'string') return parsed;
    if (parsed && typeof parsed === 'object') for (const lang of ['es', 'eu', 'en']) { const text = (parsed as Record<string, unknown>)[lang]; if (typeof text === 'string' && text.trim()) return text; }
  } catch { /* texto plano */ }
  return typeof value === 'string' ? value : '';
}

export async function contentSources(db: D1Database): Promise<Source[]> {
  const [news, pages, sponsors, categories, photos, settings] = await db.batch<Record<string, string | number | null>>([
    db.prepare('SELECT id, title, image, summary, content FROM news'),
    db.prepare('SELECT slug, content FROM pages_content'),
    db.prepare('SELECT id, name, logo FROM sponsors'),
    db.prepare('SELECT id, title, featured_image FROM gallery_categories'),
    db.prepare('SELECT id, title, url FROM photos'),
    db.prepare('SELECT key, value FROM app_settings'),
  ]);
  const pageLabels: Record<string, string> = PAGE_LABELS;
  return [
    ...news.results.map(row => ({ usage: { type: 'news' as const, id: String(row.id), label: firstText(row.title) || `Noticia ${row.id}` }, text: `${row.image ?? ''}\n${row.summary}\n${row.content}` })),
    ...pages.results.map(row => ({ usage: { type: 'page' as const, id: String(row.slug), label: pageLabels[String(row.slug)] ?? String(row.slug) }, text: String(row.content) })),
    ...sponsors.results.map(row => ({ usage: { type: 'sponsor' as const, id: String(row.id), label: String(row.name) }, text: String(row.logo ?? '') })),
    ...categories.results.map(row => ({ usage: { type: 'category' as const, id: String(row.id), label: String(row.title) }, text: String(row.featured_image ?? '') })),
    ...photos.results.map(row => ({ usage: { type: 'photo' as const, id: String(row.id), label: String(row.title) }, text: String(row.url ?? '') })),
    ...settings.results.map(row => ({ usage: { type: 'setting' as const, id: String(row.key), label: SETTING_LABELS[String(row.key)] ?? String(row.key) }, text: String(row.value ?? '') })),
  ];
}

/** Dónde aparece /media/<key> (sin confundir a.jpg con a.jpg2). */
export function usageOf(key: string, sources: Source[]): Usage[] {
  const pattern = new RegExp(`/media/${key.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\w.-])`);
  return sources.filter(source => pattern.test(source.text)).map(source => source.usage);
}

const decode = (row: Row, sources: Source[]) => ({ ...row, alt: JSON.parse(row.alt) as Record<string, string>, url: `/media/${row.key}`, usedIn: usageOf(row.key, sources) });

export async function listMedia(db: D1Database) {
  const [{ results }, sources] = await Promise.all([db.prepare('SELECT * FROM media ORDER BY created_at DESC, key').all<Row>(), contentSources(db)]);
  return json(results.map(row => decode(row, sources)));
}

/** PATCH ?key=… { alt: { es, eu, en } } o DELETE ?key=… (409 si está en uso). */
export async function mediaItem(request: Request, env: { DB: D1Database; MEDIA: R2Bucket }) {
  const key = new URL(request.url).searchParams.get('key') ?? '';
  if (!KEY.test(key) || key.includes('..')) fail(400, 'invalid');
  const db = env.DB;
  if (request.method === 'PATCH') {
    const body = await bodyJSON(request, 8192);
    const alt = body.alt;
    if (!alt || typeof alt !== 'object' || Array.isArray(alt)) fail(400, 'invalid');
    const clean: Record<string, string> = {};
    for (const [lang, text] of Object.entries(alt as Record<string, unknown>)) {
      if (!['es', 'eu', 'en'].includes(lang) || typeof text !== 'string' || text.length > 300) fail(400, 'invalid');
      if ((text as string).trim()) clean[lang] = (text as string).trim();
    }
    // El alt sale en la web (imagen destacada): cuenta como cambio sin publicar si cambia algo.
    const [result] = await db.batch<Row>([
      db.prepare('UPDATE media SET alt=? WHERE key=? AND alt<>? RETURNING *').bind(JSON.stringify(clean), key, JSON.stringify(clean)),
      db.prepare(BUMP),
    ]);
    const row = result.results[0] ?? await db.prepare('SELECT * FROM media WHERE key=?').bind(key).first<Row>();
    if (!row) fail(404, 'not_found');
    return json(decode(row!, await contentSources(db)));
  }
  if (request.method === 'DELETE') {
    const row = await db.prepare('SELECT key FROM media WHERE key=?').bind(key).first();
    if (!row) fail(404, 'not_found');
    if (usageOf(key, await contentSources(db)).length) fail(409, 'in_use');
    await env.MEDIA.delete(key);
    // readMedia guarda /media/* en la caché del Worker: se quita para que el panel deje de servirlo.
    if (typeof caches !== 'undefined') await caches.default.delete(new URL(`/media/${key}`, request.url).toString()).catch(() => false);
    await db.batch([db.prepare('DELETE FROM media WHERE key=?').bind(key), db.prepare(BUMP)]);
    return json({ deleted: key });
  }
  return fail(405, 'method');
}
