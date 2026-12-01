// Copiado de Ordizia_Rugby/worker/src/security.ts (ApiError, fail, json, bodyJSON, hmac, validEmail).
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly field?: string) { super(code); }
}
export const fail = (status: number, code: string, field?: string): never => { throw new ApiError(status, code, field); };
export const json = (data: unknown, status = 200, headers?: HeadersInit) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
});
export async function bodyJSON(request: Request, maxBytes = 262144): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) fail(415, 'content_type');
  if (Number(request.headers.get('content-length')) > maxBytes) fail(413, 'too_large');
  const reader = request.body?.getReader();
  if (!reader) return fail(400, 'invalid');
  const chunks: Uint8Array[] = []; let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void reader.cancel(); }, 10000);
  try {
    while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length;
      if (size > maxBytes) { await reader.cancel(); fail(413, 'too_large'); } chunks.push(part.value); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    if (timedOut) fail(408, 'timeout');
    const result: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!result || typeof result !== 'object' || Array.isArray(result)) fail(400, 'invalid');
    return result as Record<string, unknown>;
  } catch (error) { if (error instanceof ApiError) throw error; return fail(400, 'invalid'); }
  finally { clearTimeout(timer); }
}
export async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2,'0')).join('');
}
export const validEmail = (value: unknown): value is string => typeof value === 'string' && value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
