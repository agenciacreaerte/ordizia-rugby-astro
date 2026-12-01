import { ApiError, fail, json } from '../../shared/http';
import { readMedia } from '../../api/src/media';
import { requireAccess, type AccessEnv } from './access';
import { content } from './content';
import { upload } from './media';
import { publish, status, type PublishEnv } from './publish';
import { handleRequest, listRequests } from './requests';
import { listMedia, mediaItem } from './library';
import { dashboard, search } from './search';
import { emptyTrash, listRevisions, restoreRevision, seoItem, trashNews } from './cms';

export interface Env extends AccessEnv, PublishEnv { DB: D1Database; MEDIA: R2Bucket; ASSETS: Fetcher }

/** En métodos que no son GET/HEAD, Origin debe ser el del propio panel (defensa CSRF, plan §4). */
export function requireSameOrigin(request: Request) {
  if (['GET', 'HEAD'].includes(request.method)) return;
  if (request.headers.get('Origin') !== new URL(request.url).origin) fail(403, 'origin');
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/') && !path.startsWith('/media/')) return env.ASSETS.fetch(request);
    try {
      const { email } = await requireAccess(request, env);
      requireSameOrigin(request);
      if (path.startsWith('/media/')) return await readMedia(request, env, ctx);
      if (path === '/api/admin/me' && request.method === 'GET') return json({ email });
      if (path === '/api/admin/status' && request.method === 'GET') return await status(env);
      if (path === '/api/admin/publish' && request.method === 'POST') return await publish(env, email);
      if (path === '/api/admin/dashboard' && request.method === 'GET') return await dashboard(env);
      if (path === '/api/admin/search' && request.method === 'GET') return await search(request, env.DB);
      if (path === '/api/admin/media' && request.method === 'GET') return await listMedia(env.DB);
      if (path === '/api/admin/media/item') return await mediaItem(request, env);
      if (path === '/api/admin/requests' && request.method === 'GET') return await listRequests(request, env.DB);
      const requestMatch = /^\/api\/admin\/requests\/([a-f0-9-]{36})$/i.exec(path);
      if (requestMatch) return await handleRequest(request, env.DB, requestMatch[1], email);
      const contentMatch = /^\/api\/admin\/content\/([a-z_]+)$/.exec(path);
      if (contentMatch) return await content(request, env.DB, contentMatch[1], email);
      const trashMatch = /^\/api\/admin\/news\/([1-9]\d{0,9})\/(trash|restore)$/.exec(path);
      if (trashMatch && request.method === 'POST') return await trashNews(env.DB, Number(trashMatch[1]), trashMatch[2] as 'trash' | 'restore');
      if (path === '/api/admin/trash' && request.method === 'DELETE') return await emptyTrash(env.DB);
      if (path === '/api/admin/revisions' && request.method === 'GET') return await listRevisions(request, env.DB);
      const revisionMatch = /^\/api\/admin\/revisions\/([1-9]\d{0,9})\/restore$/.exec(path);
      if (revisionMatch && request.method === 'POST') return await restoreRevision(env.DB, Number(revisionMatch[1]), email);
      if (path === '/api/admin/seo') return await seoItem(request, env.DB);
      const mediaMatch = /^\/api\/admin\/media\/([a-z-]+)$/.exec(path);
      if (mediaMatch) return await upload(request, env, mediaMatch[1], email);
      return fail(404, 'not_found');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 503;
      const code = error instanceof ApiError ? error.code : 'unavailable';
      if (!(error instanceof ApiError)) console.error(JSON.stringify({ event: 'admin_error', message: String(error) }));
      return json({ code }, status);
    }
  },
} satisfies ExportedHandler<Env>;
