// fetch al mismo origen (el Worker admin). Mensajes adaptados de responseError (Ordizia_Rugby/services/supabaseClient.ts):
// nunca se muestra el detalle del servidor, solo un texto según el código.
export type Lang = 'es' | 'eu' | 'en';
export type Localized = Partial<Record<Lang, string>>;
export type Bucket = 'news-images' | 'gallery' | 'logos' | 'videos';

const MESSAGES: Record<string, string> = {
  forbidden: 'No tienes permisos de administración para realizar esta operación',
  origin: 'Petición rechazada: no procede del panel',
  required: 'Faltan datos obligatorios para guardar el contenido',
  invalid_field: 'El contenido contiene un campo que no coincide con la base de datos',
  date: 'La fecha indicada no es válida',
  private_setting: 'Ese ajuste no se puede editar desde el panel',
  not_found: 'El contenido ya no existe. Recarga la sección',
  invalid_media: 'Archivo no admitido: usa JPG, PNG, WebP, GIF o AVIF (máx. 10 MB) o vídeo MP4/WebM (máx. 50 MB)',
  invalid_signature: 'El contenido del archivo no coincide con su tipo',
  too_large: 'El archivo es demasiado grande',
  publish_disabled: 'La publicación no está activada en este entorno',
};

export class AdminError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try { response = await fetch(path, { ...init, credentials: 'same-origin' }); }
  catch { throw new AdminError('Sin conexión con el panel. Inténtalo de nuevo.', 0); }
  if (!response.ok) {
    let code: string | undefined;
    try { const body = await response.json(); if (typeof body?.code === 'string') code = body.code; } catch { /* respuesta no JSON */ }
    const text = (code && MESSAGES[code]) || (code === 'invalid' || code === 'invalid_id' ? 'Revisa los datos: hay un valor no válido' : 'No se ha podido completar la operación');
    throw new AdminError(`${text} (HTTP ${response.status}).`, response.status, code);
  }
  return response.json() as Promise<T>;
}

const jsonInit = (method: string, body: unknown, headers: Record<string, string> = {}): RequestInit =>
  ({ method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const content = (table: string, query = '') => `/api/admin/content/${table}${query ? `?${query}` : ''}`;

export const api = {
  me: () => request<{ email: string }>('/api/admin/me'),
  list: <T>(table: string, query = '') => request<T[]>(content(table, query)),
  insert: <T>(table: string, row: object) => request<T[]>(content(table), jsonInit('POST', row)),
  upsert: <T>(table: string, rows: object | object[]) =>
    request<T[]>(content(table), jsonInit('POST', Array.isArray(rows) ? { rows } : rows, { Prefer: 'resolution=merge-duplicates' })),
  update: <T>(table: string, key: string, id: string | number, row: object) => request<T[]>(content(table, `${key}=eq.${encodeURIComponent(id)}`), jsonInit('PATCH', row)),
  remove: (table: string, key: string, id: string | number) => request<unknown[]>(content(table, `${key}=eq.${encodeURIComponent(id)}`), { method: 'DELETE' }),
  upload: async (bucket: Bucket, file: File) => (await request<{ url: string }>(`/api/admin/media/${bucket}`, {
    method: 'POST', headers: { 'Content-Type': file.type, 'X-Upload-Size': String(file.size) }, body: file, signal: AbortSignal.timeout(90000),
  })).url,
  status: () => request<{ revision: number; published: number | null; pending: boolean; lastAt: number | null; lastBy: string | null; mode: string }>('/api/admin/status'),
  publish: () => request<{ mode: string; revision: number; command?: string }>('/api/admin/publish', { method: 'POST' }),
  requests: (status: 'new' | 'handled') => request<{ requests: FormRequest[]; counts: { new: number; handled: number } }>(`/api/admin/requests?status=${status}`),
  handleRequest: (id: string) => request<FormRequest>(`/api/admin/requests/${id}`, jsonInit('PATCH', { status: 'handled' })),
};

export type FormRequest = {
  id: string; kind: 'contact' | 'membership'; created_at: number; name: string; email: string; data: Record<string, unknown>;
  status: 'new' | 'handled'; handled_at: number | null; handled_by: string | null; mail_status: 'pending' | 'sent' | 'failed' | 'disabled';
};

export const uploadNewsImage = (file: File) => api.upload('news-images', file);
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Error inesperado';
