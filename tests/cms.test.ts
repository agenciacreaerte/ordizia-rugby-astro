// Borradores, papelera, revisiones y SEO del panel (L9).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../admin/worker/index';
import apiWorker from '../api/src/index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const ORIGIN = 'http://127.0.0.1:8788';
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const call = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== 'GET') headers.set('Origin', ORIGIN);
  return worker.fetch(new Request(ORIGIN + path, { ...init, headers }), env, ctx);
};
const send = (path: string, method: string, body?: unknown) => call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
const revision = async () => (await env.DB.prepare('SELECT version FROM content_revision WHERE id=1').first<{ version: number }>())!.version;
const exported = async () => (await apiWorker.fetch(new Request('http://127.0.0.1/api/export'), env as never)).json() as Promise<any>;
const row = (id: number) => env.DB.prepare('SELECT title, date, summary, content, image, status, deleted_at FROM news WHERE id=?').bind(id).first<Record<string, unknown>>();

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath: 'admin/wrangler.jsonc', persist: false });
  env = { ...proxy.env, ENVIRONMENT: 'local', ACCESS_DEV_EMAIL: 'dev@localhost', PUBLISH_MODE: 'local' };
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  for (const table of ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content', 'app_settings', 'content_revision', 'publications', 'form_requests']) {
    await env.DB.prepare(sql.match(new RegExp(`^CREATE TABLE ${table} [\\s\\S]*?\\);$`, 'm'))![0]).run();
  }
  for (const file of ['0002_media.sql', '0003_cms.sql']) {
    for (const statement of readFileSync(`migrations/${file}`, 'utf8').replace(/--.*$/gm, '').split(/;\s*$/m).map(s => s.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO content_revision VALUES(1,0)'),
    // Noticia importada (sin status: queda publicada por defecto), con caracteres que JSON podría reescribir.
    env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,image) VALUES(1,'importada','{"es":"Crónica «Altamira»","eu":"Kronika"}','2026-11-01','{"es":"Resumen con \\u00e9 y \\"comillas\\""}','{"es":"<p>Texto&nbsp;uno</p>"}','/media/news-images/a.jpg')`),
    env.DB.prepare(`INSERT INTO pages_content(slug,content,updated_at) VALUES('history','{"heroImage":"","content":{"es":"<p>Fundado en 1974</p>"},"p1":{"es":"Uno"}}','2026-01-01T00:00:00.000Z')`),
  ]);
});
afterAll(async () => proxy?.dispose());

describe('migración 0003', () => {
  it('las noticias existentes quedan publicadas y fuera de la papelera', async () => {
    expect(await row(1)).toMatchObject({ status: 'published', deleted_at: null });
  });
});

describe('borradores', () => {
  let id = 0;
  it('crea un borrador: no sale en el export', async () => {
    const response = await send('/api/admin/content/news', 'POST', { slug: 'borrador-1', title: { es: 'Borrador' }, date: '2026-12-01', summary: { es: 'R' }, content: { es: '<p>B</p>' }, status: 'draft' });
    expect(response.status).toBe(201);
    id = ((await response.json()) as any[])[0].id;
    expect((await exported()).tables.news.map((n: any) => n.id)).toEqual([1]);
  });
  it('rechaza un estado desconocido', async () => {
    expect((await send(`/api/admin/content/news?id=eq.${id}`, 'PATCH', { status: 'scheduled' })).status).toBe(400);
  });
  it('al publicarla aparece en el export, sin el campo status', async () => {
    expect((await send(`/api/admin/content/news?id=eq.${id}`, 'PATCH', { status: 'published' })).status).toBe(200);
    const news = (await exported()).tables.news;
    expect(news.map((n: any) => n.id)).toEqual([1, id]);
    expect(news[1]).not.toHaveProperty('status');
  });
});

describe('papelera', () => {
  it('mover a la papelera la saca del export y marca cambios; restaurar devuelve el contenido exacto', async () => {
    const before = await row(1);
    const version = await revision();
    const trashed = await send('/api/admin/news/1/trash', 'POST');
    expect(trashed.status).toBe(200);
    expect(await revision()).toBe(version + 1);
    expect((await exported()).tables.news.some((n: any) => n.id === 1)).toBe(false);
    expect((await send('/api/admin/news/1/trash', 'POST')).status).toBe(404); // ya está en la papelera
    expect((await send('/api/admin/news/1/restore', 'POST')).status).toBe(200);
    expect(await row(1)).toEqual(before);
    expect((await exported()).tables.news.some((n: any) => n.id === 1)).toBe(true);
  });
  it('vaciar la papelera borra la noticia, su SEO y sus revisiones', async () => {
    const [created] = await (await send('/api/admin/content/news', 'POST', { slug: 'a-borrar', title: { es: 'A borrar' }, date: '2026-12-01', summary: {}, content: {} })).json() as any[];
    await send(`/api/admin/seo?type=news&id=${created.id}`, 'PUT', { es: { title: 'SEO', description: '', keyphrase: '', image: null, noindex: false } });
    await send(`/api/admin/news/${created.id}/trash`, 'POST');
    const response = await send('/api/admin/trash', 'DELETE');
    expect(await response.json()).toEqual({ deleted: 1 });
    expect(await row(created.id)).toBeNull();
    const left = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM seo WHERE item_id=?1) AS seo, (SELECT COUNT(*) FROM revisions WHERE type='news' AND item_id=?1) AS revisions").bind(String(created.id)).first();
    expect(left).toEqual({ seo: 0, revisions: 0 });
  });
  it('se vacía sola a los 30 días al leer las noticias', async () => {
    const [created] = await (await send('/api/admin/content/news', 'POST', { slug: 'vieja', title: { es: 'Vieja' }, date: '2026-12-01', summary: {}, content: {} })).json() as any[];
    const [recent] = await (await send('/api/admin/content/news', 'POST', { slug: 'reciente', title: { es: 'Reciente' }, date: '2026-12-01', summary: {}, content: {} })).json() as any[];
    await env.DB.prepare('UPDATE news SET deleted_at=? WHERE id=?').bind(Date.now() - 31 * 86400000, created.id).run();
    await env.DB.prepare('UPDATE news SET deleted_at=? WHERE id=?').bind(Date.now() - 29 * 86400000, recent.id).run();
    const ids = ((await (await call('/api/admin/content/news')).json()) as any[]).map(n => n.id);
    expect(ids).not.toContain(created.id);
    expect(ids).toContain(recent.id);
    await send(`/api/admin/news/${recent.id}/restore`, 'POST');
  });
});

describe('revisiones', () => {
  let imported: Record<string, unknown> | null = null;
  it('cada guardado con cambios deja una revisión con autor y fecha; repetir el mismo contenido no', async () => {
    imported = await row(1);
    await send('/api/admin/content/news?id=eq.1', 'PATCH', { title: { es: 'Versión 2', eu: 'Kronika' } });
    await send('/api/admin/content/news?id=eq.1', 'PATCH', { title: { es: 'Versión 2', eu: 'Kronika' } });
    const list = await (await call('/api/admin/revisions?type=news&id=1')).json() as any[];
    // La primera vez se guarda también el estado anterior (la noticia importada), para poder volver a él.
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ author: 'dev@localhost', type: 'news', item_id: '1', snapshot: { title: { es: 'Versión 2', eu: 'Kronika' }, date: '2026-11-01' } });
    expect(list[1]).toMatchObject({ author: 'versión anterior', snapshot: { title: { es: 'Crónica «Altamira»', eu: 'Kronika' } } });
    expect(typeof list[0].created_at).toBe('number');
  });
  it('restaurar una revisión devuelve el contenido exacto y marca cambios', async () => {
    const first = await row(1); // «Versión 2»
    await send('/api/admin/content/news?id=eq.1', 'PATCH', { title: { es: 'Versión 3' }, summary: { es: 'Otro' }, content: { es: '<p>Otro</p>' }, image: null });
    const [latest, previous] = await (await call('/api/admin/revisions?type=news&id=1')).json() as any[];
    expect(latest.snapshot.title).toEqual({ es: 'Versión 3' });
    const version = await revision();
    const response = await send(`/api/admin/revisions/${previous.id}/restore`, 'POST');
    expect(response.status).toBe(200);
    expect(await revision()).toBe(version + 1);
    const restored = await row(1);
    for (const field of ['title', 'summary', 'content']) expect(JSON.parse(String(restored![field]))).toEqual(JSON.parse(String(first![field])));
    expect({ date: restored!.date, image: restored!.image, status: restored!.status }).toEqual({ date: first!.date, image: first!.image, status: first!.status });
    // La restauración queda como la revisión más reciente.
    const [top] = await (await call('/api/admin/revisions?type=news&id=1')).json() as any[];
    expect(top.snapshot).toEqual(previous.snapshot);
  });
  it('restaurar la versión anterior al primer guardado devuelve la noticia importada exacta', async () => {
    const list = await (await call('/api/admin/revisions?type=news&id=1')).json() as any[];
    const baseline = list.at(-1);
    expect(baseline.author).toBe('versión anterior');
    await send(`/api/admin/revisions/${baseline.id}/restore`, 'POST');
    const restored = await row(1);
    for (const field of ['title', 'summary', 'content']) expect(JSON.parse(String(restored![field]))).toEqual(JSON.parse(String(imported![field])));
    expect({ ...restored, title: 0, summary: 0, content: 0 }).toEqual({ ...imported, title: 0, summary: 0, content: 0 });
    // El export (lo que ve la web) es idéntico al de antes de editar.
    const news = (await exported()).tables.news.find((n: any) => n.id === 1);
    expect(news).toMatchObject({ title: { es: 'Crónica «Altamira»', eu: 'Kronika' }, summary: { es: 'Resumen con é y "comillas"' }, content: { es: '<p>Texto&nbsp;uno</p>' }, image: '/media/news-images/a.jpg' });
  });
  it('las páginas también guardan revisiones y se restauran exactas', async () => {
    const original = (await env.DB.prepare("SELECT content FROM pages_content WHERE slug='history'").first<{ content: string }>())!.content;
    await call('/api/admin/content/pages_content', { method: 'POST', body: JSON.stringify({ slug: 'history', content: JSON.parse(original), updated_at: '2026-02-01T00:00:00.000Z' }), headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' } });
    await call('/api/admin/content/pages_content', { method: 'POST', body: JSON.stringify({ slug: 'history', content: { ...JSON.parse(original), p1: { es: 'Cambiado' } }, updated_at: '2026-03-01T00:00:00.000Z' }), headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' } });
    const [, oldest] = await (await call('/api/admin/revisions?type=page&id=history')).json() as any[];
    expect(oldest.snapshot).toEqual(JSON.parse(original));
    await send(`/api/admin/revisions/${oldest.id}/restore`, 'POST');
    const now = (await env.DB.prepare("SELECT content FROM pages_content WHERE slug='history'").first<{ content: string }>())!.content;
    expect(JSON.parse(now)).toEqual(JSON.parse(original));
  });
  it('guarda solo las 20 últimas por elemento', async () => {
    for (let i = 0; i < 23; i++) await send('/api/admin/content/news?id=eq.1', 'PATCH', { summary: { es: `Resumen ${i}` } });
    const list = await (await call('/api/admin/revisions?type=news&id=1')).json() as any[];
    expect(list).toHaveLength(20);
    expect(list[0].snapshot.summary).toEqual({ es: 'Resumen 22' });
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM revisions WHERE type='news' AND item_id='1'").first<{ n: number }>())!.n).toBe(20);
  });
  it('rechaza parámetros no válidos', async () => {
    expect((await call('/api/admin/revisions?type=user&id=1')).status).toBe(400);
    expect((await send('/api/admin/revisions/99999/restore', 'POST')).status).toBe(404);
  });
});

describe('SEO', () => {
  const fields = (extra: object = {}) => ({ title: '', description: '', keyphrase: '', image: null, noindex: false, ...extra });
  it('guarda por idioma, sale en el export y cuenta como cambio sin publicar', async () => {
    const version = await revision();
    const response = await send('/api/admin/seo?type=page&id=HISTORY', 'PUT', { es: fields({ title: 'Historia SEO', description: 'Descripción SEO', keyphrase: 'historia rugby' }), eu: fields({ noindex: true }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ es: fields({ title: 'Historia SEO', description: 'Descripción SEO', keyphrase: 'historia rugby' }), eu: fields({ noindex: true }) });
    expect(await revision()).toBe(version + 1);
    expect((await exported()).seo.page.HISTORY).toEqual({ es: { title: 'Historia SEO', description: 'Descripción SEO' }, eu: { noindex: true } });
  });
  it('cambiar solo la frase clave no marca cambios sin publicar', async () => {
    const version = await revision();
    await send('/api/admin/seo?type=page&id=HISTORY', 'PUT', { es: fields({ title: 'Historia SEO', description: 'Descripción SEO', keyphrase: 'otra' }) });
    expect(await revision()).toBe(version);
  });
  it('vaciar los campos vuelve a los valores por defecto (borra la fila)', async () => {
    await send('/api/admin/seo?type=page&id=HISTORY', 'PUT', { es: fields(), eu: fields() });
    expect(await (await call('/api/admin/seo?type=page&id=HISTORY')).json()).toEqual({});
    expect((await exported()).seo.page).toEqual({});
  });
  it('el SEO de un borrador no se exporta', async () => {
    const [draft] = await (await send('/api/admin/content/news', 'POST', { slug: 'seo-borrador', title: { es: 'B' }, date: '2026-12-01', summary: {}, content: {}, status: 'draft' })).json() as any[];
    await send(`/api/admin/seo?type=news&id=${draft.id}`, 'PUT', { es: fields({ title: 'No debe salir' }) });
    expect((await exported()).seo.news[draft.id]).toBeUndefined();
  });
  it('valida tipo, página, idioma, campos e imagen', async () => {
    expect((await call('/api/admin/seo?type=page&id=ADMIN')).status).toBe(400);
    expect((await send('/api/admin/seo?type=page&id=HOME', 'PUT', { fr: fields() })).status).toBe(400);
    expect((await send('/api/admin/seo?type=page&id=HOME', 'PUT', { es: { ...fields(), extra: 1 } })).status).toBe(400);
    expect((await send('/api/admin/seo?type=page&id=HOME', 'PUT', { es: fields({ image: 'javascript:alert(1)' }) })).status).toBe(400);
    expect((await send('/api/admin/seo?type=page&id=HOME', 'PUT', { es: fields({ title: 'x'.repeat(121) }) })).status).toBe(400);
    expect((await send('/api/admin/seo?type=news&id=99999', 'PUT', { es: fields() })).status).toBe(404);
  });
});

describe('Escritorio', () => {
  it('muestra los borradores y los avisos SEO (rojo o sin metadescripción)', async () => {
    await env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,status) VALUES(500,'sin-resumen','{"es":"Sin resumen"}','2026-12-02','{}','{"es":"<p>Hola</p>"}','draft')`).run();
    const body = await (await call('/api/admin/dashboard')).json() as any;
    expect(body.counts.drafts).toBeGreaterThan(0);
    expect(body.drafts.map((d: any) => d.title)).toContain('Sin resumen');
    expect(body.seoWarningsTotal).toBeGreaterThan(0);
    expect(body.seoWarnings.length).toBeLessThanOrEqual(8);
    const all = await (await import('../admin/worker/cms')).seoWarnings(env.DB);
    expect(all).toContainEqual(expect.objectContaining({ type: 'news', id: '500', lang: 'es', missingDescription: true }));
    expect(all.some(w => w.type === 'page')).toBe(true);
  });
});
