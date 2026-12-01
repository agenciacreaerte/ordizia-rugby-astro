// Búsqueda global del panel (Ctrl+K, plan §5.1) y datos del Escritorio.
// La búsqueda no distingue mayúsculas ni tildes y mira las noticias en los tres idiomas.
import { PAGE_LABELS } from '../../shared/contentContract';
import { fail, json } from '../../shared/http';
import { firstText } from './library';
import { status } from './publish';
import { purgeTrash, seoWarnings } from './cms';

const LIMIT = 8;
export const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const plain = (value: unknown): string => {
  if (typeof value === 'string') return value.replace(/<[^>]*>/g, ' ');
  if (value && typeof value === 'object') return Object.values(value).map(plain).join(' ');
  return value === null || value === undefined ? '' : String(value);
};
const parse = (text: unknown) => { try { return JSON.parse(String(text)); } catch { return text; } };

export async function search(request: Request, db: D1Database) {
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim();
  if (q.length > 100) fail(400, 'invalid');
  const needle = fold(q);
  if (needle.length < 2) return json({ news: [], pages: [], media: [], requests: [] });
  const has = (...texts: unknown[]) => texts.some(text => fold(plain(text)).includes(needle));
  const [news, pages, media, requests] = await db.batch<Record<string, string | number | null>>([
    db.prepare('SELECT id, title, summary, date, status, deleted_at FROM news ORDER BY date DESC, id DESC'),
    db.prepare('SELECT slug, content FROM pages_content'),
    db.prepare('SELECT key, name, type, alt FROM media ORDER BY created_at DESC'),
    db.prepare('SELECT id, kind, name, email, status, created_at FROM form_requests ORDER BY created_at DESC LIMIT 500'),
  ]);
  const pageLabels: Record<string, string> = PAGE_LABELS;
  return json({
    news: news.results.map(row => ({ id: row.id, date: row.date, status: row.status, deleted_at: row.deleted_at, title: parse(row.title), summary: parse(row.summary) }))
      .filter(row => has(row.title, row.summary)).slice(0, LIMIT)
      .map(row => ({ id: row.id, title: firstText(row.title), titles: row.title, date: row.date, status: row.status, trashed: row.deleted_at !== null })),
    pages: pages.results.filter(row => has(pageLabels[String(row.slug)] ?? row.slug, parse(row.content))).slice(0, LIMIT)
      .map(row => ({ slug: row.slug, label: pageLabels[String(row.slug)] ?? row.slug })),
    media: media.results.filter(row => has(row.name, row.key, parse(row.alt))).slice(0, LIMIT)
      .map(row => ({ key: row.key, name: row.name, type: row.type })),
    requests: requests.results.filter(row => has(row.name, row.email)).slice(0, LIMIT)
      .map(row => ({ id: row.id, kind: row.kind, name: row.name, status: row.status, created_at: row.created_at })),
  });
}

/** Escritorio: estado de publicación, recuentos y lo último; borradores y avisos SEO (L9). Las cifras salen directamente de D1. */
export async function dashboard(env: { DB: D1Database; PUBLISH_MODE?: string }) {
  const db = env.DB;
  await purgeTrash(db);
  const [counts, latest, newRequests, drafts] = await db.batch<Record<string, string | number | null>>([
    db.prepare(`SELECT (SELECT COUNT(*) FROM news WHERE deleted_at IS NULL) AS news, (SELECT COUNT(*) FROM news WHERE deleted_at IS NULL AND status='draft') AS drafts,
      (SELECT COUNT(*) FROM news WHERE deleted_at IS NOT NULL) AS trash, (SELECT COUNT(*) FROM media) AS media,
      (SELECT COUNT(*) FROM sponsors) AS sponsors, (SELECT COUNT(*) FROM instagram_posts) AS instagram,
      (SELECT COUNT(*) FROM photos) AS photos, (SELECT COUNT(*) FROM form_requests WHERE status='new') AS requests_new`),
    db.prepare('SELECT id, title, date, image, status FROM news WHERE deleted_at IS NULL ORDER BY date DESC, id DESC LIMIT 5'),
    db.prepare("SELECT id, kind, name, created_at FROM form_requests WHERE status='new' ORDER BY created_at DESC LIMIT 5"),
    db.prepare("SELECT id, title, date FROM news WHERE deleted_at IS NULL AND status='draft' ORDER BY date DESC, id DESC LIMIT 5"),
  ]);
  const warnings = await seoWarnings(db);
  const publication = await (await status(env)).json();
  return json({
    publication,
    counts: counts.results[0],
    latestNews: latest.results.map(row => ({ ...row, title: firstText(row.title) })),
    newRequests: newRequests.results,
    drafts: drafts.results.map(row => ({ ...row, title: firstText(row.title) })),
    seoWarnings: warnings.slice(0, 8),
    seoWarningsTotal: warnings.length,
  });
}
