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
  // 0003 (L9): estado, papelera y SEO.
  const cms = readFileSync('migrations/0003_cms.sql', 'utf8');
  for (const statement of cms.replace(/--.*$/gm, '').split(/;\s*$/m).map(part => part.trim()).filter(Boolean)) await proxy.env.DB.prepare(statement).run();
  await proxy.env.DB.batch([
    proxy.env.DB.prepare(`INSERT INTO media(key,name,type,size,alt,created_at) VALUES('news-images/a.jpg','a.jpg','image/jpeg',3,'{"es":"Alt ES"}',1),('logos/b.png','b.png','image/png',3,'{}',1)`),
    proxy.env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,image) VALUES(7,'a','{"eu":"Kaixo"}','2026-10-05','{"es":"Resumen"}','{"es":"<p>x</p>"}','/media/news-images/a.jpg')`),
    proxy.env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,status) VALUES(8,'b','{"es":"Borrador"}','2026-10-06','{}','{}','draft')`),
    proxy.env.DB.prepare(`INSERT INTO news(id,slug,title,date,summary,content,deleted_at) VALUES(9,'c','{"es":"En la papelera"}','2026-10-07','{}','{}',1)`),
    proxy.env.DB.prepare(`INSERT INTO seo(type,item_id,lang,title,description,keyphrase,image,noindex,updated_at) VALUES
      ('news','7','eu','Kaixo SEO','','frase',NULL,0,1),('news','8','es','De un borrador','','',NULL,0,1),('page','HISTORY','es','','Desc','',NULL,1,1),('page','HOME','en','','','solo frase clave',NULL,0,1)`),
    proxy.env.DB.prepare(`INSERT INTO pages_content(slug,content) VALUES('footer','{"contact":{"phone":"1"}}')`),
    proxy.env.DB.prepare(`INSERT INTO revisions(type,item_id,snapshot,author,created_at) VALUES('news','7','{}','a',1000),('news','7','{}','a',2000),('news','8','{}','a',3000),('page','history','{}','a',4000)`),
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
  it('solo exporta las noticias publicadas y fuera de la papelera (L9)', async () => {
    const body = await (await call()).json() as any;
    expect(body.tables.news.map((row: any) => row.id)).toEqual([7]);
  });
  it('exporta el SEO de las noticias publicadas y de las páginas, sin la frase clave', async () => {
    const body = await (await call()).json() as any;
    expect(body.seo).toEqual({ news: { 7: { eu: { title: 'Kaixo SEO' } } }, page: { HISTORY: { es: { description: 'Desc', noindex: true } } } });
  });
  it('exporta la fecha de la última revisión de las noticias publicadas y de las páginas (L10)', async () => {
    const body = await (await call()).json() as any;
    expect(body.updated).toEqual({ news: { 7: new Date(2000).toISOString() }, page: { history: new Date(4000).toISOString() } });
  });
  it('rechaza otros métodos', async () => {
    expect((await call('POST')).status).toBe(404);
  });
});
