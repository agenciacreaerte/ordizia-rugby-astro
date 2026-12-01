// Adaptado de Ordizia_Rugby/worker/src/media.ts (readMedia): lectura de R2 con ETag, Range y HEAD.
import { fail, json } from '../../shared/http';
// Admite cualquier Env con MEDIA: lo reutiliza también el Worker admin.
type Env = { MEDIA: R2Bucket };

const BUCKETS = new Set(['logos', 'news-images', 'gallery', 'videos']);

function mediaKey(pathname: string): string {
  let key = '';
  try { key = decodeURIComponent(pathname.slice('/media/'.length)); } catch { fail(404, 'not_found'); }
  if (!BUCKETS.has(key.split('/')[0]) || key.includes('..') || key.includes('\\') || /[\x00-\x1f]/.test(key)) fail(404, 'not_found');
  return key;
}

export async function readMedia(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!['GET', 'HEAD'].includes(request.method)) return json({ code: 'method' }, 405, { Allow: 'GET, HEAD' });
  const key = mediaKey(new URL(request.url).pathname);
  const cache = caches.default;
  if (request.method === 'GET' && !request.headers.has('Range')) {
    const cached = await cache.match(request);
    if (cached) return new Response(cached.body, { status: cached.status, headers: cached.headers });
  }
  const head = await env.MEDIA.head(key);
  if (!head) return fail(404, 'not_found');
  const headers = new Headers({ 'ETag': head.httpEtag, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' });
  head.writeHttpMetadata(headers);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (request.headers.get('If-None-Match')?.split(',').map(s => s.trim()).includes(head.httpEtag)) return new Response(null, { status: 304, headers });
  let offset = 0; let length = head.size; let status = 200;
  const range = request.headers.get('Range'); const ifRange = request.headers.get('If-Range');
  if (range && (!ifRange || ifRange === head.httpEtag)) {
    const unsatisfiable = () => new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${head.size}` } });
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return unsatisfiable();
    if (!match[1]) { length = Math.min(Number(match[2]), head.size); offset = head.size - length; }
    else { offset = Number(match[1]); const end = match[2] ? Math.min(Number(match[2]), head.size - 1) : head.size - 1; length = end - offset + 1; }
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || length <= 0 || offset >= head.size) return unsatisfiable();
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${head.size}`); status = 206;
  }
  headers.set('Content-Length', String(length));
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const object = await env.MEDIA.get(key, { onlyIf: { etagMatches: head.etag }, ...(status === 206 ? { range: { offset, length } } : {}) });
  if (!object || !('body' in object)) return fail(412, 'changed_media');
  const response = new Response(object.body, { status, headers });
  if (status === 200) ctx.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  return response;
}
