// «Solicitudes» del panel: GET /api/admin/requests (borra las tramitadas hace más de 90 días, D3) y PATCH para tramitar.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../admin/worker/index';
import { RETENTION_MS } from '../admin/worker/requests';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const ORIGIN = 'http://127.0.0.1:8788';
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const call = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== 'GET') headers.set('Origin', ORIGIN);
  return worker.fetch(new Request(ORIGIN + path, { ...init, headers }), env, ctx);
};
const patch = (id: string, body: unknown) => call(`/api/admin/requests/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const insert = (id: string, status: string, handledAt: number | null) => env.DB.prepare(
  "INSERT INTO form_requests(id,kind,created_at,name,email,data,status,handled_at,handled_by,mail_status) VALUES(?,'membership',?,?,?,?,?,?,?,'disabled')",
).bind(id, Date.now() - 1000, 'Ane Prueba', 'ane@example.com', JSON.stringify({ dni: '00000000T', iban: 'ES9121000418450200051332' }), status, handledAt, handledAt ? 'otro@localhost' : null).run();

const NEW = '00000000-0000-4000-8000-000000000001';
const OLD = '00000000-0000-4000-8000-000000000002';
const RECENT = '00000000-0000-4000-8000-000000000003';

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath: 'admin/wrangler.jsonc', persist: false });
  env = { ...proxy.env, ENVIRONMENT: 'local', ACCESS_DEV_EMAIL: 'dev@localhost', PUBLISH_MODE: 'local' };
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  await env.DB.prepare(sql.match(/^CREATE TABLE form_requests [\s\S]*?\);$/m)![0]).run();
  await insert(NEW, 'new', null);
  await insert(OLD, 'handled', Date.now() - RETENTION_MS - 60000);
  await insert(RECENT, 'handled', Date.now() - RETENTION_MS + 86400000);
});
afterAll(async () => proxy?.dispose());

describe('/api/admin/requests', () => {
  it('al listar borra las tramitadas hace más de 90 días y conserva las recientes', async () => {
    const response = await call('/api/admin/requests?status=handled');
    expect(response.status).toBe(200);
    const body = await response.json() as any;
    expect(body.requests.map((r: any) => r.id)).toEqual([RECENT]);
    expect(body.counts).toEqual({ new: 1, handled: 1 });
    expect(await env.DB.prepare('SELECT id FROM form_requests WHERE id=?').bind(OLD).first()).toBeNull();
  });
  it('lista las nuevas con todos los campos decodificados', async () => {
    const body = await (await call('/api/admin/requests?status=new')).json() as any;
    expect(body.requests).toHaveLength(1);
    expect(body.requests[0]).toMatchObject({ id: NEW, kind: 'membership', status: 'new', mail_status: 'disabled', data: { dni: '00000000T', iban: 'ES9121000418450200051332' } });
  });
  it('filtro no válido → 400', async () => {
    expect((await call('/api/admin/requests?status=otra')).status).toBe(400);
  });
  it('marcar como tramitada guarda handled_by con el email de Access', async () => {
    const response = await patch(NEW, { status: 'handled' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: NEW, status: 'handled', handled_by: 'dev@localhost', handled_at: expect.any(Number) });
    expect((await patch(NEW, { status: 'handled' })).status).toBe(404);
    expect((await patch(RECENT, { status: 'new' })).status).toBe(400);
  });
  it('PATCH sin el Origin del panel → 403', async () => {
    const response = await worker.fetch(new Request(`${ORIGIN}/api/admin/requests/${RECENT}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{"status":"handled"}' }), env, ctx);
    expect(response.status).toBe(403);
  });
});
