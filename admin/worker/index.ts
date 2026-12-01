import { ApiError, fail, json } from '../../shared/http';
import { requireAccess, type AccessEnv } from './access';

export interface Env extends AccessEnv { DB: D1Database; MEDIA: R2Bucket; ASSETS: Fetcher }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      if (path === '/api/admin/me' && request.method === 'GET') return json({ email: (await requireAccess(request, env)).email });
      return fail(404, 'not_found');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 503;
      const code = error instanceof ApiError ? error.code : 'unavailable';
      return json({ code }, status);
    }
  },
} satisfies ExportedHandler<Env>;
