// Borradores, papelera, revisiones y SEO tipo Yoast (plan §5.1, L9).
// - Papelera: news.deleted_at. Se vacía sola a los 30 días al leer las noticias, el Escritorio o al publicar (sin Cron).
// - Revisiones: cada guardado de una noticia o página deja una instantánea leída de D1 (solo si cambió); se guardan las 20 últimas.
// - SEO: tabla seo por noticia o página fija e idioma. Lo que cambia la web (título, descripción, imagen, noindex) cuenta como cambio sin publicar.
import { PAGE_CONTENT, PAGE_LABELS, PAGE_NAMES, pageHtml } from '../../shared/contentContract';
import { bodyJSON, fail, json } from '../../shared/http';
import { pagePaths, type Page } from '../../shared/routes';
import { safeWebUrl } from '../../shared/safeUrls';
import { applySiteSettings, metadataForRoute, newsDefaultMetadata, SITE_URL, withSeo, type SeoFields } from '../../shared/seo';
import { analyze, type Light } from '../../shared/seoAnalysis';
import { checkedRow } from './content';
import { BUMP, firstText } from './library';

export const KEEP_REVISIONS = 20;
export const TRASH_DAYS = 30;
const LANGS = ['es', 'eu', 'en'] as const;
type Lang = (typeof LANGS)[number];
type ItemType = 'news' | 'page';
export const PAGES = Object.keys(pagePaths) as Page[];

// Instantánea de una noticia: los campos de contenido tal como están en D1 (el estado y la papelera no forman parte de la versión).
const NEWS_SNAPSHOT = "json_object('title',json(title),'date',date,'summary',json(summary),'content',json(content),'image',image)";
const TRIM = `DELETE FROM revisions WHERE id IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY type, item_id ORDER BY id DESC) AS n FROM revisions) WHERE n > ${KEEP_REVISIONS})`;

const snapshotSource = (type: ItemType, where: string) => type === 'news'
  ? `SELECT CAST(id AS TEXT) AS item_id, ${NEWS_SNAPSHOT} AS snap FROM news WHERE ${where}`
  : `SELECT slug AS item_id, json(content) AS snap FROM pages_content WHERE ${where}`;
export const BASELINE_AUTHOR = 'versión anterior';

/** Antes del primer guardado de un elemento sin historial (p. ej. importado), guarda su estado actual para poder volver a él. */
export function baselineStatement(db: D1Database, type: ItemType, where: string, bindings: unknown[]) {
  return db.prepare(`INSERT INTO revisions(type, item_id, snapshot, author, created_at) SELECT ?, s.item_id, s.snap, ?, ? FROM (${snapshotSource(type, where)}) AS s
    WHERE NOT EXISTS (SELECT 1 FROM revisions r WHERE r.type=? AND r.item_id=s.item_id)`).bind(type, BASELINE_AUTHOR, Date.now(), ...bindings, type);
}

/** Guarda una revisión de las filas que cumplen where (si difiere de la última) y recorta a 20 por elemento. */
export function revisionStatements(db: D1Database, type: ItemType, where: string, bindings: unknown[], author: string) {
  const source = snapshotSource(type, where);
  return [
    db.prepare(`INSERT INTO revisions(type, item_id, snapshot, author, created_at) SELECT ?, s.item_id, s.snap, ?, ? FROM (${source}) AS s
      WHERE s.snap IS NOT (SELECT snapshot FROM revisions r WHERE r.type=? AND r.item_id=s.item_id ORDER BY r.id DESC LIMIT 1)`)
      .bind(type, author || 'desconocido', Date.now(), ...bindings, type),
    db.prepare(TRIM),
  ];
}

/** Borra de verdad las noticias de la papelera (todas o las de más de 30 días), con sus revisiones y su SEO. */
export async function purgeTrash(db: D1Database, all = false) {
  const cutoff = all ? Number.MAX_SAFE_INTEGER : Date.now() - TRASH_DAYS * 86400000;
  const expired = 'SELECT CAST(id AS TEXT) FROM news WHERE deleted_at IS NOT NULL AND deleted_at <= ?';
  const [, , news] = await db.batch([
    db.prepare(`DELETE FROM seo WHERE type='news' AND item_id IN (${expired})`).bind(cutoff),
    db.prepare(`DELETE FROM revisions WHERE type='news' AND item_id IN (${expired})`).bind(cutoff),
    db.prepare('DELETE FROM news WHERE deleted_at IS NOT NULL AND deleted_at <= ?').bind(cutoff),
  ]);
  return news.meta.changes ?? 0;
}

/** POST /api/admin/news/<id>/trash | /restore: mover a la papelera o sacarla. Cuenta como cambio sin publicar. */
export async function trashNews(db: D1Database, id: number, action: 'trash' | 'restore') {
  const statement = action === 'trash'
    ? db.prepare('UPDATE news SET deleted_at=? WHERE id=? AND deleted_at IS NULL RETURNING id, deleted_at').bind(Date.now(), id)
    : db.prepare('UPDATE news SET deleted_at=NULL WHERE id=? AND deleted_at IS NOT NULL RETURNING id, deleted_at').bind(id);
  const [result] = await db.batch<{ id: number; deleted_at: number | null }>([statement, db.prepare(BUMP)]);
  if (result.results.length !== 1) fail(404, 'not_found');
  return json(result.results[0]);
}

/** DELETE /api/admin/trash: vaciar la papelera. No cambia la web (lo que está en la papelera ya no se publica). */
export async function emptyTrash(db: D1Database) {
  return json({ deleted: await purgeTrash(db, true) });
}

function itemFrom(url: URL): { type: ItemType; id: string } {
  const type = url.searchParams.get('type'); const id = url.searchParams.get('id') ?? '';
  if (type === 'news' && /^[1-9]\d{0,9}$/.test(id)) return { type, id };
  if (type === 'page' && (PAGES as string[]).includes(id)) return { type, id };
  if (type === 'page' && Object.hasOwn(PAGE_LABELS, id)) return { type, id };
  return fail(400, 'invalid');
}

type RevisionRow = { id: number; type: ItemType; item_id: string; snapshot: string; author: string; created_at: number };

/** GET /api/admin/revisions?type=news|page&id=…: las 20 últimas versiones, de la más reciente a la más antigua. */
export async function listRevisions(request: Request, db: D1Database) {
  const { type, id } = itemFrom(new URL(request.url));
  const { results } = await db.prepare('SELECT * FROM revisions WHERE type=? AND item_id=? ORDER BY id DESC LIMIT ?').bind(type, id, KEEP_REVISIONS).all<RevisionRow>();
  return json(results.map(row => ({ ...row, snapshot: JSON.parse(row.snapshot) })));
}

/** POST /api/admin/revisions/<id>/restore: vuelve a esa versión (y la guarda como la revisión más reciente). */
export async function restoreRevision(db: D1Database, revisionId: number, email: string) {
  const revision = await db.prepare('SELECT * FROM revisions WHERE id=?').bind(revisionId).first<RevisionRow>();
  if (!revision) return fail(404, 'not_found');
  const snapshot = JSON.parse(revision.snapshot);
  let write: D1PreparedStatement; let extra: D1PreparedStatement[];
  if (revision.type === 'news') {
    const row = checkedRow('news', { title: snapshot.title, date: snapshot.date, summary: snapshot.summary, content: snapshot.content, image: snapshot.image ?? null }, false);
    write = db.prepare('UPDATE news SET title=?, date=?, summary=?, content=?, image=? WHERE id=? RETURNING id')
      .bind(row.title, row.date, row.summary, row.content, row.image, Number(revision.item_id));
    extra = revisionStatements(db, 'news', 'id=?', [Number(revision.item_id)], email);
  } else {
    write = db.prepare('INSERT INTO pages_content(slug, content, updated_at) VALUES(?,?,?) ON CONFLICT(slug) DO UPDATE SET content=excluded.content, updated_at=excluded.updated_at RETURNING slug')
      .bind(revision.item_id, JSON.stringify(snapshot), new Date().toISOString());
    extra = revisionStatements(db, 'page', 'slug=?', [revision.item_id], email);
  }
  const [result] = await db.batch([write, db.prepare(BUMP), ...extra]);
  if (result.results.length !== 1) fail(404, 'not_found');
  return json({ restored: revision.id, type: revision.type, id: revision.item_id, snapshot });
}

type SeoRow = { type: ItemType; item_id: string; lang: Lang; title: string; description: string; keyphrase: string; image: string | null; noindex: number; updated_at: number };
const toFields = (row: SeoRow): SeoFields => ({ title: row.title, description: row.description, keyphrase: row.keyphrase, image: row.image, noindex: Boolean(row.noindex) });
const LIMITS = { title: 120, description: 320, keyphrase: 100 } as const;

function cleanSeo(value: unknown): SeoFields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'invalid');
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !['title', 'description', 'keyphrase', 'image', 'noindex'].includes(key))) fail(400, 'invalid_field');
  const text = (key: keyof typeof LIMITS) => {
    const v = input[key] ?? '';
    if (typeof v !== 'string' || v.length > LIMITS[key]) fail(400, 'invalid');
    return (v as string).replace(/\s+/g, ' ').trim();
  };
  const image = typeof input.image === 'string' ? input.image.trim() : input.image ?? null;
  if (image !== null && (typeof image !== 'string' || (image && !safeWebUrl(image)))) fail(400, 'invalid');
  if (input.noindex !== undefined && typeof input.noindex !== 'boolean') fail(400, 'invalid');
  return { title: text('title'), description: text('description'), keyphrase: text('keyphrase'), image: (image as string | null) || null, noindex: input.noindex === true };
}
const isEmpty = (seo: SeoFields) => !seo.title && !seo.description && !seo.keyphrase && !seo.image && !seo.noindex;
const visibleChange = (a: SeoFields | undefined, b: SeoFields) => (a?.title ?? '') !== b.title || (a?.description ?? '') !== b.description || (a?.image ?? null) !== b.image || Boolean(a?.noindex) !== b.noindex;

/** GET|PUT /api/admin/seo?type=news|page&id=…  PUT { es?: SeoFields, eu?: …, en?: … } (vacío = volver a los valores por defecto). */
export async function seoItem(request: Request, db: D1Database) {
  const { type, id } = itemFrom(new URL(request.url));
  if (type === 'page' && !(PAGES as string[]).includes(id)) fail(400, 'invalid');
  const read = async () => {
    const { results } = await db.prepare('SELECT * FROM seo WHERE type=? AND item_id=?').bind(type, id).all<SeoRow>();
    return Object.fromEntries(results.map(row => [row.lang, toFields(row)])) as Partial<Record<Lang, SeoFields>>;
  };
  if (request.method === 'GET') return json(await read());
  if (request.method !== 'PUT') return fail(405, 'method');
  const body = await bodyJSON(request, 16384);
  if (Object.keys(body).some(lang => !(LANGS as readonly string[]).includes(lang))) fail(400, 'invalid');
  if (type === 'news' && !await db.prepare('SELECT id FROM news WHERE id=?').bind(Number(id)).first()) fail(404, 'not_found');
  const before = await read();
  const now = Date.now(); const statements: D1PreparedStatement[] = []; let bump = false;
  for (const lang of LANGS) {
    if (body[lang] === undefined) continue;
    const seo = cleanSeo(body[lang]);
    if (visibleChange(before[lang], seo)) bump = true;
    statements.push(isEmpty(seo)
      ? db.prepare('DELETE FROM seo WHERE type=? AND item_id=? AND lang=?').bind(type, id, lang)
      : db.prepare(`INSERT INTO seo(type, item_id, lang, title, description, keyphrase, image, noindex, updated_at) VALUES(?,?,?,?,?,?,?,?,?)
          ON CONFLICT(type, item_id, lang) DO UPDATE SET title=excluded.title, description=excluded.description, keyphrase=excluded.keyphrase,
          image=excluded.image, noindex=excluded.noindex, updated_at=excluded.updated_at`).bind(type, id, lang, seo.title, seo.description, seo.keyphrase, seo.image, seo.noindex ? 1 : 0, now));
  }
  if (bump) statements.push(db.prepare('UPDATE content_revision SET version=version+1 WHERE id=1'));
  if (statements.length) await db.batch(statements);
  return json(await read());
}

// Avisos SEO del Escritorio: elementos en rojo o sin metadescripción propia (ni SEO ni resumen).
export type SeoWarning = { type: ItemType; id: string; label: string; lang: Lang; score: Light; missingDescription: boolean };
const strip = (html: unknown) => typeof html === 'string' ? html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
const parse = (text: unknown) => { try { return JSON.parse(String(text)); } catch { return {}; } };
const at = (value: unknown, lang: Lang) => { const text = value && typeof value === 'object' ? (value as Record<string, unknown>)[lang] : undefined; return typeof text === 'string' ? text : ''; };

export async function seoWarnings(db: D1Database): Promise<SeoWarning[]> {
  const [news, pages, seo, settings] = await db.batch<Record<string, string | number | null>>([
    db.prepare('SELECT id, title, summary, content FROM news WHERE deleted_at IS NULL ORDER BY date DESC, id DESC'),
    db.prepare('SELECT slug, content FROM pages_content'),
    db.prepare('SELECT * FROM seo'),
    db.prepare("SELECT key, value FROM app_settings WHERE key IN ('site_title_default','site_description_default')"),
  ]);
  const seoOf = new Map(seo.results.map(row => [`${row.type}/${row.item_id}/${row.lang}`, toFields(row as unknown as SeoRow)]));
  const site = Object.fromEntries(settings.results.map(row => [row.key, String(row.value ?? '')]));
  const siteSettings = { site_title_default: site.site_title_default ?? '', site_description_default: site.site_description_default ?? '', google_analytics_id: '' };
  const contents = Object.fromEntries(pages.results.map(row => [row.slug, parse(row.content)]));
  const warnings: SeoWarning[] = [];
  for (const row of news.results) {
    const title = parse(row.title); const summary = parse(row.summary); const content = parse(row.content);
    for (const lang of LANGS) {
      if (!at(title, lang).trim() || !strip(at(content, lang))) continue; // idioma sin versión en la web
      const fields = seoOf.get(`news/${row.id}/${lang}`);
      const meta = withSeo({ ...newsDefaultMetadata(at(title, lang).trim(), strip(at(summary, lang)), lang, lang === 'es' ? siteSettings.site_title_default : ''), robots: '' }, fields);
      const missingDescription = !fields?.description && !strip(at(summary, lang));
      const { seo: result } = analyze({ lang, title: meta.title, description: missingDescription ? '' : meta.description, keyphrase: fields?.keyphrase ?? '', html: at(content, lang), siteUrl: SITE_URL });
      if (result.score === 'bad' || missingDescription) warnings.push({ type: 'news', id: String(row.id), label: firstText(row.title) || `Noticia ${row.id}`, lang, score: result.score, missingDescription });
    }
  }
  for (const page of PAGES) {
    for (const lang of LANGS) {
      const fields = seoOf.get(`page/${page}/${lang}`);
      const base = metadataForRoute({ page }, lang);
      const meta = withSeo(lang === 'es' ? applySiteSettings(base, page, siteSettings) : base, fields);
      const slug = PAGE_CONTENT[page];
      const { seo: result } = analyze({ lang, title: meta.title, description: meta.description, keyphrase: fields?.keyphrase ?? '', html: pageHtml(page, slug ? contents[slug] : null, lang), siteUrl: SITE_URL });
      if (result.score === 'bad' || !meta.description) warnings.push({ type: 'page', id: page, label: PAGE_NAMES[page], lang, score: result.score, missingDescription: !meta.description });
    }
  }
  return warnings;
}
