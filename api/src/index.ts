import { ApiError, fail, json } from '../../shared/http';
import { readMedia } from './media';
import { exportContent } from './export';
import { allowedOrigin, publicForm, type FormsEnv } from './forms';

export interface Env extends FormsEnv { DB: D1Database; MEDIA: R2Bucket; ENVIRONMENT: string }

const LIVE_KEYS = ['live_match_url', 'live_match_2_url'] as const;

export async function live(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT key, value FROM app_settings WHERE key IN (?, ?)').bind(...LIVE_KEYS).all<{ key: string; value: string | null }>();
  const values = Object.fromEntries(results.map(row => [row.key, row.value ?? '']));
  return json({ live_match_url: values.live_match_url ?? '', live_match_2_url: values.live_match_2_url ?? '' });
}

function errorResponse(error: unknown) {
  const status = error instanceof ApiError ? error.status : 503;
  const code = error instanceof ApiError ? error.code : 'unavailable';
  const field = error instanceof ApiError ? error.field : undefined;
  return json(field ? { code, field } : { code }, status);
}

/** /api/forms con CORS limitado a APP_ORIGINS; los errores también llevan CORS para que la web lea el código. */
async function forms(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const origin = allowedOrigin(request, env);
  if (request.method === 'OPTIONS') {
    if (!origin) return json({ code: 'forbidden' }, 403);
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } });
  }
  let response: Response;
  try { response = await publicForm(request, env, ctx); } catch (error) { response = errorResponse(error); }
  if (origin) { response.headers.set('Access-Control-Allow-Origin', origin); response.headers.set('Vary', 'Origin'); }
  return response;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/api/forms') return await forms(request, env, ctx);
      if (path === '/api/live' && request.method === 'GET') {
        // La web (otro origen) lo sondea cada 60 s: GET simple sin preflight, CORS solo para APP_ORIGINS.
        const response = await live(env);
        const origin = allowedOrigin(request, env);
        if (origin) response.headers.set('Access-Control-Allow-Origin', origin);
        response.headers.set('Vary', 'Origin');
        return response;
      }
      if (path === '/api/export' && request.method === 'GET') return await exportContent(env);
      if (path.startsWith('/media/')) return await readMedia(request, env, ctx);
      return fail(404, 'not_found');
    } catch (error) {
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<Env>;
