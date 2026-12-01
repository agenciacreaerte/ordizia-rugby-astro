// Validación del JWT de Cloudflare Access (plan §4) con WebCrypto, sin dependencias.
import { fail } from '../../shared/http';

export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string; // https://<team>.cloudflareaccess.com (= iss)
  ACCESS_AUD?: string;         // AUD tag de la aplicación de Access
  ENVIRONMENT?: string;
  ACCESS_DEV_EMAIL?: string;   // solo en .dev.vars
}

type Jwk = JsonWebKey & { kid?: string };
const CACHE_MS = 60 * 60 * 1000;
let cache: { url: string; at: number; keys: Jwk[] } | undefined;

const decoder = new TextDecoder();
function b64url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}
const parse = (part: string) => JSON.parse(decoder.decode(b64url(part))) as Record<string, unknown>;

async function keyFor(team: string, kid: string): Promise<Jwk | undefined> {
  const url = `${team}/cdn-cgi/access/certs`;
  const fresh = cache && cache.url === url && Date.now() - cache.at < CACHE_MS;
  let key = fresh ? cache!.keys.find(k => k.kid === kid) : undefined;
  if (key) return key;
  // Clave desconocida o caché caducada: se recarga (las claves rotan cada 6 semanas).
  const response = await fetch(url);
  if (!response.ok) return undefined;
  const body = await response.json() as { keys?: Jwk[] };
  cache = { url, at: Date.now(), keys: Array.isArray(body.keys) ? body.keys : [] };
  return cache.keys.find(k => k.kid === kid);
}

function devMode(request: Request, env: AccessEnv): string | undefined {
  const host = new URL(request.url).hostname;
  if (env.ENVIRONMENT === 'local' && (host === 'localhost' || host === '127.0.0.1') && env.ACCESS_DEV_EMAIL) return env.ACCESS_DEV_EMAIL;
  return undefined;
}

/** Devuelve el email del administrador o lanza ApiError 403. */
export async function requireAccess(request: Request, env: AccessEnv): Promise<{ email: string }> {
  const dev = devMode(request, env);
  if (dev) return { email: dev };
  try {
    const token = request.headers.get('Cf-Access-Jwt-Assertion');
    const team = env.ACCESS_TEAM_DOMAIN?.replace(/\/+$/, '');
    if (!token || !team || !env.ACCESS_AUD) throw 0;
    const parts = token.split('.');
    if (parts.length !== 3) throw 0;
    const header = parse(parts[0]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw 0;
    const jwk = await keyFor(team, header.kid);
    if (!jwk || jwk.kty !== 'RSA') throw 0;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!valid) throw 0;
    const claims = parse(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== team || !aud.includes(env.ACCESS_AUD)) throw 0;
    if (typeof claims.exp !== 'number' || claims.exp <= now) throw 0;
    if (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || claims.nbf > now)) throw 0;
    if (typeof claims.email !== 'string' || !claims.email) throw 0;
    return { email: claims.email };
  } catch {
    return fail(403, 'forbidden');
  }
}
