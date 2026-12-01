// Biblioteca de medios, búsqueda y Escritorio del panel (L8).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../admin/worker/index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const ORIGIN = 'http://127.0.0.1:8788';
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const call = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== 'GET') headers.set('Origin', ORIGIN);
  return worker.fetch(new Request(ORIGIN + path, { ...init, headers }), env, ctx);
};
const send = (path: string, method: string, body: unknown) => call(path, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
const revision = async () => (await env.DB.prepare('SELECT version FROM content_revision WHERE id=1').first<{ version: number }>())!.version;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath: 'admin/wrangler.jsonc', persist: false });
  env = { ...proxy.env, ENVIRONMENT: 'local', ACCESS_DEV_EMAIL: 'dev@localhost', PUBLISH_MODE: 'local' };
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  for (const table of ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'pages_content', 'app_settings', 'content_revision', 'publications', 'form_requests']) {
    await env.DB.prepare(sql.match(new RegExp(`^CREATE TABLE ${table} [\\s\\S]*?\\);$`, 'm'))![0]).run();
  }
  for (const statement of readFileSync('migrations/0002_media.sql', 'utf8').replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
  for (const statement of readFileSync('migrations/0003_cms.sql', 'utf8').replace(/--.*$/gm, '').split(/;\s*$/m).map(s => s.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO content_revision VALUES(1,0)'),
    env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,image) VALUES(1,'a','{"es":"Victoria en casa","eu":"Garaipena etxean"}','2026-11-01','{"es":"R"}','{"es":"<p><img src=\\"/media/news-images/cuerpo.jpg\\"></p>"}','/media/news-images/portada.jpg')`),
    env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,image) VALUES(2,'b','{"es":"Otra"}','2026-10-01','{"es":"R"}','{"es":"x"}',NULL)`),
    env.DB.prepare(`INSERT INTO sponsors(name,logo,tier) VALUES('Patro','/media/logos/patro.png','main')`),
    env.DB.prepare(`INSERT INTO pages_content(slug,content) VALUES('history','{"heroImage":"/media/news-images/historia.jpg","content":{"es":"Fundado en 1974"}}')`),
    env.DB.prepare(`INSERT INTO form_requests(id,kind,created_at,name,email,data,status,mail_status) VALUES('00000000-0000-4000-8000-000000000001','contact',1,'Miren Zubia','miren@example.com','{}','new','disabled')`),
  ]);
  for (const key of ['news-images/portada.jpg', 'news-images/cuerpo.jpg', 'logos/patro.png', 'news-images/historia.jpg', 'news-images/libre.jpg', 'news-images/portada.jpg2']) {
    await env.MEDIA.put(key, new Uint8Array([1]));
    await env.DB.prepare("INSERT INTO media(key,name,type,size,created_at,created_by) VALUES(?,?,'image/jpeg',1,1,'importación')").bind(key, key.split('/')[1]).run();
  }
});
afterAll(async () => proxy?.dispose());

describe('biblioteca de medios', () => {
  it('lista los archivos con «Usado en» (imagen destacada, cuerpo, logo y página; sin confundir prefijos)', async () => {
    const rows = await (await call('/api/admin/media')).json() as any[];
    const used = Object.fromEntries(rows.map(row => [row.key, row.usedIn.map((u: any) => `${u.type}:${u.id}`)]));
    expect(used).toEqual({
      'news-images/portada.jpg': ['news:1'], 'news-images/cuerpo.jpg': ['news:1'], 'logos/patro.png': ['sponsor:1'],
      'news-images/historia.jpg': ['page:history'], 'news-images/libre.jpg': [], 'news-images/portada.jpg2': [],
    });
    expect(rows.find(row => row.key === 'news-images/portada.jpg')).toMatchObject({ url: '/media/news-images/portada.jpg', alt: {}, usedIn: [{ label: 'Victoria en casa' }] });
  });
  it('guarda el alt e incrementa la revisión solo si cambia', async () => {
    const before = await revision();
    const response = await send('/api/admin/media/item?key=news-images/portada.jpg', 'PATCH', { alt: { es: ' Jugadores celebrando ', eu: 'Jokalariak ospatzen', en: '' } });
    expect(response.status).toBe(200);
    expect((await response.json() as any).alt).toEqual({ es: 'Jugadores celebrando', eu: 'Jokalariak ospatzen' });
    expect(await revision()).toBe(before + 1);
    await send('/api/admin/media/item?key=news-images/portada.jpg', 'PATCH', { alt: { es: 'Jugadores celebrando', eu: 'Jokalariak ospatzen' } });
    expect(await revision()).toBe(before + 1);
  });
  it('rechaza un alt con idioma no válido o una clave fuera de la biblioteca', async () => {
    expect((await send('/api/admin/media/item?key=news-images/portada.jpg', 'PATCH', { alt: { fr: 'x' } })).status).toBe(400);
    expect((await send('/api/admin/media/item?key=../secreto', 'PATCH', { alt: {} })).status).toBe(400);
  });
  it('no deja borrar un archivo en uso (409) y lo conserva en R2', async () => {
    const response = await call('/api/admin/media/item?key=news-images/cuerpo.jpg', { method: 'DELETE' });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ code: 'in_use' });
    expect(await env.MEDIA.head('news-images/cuerpo.jpg')).not.toBeNull();
  });
  it('borra un archivo sin usar de R2 y de la tabla', async () => {
    expect((await call('/api/admin/media/item?key=news-images/libre.jpg', { method: 'DELETE' })).status).toBe(200);
    expect(await env.MEDIA.head('news-images/libre.jpg')).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM media WHERE key='news-images/libre.jpg'").first()).toBeNull();
  });
});

describe('búsqueda global', () => {
  const find = async (q: string) => (await call(`/api/admin/search?q=${encodeURIComponent(q)}`)).json() as Promise<any>;
  it('encuentra una noticia por su título en euskera, sin distinguir mayúsculas', async () => {
    expect((await find('GARAIPENA')).news).toEqual([{ id: 1, title: 'Victoria en casa', titles: { es: 'Victoria en casa', eu: 'Garaipena etxean' }, date: '2026-11-01', status: 'published', trashed: false }]);
  });
  it('busca en páginas, medios y solicitudes', async () => {
    expect((await find('1974')).pages).toEqual([{ slug: 'history', label: 'Historia' }]);
    expect((await find('patro')).media.map((m: any) => m.key)).toEqual(['logos/patro.png']);
    expect((await find('jokalariak')).media.map((m: any) => m.key)).toEqual(['news-images/portada.jpg']);
    expect((await find('zubia')).requests).toMatchObject([{ name: 'Miren Zubia', kind: 'contact', status: 'new' }]);
  });
  it('con menos de 2 caracteres no busca', async () => expect(await find('a')).toEqual({ news: [], pages: [], media: [], requests: [] }));
});

describe('Escritorio', () => {
  it('devuelve los recuentos de D1 y lo último', async () => {
    const body = await (await call('/api/admin/dashboard')).json() as any;
    expect(body.counts).toEqual({ news: 2, drafts: 0, trash: 0, media: 5, sponsors: 1, instagram: 0, photos: 0, requests_new: 1 });
    expect(body.latestNews.map((n: any) => n.title)).toEqual(['Victoria en casa', 'Otra']);
    expect(body.newRequests).toMatchObject([{ name: 'Miren Zubia' }]);
    expect(body.publication).toMatchObject({ pending: true, mode: 'local' });
  });
});
