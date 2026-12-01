// Adaptado de Ordizia_Rugby/worker/src/media.ts (upload): firmas MIME, 10 MB imágenes / 50 MB vídeo.
// Devuelve una URL relativa /media/... (la web la sirve desde web/public/media tras publicar).
import { MEDIA_TYPES } from '../../shared/contentContract';
import { signatureMatches } from '../../shared/mediaSignature.mjs';
import { fail, json } from '../../shared/http';

const buckets = new Set(['news-images', 'gallery', 'logos', 'videos']);

export async function upload(request: Request, media: R2Bucket, bucket: string) {
  if (request.method !== 'POST') return fail(405, 'method');
  if (!buckets.has(bucket)) fail(400, 'invalid_bucket');
  const type = request.headers.get('content-type') || '';
  const extension = MEDIA_TYPES[type as keyof typeof MEDIA_TYPES];
  const size = Number(request.headers.get('x-upload-size') || request.headers.get('content-length'));
  const max = (bucket === 'videos' ? 50 : 10) * 1024 * 1024;
  if (!extension || type.startsWith('video/') !== (bucket === 'videos') || !Number.isSafeInteger(size) || size < 12 || size > max || !request.body) fail(400, 'invalid_media');
  const reader = request.body!.getReader(); let first = new Uint8Array(0);
  while (first.length < 16) {
    const chunk = await reader.read(); if (chunk.done) break;
    if (first.length + chunk.value.length > size) { await reader.cancel(); fail(413, 'too_large'); }
    const joined = new Uint8Array(first.length + chunk.value.length); joined.set(first); joined.set(chunk.value, first.length); first = joined;
  }
  if (!signatureMatches(type, first.slice(0, 64))) { await reader.cancel(); fail(400, 'invalid_signature'); }
  const path = `${bucket}/${crypto.randomUUID()}.${extension}`;
  const fixed = new FixedLengthStream(size); const writer = fixed.writable.getWriter();
  const pump = (async () => {
    let total = first.length;
    try {
      await writer.write(first);
      while (true) { const chunk = await reader.read(); if (chunk.done) break; total += chunk.value.length; if (total > size) fail(413, 'too_large'); await writer.write(chunk.value); }
      await writer.close();
    } catch (error) { await reader.cancel().catch(() => {}); await writer.abort(error).catch(() => {}); throw error; }
  })();
  const put = media.put(path, fixed.readable, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
  await Promise.all([pump, put]);
  return json({ url: `/media/${path}` }, 201);
}
