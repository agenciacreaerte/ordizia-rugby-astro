import { ApiError, fail, json } from '../../shared/http';
import { readMedia } from './media';
import { exportContent } from './export';

export interface Env { DB: D1Database; MEDIA: R2Bucket; ENVIRONMENT: string }

const LIVE_KEYS = ['live_match_url', 'live_match_2_url'] as const;

export async function live(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT key, value FROM app_settings WHERE key IN (?, ?)').bind(...LIVE_KEYS).all<{ key: string; value: string | null }>();
  const values = Object.fromEntries(results.map(row => [row.key, row.value ?? '']));
  return json({ live_match_url: values.live_match_url ?? '', live_match_2_url: values.live_match_2_url ?? '' });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/api/live' && request.method === 'GET') return await live(env);
      if (path === '/api/export' && request.method === 'GET') return await exportContent(env);
      if (path.startsWith('/media/')) return await readMedia(request, env, ctx);
      return fail(404, 'not_found');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 503;
      const code = error instanceof ApiError ? error.code : 'unavailable';
      return json({ code }, status);
    }
  },
} satisfies ExportedHandler<Env>;
