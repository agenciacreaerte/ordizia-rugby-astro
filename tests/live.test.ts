import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../api/src/index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
const call = () => worker.fetch(new Request('http://127.0.0.1/api/live'), proxy.env);

beforeAll(async () => {
  // D1 local en memoria (persist: false); no toca .wrangler/state.
  proxy = await getPlatformProxy<Env>({ configPath: 'api/wrangler.jsonc', persist: false });
  const create = readFileSync('migrations/0001_init.sql', 'utf8').match(/^CREATE TABLE app_settings .*;$/m)![0];
  await proxy.env.DB.prepare(create).run();
});
afterAll(async () => proxy?.dispose());

describe('GET /api/live', () => {
  it('devuelve 200 con valores vacíos si no hay ajustes', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ live_match_url: '', live_match_2_url: '' });
  });
  it('devuelve las URLs guardadas en app_settings', async () => {
    await proxy.env.DB.prepare("INSERT INTO app_settings(key,value) VALUES('live_match_url','https://www.youtube.com/embed/abc'),('live_match_2_url',NULL),('otra','x')").run();
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ live_match_url: 'https://www.youtube.com/embed/abc', live_match_2_url: '' });
  });
  it('CORS solo para APP_ORIGINS y sin caché', async () => {
    const get = (origin: string) => worker.fetch(new Request('http://127.0.0.1/api/live', { headers: { Origin: origin } }), proxy.env);
    const allowed = await get('http://127.0.0.1:4321');
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('http://127.0.0.1:4321');
    expect(allowed.headers.get('Cache-Control')).toBe('no-store');
    expect(allowed.headers.get('Vary')).toBe('Origin');
    expect((await get('https://otro.example')).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
