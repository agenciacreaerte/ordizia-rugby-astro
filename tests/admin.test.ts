import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../admin/worker/index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const ORIGIN = 'http://127.0.0.1:8788';
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;

function call(path: string, init: RequestInit & { origin?: string | null } = {}) {
  const headers = new Headers(init.headers);
  if (init.origin !== null && init.method && init.method !== 'GET') headers.set('Origin', init.origin ?? ORIGIN);
  return worker.fetch(new Request(ORIGIN + path, { ...init, headers }), env, ctx);
}
const send = (path: string, method: string, body: unknown, extra: Record<string, string> = {}) =>
  call(path, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...extra } });
const revision = async () => (await env.DB.prepare('SELECT version FROM content_revision WHERE id=1').first<{ version: number }>())!.version;

beforeAll(async () => {
  // D1 y R2 en memoria (persist: false); no tocan .wrangler/state.
  proxy = await getPlatformProxy<Env>({ configPath: 'admin/wrangler.jsonc', persist: false });
  env = { ...proxy.env, ENVIRONMENT: 'local', ACCESS_DEV_EMAIL: 'dev@localhost', PUBLISH_MODE: 'local' };
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  for (const table of ['news', 'app_settings', 'content_revision', 'publications']) {
    await env.DB.prepare(sql.match(new RegExp(`^CREATE TABLE ${table} [\\s\\S]*?\\);$`, 'm'))![0]).run();
  }
  for (const statement of readFileSync('migrations/0003_cms.sql', 'utf8').replace(/--.*$/gm, '').split(/;\s*$/m).map(s => s.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
  await env.DB.prepare('INSERT INTO content_revision VALUES(1,0)').run();
});
afterAll(async () => proxy?.dispose());

const news = { slug: 'prueba-1', title: { es: 'Hola', eu: 'Kaixo' }, date: '2026-12-01', summary: { es: 'R' }, content: { es: '<p>x</p>' }, image: '/media/news-images/a.jpg' };

describe('CRUD /api/admin/content', () => {
  let id = 0;
  it('crea una noticia e incrementa la revisión en el mismo batch', async () => {
    const before = await revision();
    const response = await send('/api/admin/content/news', 'POST', news);
    expect(response.status).toBe(201);
    const [row] = await response.json() as any[];
    expect(row).toMatchObject({ slug: 'prueba-1', title: { es: 'Hola', eu: 'Kaixo' } });
    id = row.id;
    expect(await revision()).toBe(before + 1);
  });
  it('lee la noticia con los JSON decodificados', async () => {
    const rows = await (await call('/api/admin/content/news?order=date.desc')).json() as any[];
    expect(rows.find(row => row.id === id).summary).toEqual({ es: 'R' });
  });
  it('actualiza con PATCH e incrementa la revisión', async () => {
    const before = await revision();
    const response = await send(`/api/admin/content/news?id=eq.${id}`, 'PATCH', { title: { es: 'Adiós' } });
    expect(response.status).toBe(200);
    expect(await revision()).toBe(before + 1);
  });
  it('PATCH de una fila inexistente → 404 sin incrementar la revisión', async () => {
    const before = await revision();
    expect((await send('/api/admin/content/news?id=eq.99999', 'PATCH', { title: { es: 'x' } })).status).toBe(404);
    expect(await revision()).toBe(before);
  });
  it('upsert de ajustes públicos incrementa la revisión una vez', async () => {
    const before = await revision();
    const response = await send('/api/admin/content/app_settings', 'POST', { rows: [{ key: 'bylaws_url', value: '/a.pdf' }, { key: 'live_match_url', value: '' }] }, { Prefer: 'resolution=merge-duplicates' });
    expect(response.status).toBe(201);
    expect(await revision()).toBe(before + 1);
  });
  it('borra con DELETE e incrementa la revisión', async () => {
    const before = await revision();
    expect((await call(`/api/admin/content/news?id=eq.${id}`, { method: 'DELETE' })).status).toBe(200);
    expect(await revision()).toBe(before + 1);
  });

  describe('validación (sin escribir ni incrementar la revisión)', () => {
    const cases: [string, string, unknown, number, string][] = [
      ['tabla desconocida', 'profiles', { id: 1 }, 404, 'not_found'],
      ['campo fuera del contrato', 'news', { ...news, extra: 1 }, 400, 'invalid_field'],
      ['falta un obligatorio', 'news', { ...news, title: undefined }, 400, 'required'],
      ['JSON multilingüe con idioma no válido', 'news', { ...news, slug: 'b', title: { fr: 'Salut' } }, 400, 'invalid'],
      ['fecha imposible', 'news', { ...news, slug: 'c', date: '2026-02-30' }, 400, 'date'],
      ['ajuste privado', 'app_settings', { key: 'smtp_pass', value: 'x' }, 403, 'private_setting'],
      ['ID de Analytics mal formado', 'app_settings', { key: 'google_analytics_id', value: 'UA-123' }, 400, 'invalid'],
    ];
    for (const [name, table, body, status, code] of cases) {
      it(name, async () => {
        const before = await revision();
        const response = await send(`/api/admin/content/${table}`, 'POST', body);
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ code });
        expect(await revision()).toBe(before);
      });
    }
  });

  describe('Origin', () => {
    it('rechaza POST sin Origin', async () => {
      const response = await call('/api/admin/content/news', { method: 'POST', origin: null, body: JSON.stringify(news), headers: { 'Content-Type': 'application/json' } });
      expect(response.status).toBe(403);
    });
    it('rechaza DELETE con Origin ajeno', async () => {
      expect((await call('/api/admin/content/news?id=eq.1', { method: 'DELETE', origin: 'https://evil.example' })).status).toBe(403);
    });
    it('rechaza la subida con Origin ajeno', async () => {
      expect((await call('/api/admin/media/news-images', { method: 'POST', origin: 'https://evil.example', body: new Uint8Array(20), headers: { 'Content-Type': 'image/png' } })).status).toBe(403);
    });
    it('GET no exige Origin', async () => expect((await call('/api/admin/content/news')).status).toBe(200));
  });

  it('sin modo de desarrollo ni JWT de Access → 403', async () => {
    const response = await worker.fetch(new Request('https://ordizia-admin.example.workers.dev/api/admin/content/news'), env, ctx);
    expect(response.status).toBe(403);
  });
});

describe('POST /api/admin/media/:bucket rechaza', () => {
  const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
  const up = (bucket: string, type: string, bytes: Uint8Array, size = bytes.length) =>
    call(`/api/admin/media/${bucket}`, { method: 'POST', body: bytes, headers: { 'Content-Type': type, 'X-Upload-Size': String(size) } });
  const png = (length: number) => { const bytes = new Uint8Array(length); bytes.set(PNG); return bytes; };
  it('firma que no coincide con el tipo', async () => {
    const response = await up('news-images', 'image/jpeg', png(64));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'invalid_signature' });
  });
  it('tipo no admitido', async () => expect(await (await up('news-images', 'image/svg+xml', png(64))).json()).toEqual({ code: 'invalid_media' }));
  it('vídeo en un bucket de imágenes', async () => expect(await (await up('news-images', 'video/mp4', png(64))).json()).toEqual({ code: 'invalid_media' }));
  it('bucket desconocido', async () => expect(await (await up('privado', 'image/png', png(64))).json()).toEqual({ code: 'invalid_bucket' }));
  it('imagen de más de 10 MB', async () => expect(await (await up('news-images', 'image/png', png(64), 10 * 1024 * 1024 + 1)).json()).toEqual({ code: 'invalid_media' }));
  it('vídeo de más de 50 MB', async () => expect(await (await up('videos', 'video/mp4', png(64), 50 * 1024 * 1024 + 1)).json()).toEqual({ code: 'invalid_media' }));
  it('cuerpo mayor que el tamaño declarado', async () => {
    const response = await up('news-images', 'image/png', png(64), 20);
    expect(response.status).toBe(413);
  });
});

describe('publicación local', () => {
  it('marca cambios sin publicar, registra la publicación y deja de marcarlos', async () => {
    let state = await (await call('/api/admin/status')).json() as any;
    expect(state.pending).toBe(true);
    const response = await call('/api/admin/publish', { method: 'POST' });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ mode: 'local', revision: state.revision, command: 'npm run publish:local' });
    const row = await env.DB.prepare('SELECT target, requested_by FROM publications ORDER BY id DESC').first();
    expect(row).toEqual({ target: 'local', requested_by: 'dev@localhost' });
    state = await (await call('/api/admin/status')).json() as any;
    expect(state.pending).toBe(false);
  });
  it('sin PUBLISH_MODE está desactivado (503)', async () => {
    const response = await worker.fetch(new Request(ORIGIN + '/api/admin/publish', { method: 'POST', headers: { Origin: ORIGIN } }), { ...env, PUBLISH_MODE: undefined }, ctx);
    expect(response.status).toBe(503);
  });
});
