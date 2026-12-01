import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { requireAccess, type AccessEnv } from '../admin/worker/access';
import { ApiError } from '../shared/http';

const TEAM = 'https://equipo.cloudflareaccess.com';
const AUD = 'aud-test';
const env: AccessEnv = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ENVIRONMENT: 'production' };
const enc = (value: object | Uint8Array) => Buffer.from(value instanceof Uint8Array ? value : JSON.stringify(value)).toString('base64url');
let keys: CryptoKeyPair;
let otherKeys: CryptoKeyPair;

async function token(claims: Record<string, unknown> = {}, signer = keys.privateKey, kid = 'kid-1') {
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'RS256', kid, typ: 'JWT' });
  const body = enc({ iss: TEAM, aud: [AUD], email: 'admin@ordizia.test', iat: now, nbf: now - 5, exp: now + 300, ...claims });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${enc(new Uint8Array(sig))}`;
}
const request = (jwt?: string, url = 'https://ordizia-admin.example.workers.dev/api/admin/me') =>
  new Request(url, { headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {} });
async function status(promise: Promise<unknown>) {
  try { await promise; return 200; } catch (error) { return error instanceof ApiError ? error.status : 500; }
}

beforeAll(async () => {
  const params = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  keys = await crypto.subtle.generateKey(params, true, ['sign', 'verify']) as CryptoKeyPair;
  otherKeys = await crypto.subtle.generateKey(params, true, ['sign', 'verify']) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'kid-1', alg: 'RS256' };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    expect(url).toBe(`${TEAM}/cdn-cgi/access/certs`);
    return new Response(JSON.stringify({ keys: [jwk] }));
  }));
});
afterEach(() => vi.clearAllMocks());

describe('requireAccess', () => {
  it('acepta un JWT válido y devuelve el email', async () => {
    await expect(requireAccess(request(await token()), env)).resolves.toEqual({ email: 'admin@ordizia.test' });
  });
  it('rechaza aud incorrecto', async () => expect(await status(requireAccess(request(await token({ aud: ['otro'] })), env))).toBe(403));
  it('rechaza iss incorrecto', async () => expect(await status(requireAccess(request(await token({ iss: 'https://otro.cloudflareaccess.com' })), env))).toBe(403));
  it('rechaza exp caducado', async () => expect(await status(requireAccess(request(await token({ exp: Math.floor(Date.now() / 1000) - 10 })), env))).toBe(403));
  it('rechaza nbf en el futuro', async () => expect(await status(requireAccess(request(await token({ nbf: Math.floor(Date.now() / 1000) + 600 })), env))).toBe(403));
  it('rechaza firma alterada', async () => {
    const jwt = await token();
    const [h, p, s] = jwt.split('.');
    const tampered = `${h}.${enc({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), email: 'intruso@x.test' })}.${s}`;
    expect(await status(requireAccess(request(tampered), env))).toBe(403);
  });
  it('rechaza firma de otra clave', async () => expect(await status(requireAccess(request(await token({}, otherKeys.privateKey)), env))).toBe(403));
  it('rechaza sin cabecera', async () => expect(await status(requireAccess(request(), env))).toBe(403));

  describe('modo de desarrollo', () => {
    const dev: AccessEnv = { ...env, ENVIRONMENT: 'local', ACCESS_DEV_EMAIL: 'dev@localhost' };
    it('funciona en localhost y 127.0.0.1 con ENVIRONMENT=local', async () => {
      await expect(requireAccess(request(undefined, 'http://localhost:8788/api/admin/me'), dev)).resolves.toEqual({ email: 'dev@localhost' });
      await expect(requireAccess(request(undefined, 'http://127.0.0.1:8788/api/admin/me'), dev)).resolves.toEqual({ email: 'dev@localhost' });
    });
    it('rechaza otro host', async () => expect(await status(requireAccess(request(undefined, 'https://ordizia-admin.example.workers.dev/api/admin/me'), dev))).toBe(403));
    it('rechaza otro entorno', async () => expect(await status(requireAccess(request(undefined, 'http://localhost:8788/api/admin/me'), { ...dev, ENVIRONMENT: 'production' }))).toBe(403));
  });
});
