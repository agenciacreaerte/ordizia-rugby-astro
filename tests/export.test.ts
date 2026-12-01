import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../api/src/index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
const call = (method = 'GET') => worker.fetch(new Request('http://127.0.0.1/api/export', { method }), proxy.env);

beforeAll(async () => {
  // D1 y R2 locales en memoria (persist: false); no tocan .wrangler/state.
  proxy = await getPlatformProxy<Env>({ configPath: 'api/wrangler.jsonc', persist: false });
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  for (const table of ['news', 'sponsors', 'instagram_posts', 'gallery_categories', 'photos', 'hero', 'pages_content', 'app_settings']) {
    await proxy.env.DB.prepare(sql.match(new RegExp(`^CREATE TABLE ${table} .*;$`, 'm'))![0]).run();
  }
  await proxy.env.DB.prepare(readFileSync('migrations/0002_media.sql', 'utf8').match(/^CREATE TABLE media [\s\S]*?\);$/m)![0]).run();
  await proxy.env.DB.batch([
    proxy.env.DB.prepare(`INSERT INTO media(key,name,type,size,alt,created_at) VALUES('news-images/a.jpg','a.jpg','image/jpeg',3,'{"es":"Alt ES"}',1),('logos/b.png','b.png','image/png',3,'{}',1)`),
    proxy.env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,image) VALUES(7,'a','{"eu":"Kaixo"}','2026-10-05','{"es":"Resumen"}','{"es":"<p>x</p>"}','/media/news-images/a.jpg')`),
    proxy.env.DB.prepare(`INSERT INTO pages_content(slug,content) VALUES('footer','{"contact":{"phone":"1"}}')`),
    proxy.env.DB.prepare(`INSERT INTO app_settings(key,value) VALUES('live_match_url','https://youtu.be/abc'),('smtp_pass','secreto'),('hero_title','viejo'),('bylaws_url',NULL)`),
  ]);
  await proxy.env.MEDIA.put('news-images/a.jpg', new Uint8Array([1, 2, 3]));
});
afterAll(async () => proxy?.dispose());

describe('GET /api/export', () => {
  it('devuelve las tablas públicas con los JSON ya decodificados', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    const body = await response.json() as any;
    expect(body.schemaVersion).toBe(1);
    expect(body.tables.news).toEqual([{ id: 7, slug: 'a', title: { eu: 'Kaixo' }, date: '2026-10-05', summary: { es: 'Resumen' }, content: { es: '<p>x</p>' }, image: '/media/news-images/a.jpg', created_at: expect.any(String) }]);
    expect(body.tables.pages_content[0]).toMatchObject({ slug: 'footer', content: { contact: { phone: '1' } } });
    expect(Object.keys(body.tables).sort()).toEqual(['gallery_categories', 'hero', 'instagram_posts', 'news', 'pages_content', 'photos', 'sponsors']);
  });
  it('solo exporta ajustes de PUBLIC_SETTING_KEYS', async () => {
    const body = await (await call()).json() as any;
    expect(body.settings).toEqual({ live_match_url: 'https://youtu.be/abc', bylaws_url: '' });
  });
  it('incluye las claves de R2 para copiar /media', async () => {
    const body = await (await call()).json() as any;
    expect(body.media).toEqual(['news-images/a.jpg']);
  });
  it('incluye el alt de la biblioteca solo de los archivos que lo tienen', async () => {
    const body = await (await call()).json() as any;
    expect(body.mediaAlt).toEqual({ '/media/news-images/a.jpg': { es: 'Alt ES' } });
  });
  it('rechaza otros métodos', async () => {
    expect((await call('POST')).status).toBe(404);
  });
});
