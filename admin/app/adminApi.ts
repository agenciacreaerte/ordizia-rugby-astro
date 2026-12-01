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
  in_use: 'Este archivo se usa en la web. Quítalo de donde aparece antes de borrarlo',
};

export class AdminError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

// Tras cada escritura correcta se avisa a quien escuche (barra superior: «Cambios sin publicar»).
const writeListeners = new Set<() => void>();
export const onWrite = (listener: () => void) => { writeListeners.add(listener); return () => { writeListeners.delete(listener); }; };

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
  const body = await response.json() as T;
  if (init.method && init.method !== 'GET') writeListeners.forEach(listener => listener());
  return body;
}

const jsonInit = (method: string, body: unknown, headers: Record<string, string> = {}): RequestInit =>
  ({ method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const content = (table: string, query = '') => `/api/admin/content/${table}${query ? `?${query}` : ''}`;

/** Ancho y alto medidos en el navegador (solo imágenes); si no se puede, se sube sin medidas. */
async function measure(file: File): Promise<{ width?: number; height?: number }> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return {};
  try { const bitmap = await createImageBitmap(file); const size = { width: bitmap.width, height: bitmap.height }; bitmap.close(); return size; } catch { return {}; }
}

export const bucketFor = (file: File): Bucket => file.type.startsWith('video/') ? 'videos' : 'news-images';

export const api = {
  me: () => request<{ email: string }>('/api/admin/me'),
  list: <T>(table: string, query = '') => request<T[]>(content(table, query)),
  insert: <T>(table: string, row: object) => request<T[]>(content(table), jsonInit('POST', row)),
  upsert: <T>(table: string, rows: object | object[]) =>
    request<T[]>(content(table), jsonInit('POST', Array.isArray(rows) ? { rows } : rows, { Prefer: 'resolution=merge-duplicates' })),
  update: <T>(table: string, key: string, id: string | number, row: object) => request<T[]>(content(table, `${key}=eq.${encodeURIComponent(id)}`), jsonInit('PATCH', row)),
  remove: (table: string, key: string, id: string | number) => request<unknown[]>(content(table, `${key}=eq.${encodeURIComponent(id)}`), { method: 'DELETE' }),
  upload: async (bucket: Bucket, file: File) => {
    const { width, height } = await measure(file);
    const headers: Record<string, string> = { 'Content-Type': file.type, 'X-Upload-Size': String(file.size), 'X-File-Name': encodeURIComponent(file.name) };
    if (width && height) { headers['X-Width'] = String(width); headers['X-Height'] = String(height); }
    return (await request<{ url: string; key: string }>(`/api/admin/media/${bucket}`, { method: 'POST', headers, body: file, signal: AbortSignal.timeout(90000) })).url;
  },
  status: () => request<PublishStatus>('/api/admin/status'),
  publish: () => request<{ mode: string; revision: number; command?: string }>('/api/admin/publish', { method: 'POST' }),
  dashboard: () => request<Dashboard>('/api/admin/dashboard'),
  search: (q: string, signal?: AbortSignal) => request<SearchResults>(`/api/admin/search?q=${encodeURIComponent(q)}`, { signal }),
  media: () => request<MediaItem[]>('/api/admin/media'),
  saveAlt: (key: string, alt: Localized) => request<MediaItem>(`/api/admin/media/item?key=${encodeURIComponent(key)}`, jsonInit('PATCH', { alt })),
  deleteMedia: (key: string) => request<{ deleted: string }>(`/api/admin/media/item?key=${encodeURIComponent(key)}`, { method: 'DELETE' }),
  requests: (status: 'new' | 'handled') => request<{ requests: FormRequest[]; counts: { new: number; handled: number } }>(`/api/admin/requests?status=${status}`),
  handleRequest: (id: string) => request<FormRequest>(`/api/admin/requests/${id}`, jsonInit('PATCH', { status: 'handled' })),
  // L9: papelera, revisiones y SEO
  trash: (id: number) => request<{ id: number; deleted_at: number }>(`/api/admin/news/${id}/trash`, { method: 'POST' }),
  untrash: (id: number) => request<{ id: number }>(`/api/admin/news/${id}/restore`, { method: 'POST' }),
  emptyTrash: () => request<{ deleted: number }>('/api/admin/trash', { method: 'DELETE' }),
  revisions: (type: ItemType, id: string | number) => request<Revision[]>(`/api/admin/revisions?type=${type}&id=${encodeURIComponent(id)}`),
  restoreRevision: (revision: number) => request<{ restored: number }>(`/api/admin/revisions/${revision}/restore`, { method: 'POST' }),
  seo: (type: ItemType, id: string | number) => request<SeoByLang>(`/api/admin/seo?type=${type}&id=${encodeURIComponent(id)}`),
  saveSeo: (type: ItemType, id: string | number, seo: SeoByLang) => request<SeoByLang>(`/api/admin/seo?type=${type}&id=${encodeURIComponent(id)}`, jsonInit('PUT', seo)),
};

export type ItemType = 'news' | 'page';
export type Revision = { id: number; type: ItemType; item_id: string; snapshot: any; author: string; created_at: number };
export type SeoFields = { title: string; description: string; keyphrase: string; image: string | null; noindex: boolean };
export type SeoByLang = Partial<Record<Lang, SeoFields>>;
export type SeoWarning = { type: ItemType; id: string; label: string; lang: Lang; score: 'good' | 'ok' | 'bad'; missingDescription: boolean };

export type PublishStatus = { revision: number; published: number | null; pending: boolean; lastAt: number | null; lastBy: string | null; mode: string };
export type FormRequest = {
  id: string; kind: 'contact' | 'membership'; created_at: number; name: string; email: string; data: Record<string, unknown>;
  status: 'new' | 'handled'; handled_at: number | null; handled_by: string | null; mail_status: 'pending' | 'sent' | 'failed' | 'disabled';
};
export type Usage = { type: 'news' | 'page' | 'sponsor' | 'category' | 'photo' | 'setting'; id: string; label: string };
export type MediaItem = { key: string; url: string; name: string; type: string; size: number; width: number | null; height: number | null; alt: Localized; created_at: number; created_by: string | null; usedIn: Usage[] };
export type Dashboard = {
  publication: PublishStatus;
  counts: { news: number; drafts: number; trash: number; media: number; sponsors: number; instagram: number; photos: number; requests_new: number };
  latestNews: { id: number; title: string; date: string; image: string | null; status: NewsStatus }[];
  newRequests: { id: string; kind: string; name: string; created_at: number }[];
  drafts: { id: number; title: string; date: string }[];
  seoWarnings: SeoWarning[];
  seoWarningsTotal: number;
};
export type NewsStatus = 'draft' | 'published';
export type SearchResults = {
  news: { id: number; title: string; titles: Localized; date: string; status: NewsStatus; trashed: boolean }[];
  pages: { slug: string; label: string }[];
  media: { key: string; name: string; type: string }[];
  requests: { id: string; kind: string; name: string; status: string; created_at: number }[];
};

export const uploadNewsImage = (file: File) => api.upload('news-images', file);
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Error inesperado';
