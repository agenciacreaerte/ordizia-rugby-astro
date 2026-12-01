// Solicitudes de los formularios (plan §6, D3). GET lista (borra antes las tramitadas hace más de 90 días)
// y PATCH /api/admin/requests/:id marca una como tramitada con el email de Access.
import { bodyJSON, fail, json } from '../../shared/http';

export const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
type Row = { id: string; kind: string; created_at: number; name: string; email: string; data: string; status: string; handled_at: number | null; handled_by: string | null; mail_status: string };
const decode = (row: Row) => ({ ...row, data: JSON.parse(row.data) as Record<string, unknown> });

export async function listRequests(request: Request, db: D1Database) {
  const status = new URL(request.url).searchParams.get('status') ?? 'new';
  if (!['new', 'handled'].includes(status)) fail(400, 'invalid');
  const [, rows, counts] = await db.batch<Row | { status: string; total: number }>([
    db.prepare("DELETE FROM form_requests WHERE status='handled' AND handled_at<?").bind(Date.now() - RETENTION_MS),
    db.prepare('SELECT * FROM form_requests WHERE status=? ORDER BY created_at DESC LIMIT 500').bind(status),
    db.prepare('SELECT status, COUNT(*) AS total FROM form_requests GROUP BY status'),
  ]);
  const total = Object.fromEntries((counts.results as { status: string; total: number }[]).map(row => [row.status, row.total]));
  return json({ requests: (rows.results as Row[]).map(decode), counts: { new: total.new ?? 0, handled: total.handled ?? 0 } });
}

export async function handleRequest(request: Request, db: D1Database, id: string, email: string) {
  if (request.method !== 'PATCH') fail(405, 'method');
  const body = await bodyJSON(request, 1024);
  if (body.status !== 'handled') fail(400, 'invalid');
  const row = await db.prepare("UPDATE form_requests SET status='handled', handled_at=?, handled_by=? WHERE id=? AND status='new' RETURNING *")
    .bind(Date.now(), email, id).first<Row>();
  if (!row) fail(404, 'not_found');
  return json(decode(row!));
}
