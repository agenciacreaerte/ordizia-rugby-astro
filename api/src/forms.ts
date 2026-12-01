// POST /api/forms. Adaptado de Ordizia_Rugby/worker/src/forms.ts (plan §6):
// misma validación, honeypot, requestId y límites, pero la solicitud se guarda en form_requests
// ANTES del correo, en la misma transacción que la reserva. El correo es solo un aviso (D2b).
import { validateForm, FormValidationError } from '../../shared/formValidation.js';
import { bodyJSON, fail, hmac, json } from '../../shared/http';
import { sendMail, type MailEnv } from './mail';

export interface FormsEnv extends MailEnv { DB: D1Database; FORM_HMAC_SECRET?: string; APP_ORIGINS?: string }
type Form = ReturnType<typeof validateForm>;
export type Stored = { kind: 'contact' | 'membership'; name: string; email: string; data: Record<string, unknown> };

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const HOLD_MS = 172800000; // 48 h de idempotencia por requestId
const TIERS: Record<string, string> = { friend: 'Socio amigo', general: 'Abono general', youth: 'Joven / Desempleado' };

/** Origen permitido (APP_ORIGINS separados por comas) o null. */
export function allowedOrigin(request: Request, env: FormsEnv): string | null {
  const origin = request.headers.get('Origin');
  const list = (env.APP_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  return origin && list.includes(origin) ? origin : null;
}

/**
 * Reserva el requestId (límites con el trigger reserve_form) e inserta la solicitud en el mismo batch:
 * si un límite falla, no se guarda nada. 'allowed' = guardada ahora; 'stored' = ya estaba guardada.
 */
export async function reserve(env: FormsEnv, id: string, form: Record<string, unknown>, ip: string, record?: Stored, mailStatus = 'pending'): Promise<'allowed' | 'stored'> {
  if (!env.FORM_HMAC_SECRET || env.FORM_HMAC_SECRET === 'unconfigured') fail(503, 'unavailable');
  const secret = env.FORM_HMAC_SECRET!;
  const now = Date.now(); const hour = Math.floor(now / 3600000);
  const fingerprint = await hmac(JSON.stringify(form), secret);
  const previous = async () => {
    const row = await env.DB.prepare('SELECT fingerprint FROM form_submissions WHERE id=? AND created_at>=?').bind(id, now - HOLD_MS).first<{ fingerprint: string }>();
    if (!row) return null;
    if (row.fingerprint !== fingerprint) fail(409, 'invalid');
    return 'stored' as const;
  };
  const existing = await previous(); if (existing) return existing;
  const ipHash = await hmac(`ip:${ip}`, secret); const emailHash = await hmac(`email:${String(form.email).toLowerCase()}`, secret);
  const statements = [
    env.DB.prepare('DELETE FROM form_submissions WHERE created_at<?').bind(now - HOLD_MS),
    env.DB.prepare('DELETE FROM form_rate_limits WHERE expires_at<?').bind(now),
    // status='sent' aquí significa «guardada en form_requests» (la columna se conserva del esquema anterior).
    env.DB.prepare("INSERT INTO form_submissions(id,fingerprint,status,created_at,ip_bucket,email_bucket,global_bucket) VALUES(?,?,'sent',?,?,?,?)")
      .bind(id, fingerprint, now, `ip:${ipHash}:${hour}`, `email:${emailHash}:${hour}`, `global:${hour}`),
  ];
  if (record) statements.push(env.DB.prepare('INSERT INTO form_requests(id,kind,created_at,name,email,data,mail_status) VALUES(?,?,?,?,?,?,?)')
    .bind(id, record.kind, now, record.name, record.email, JSON.stringify(record.data), mailStatus));
  try {
    await env.DB.batch(statements);
    return 'allowed';
  } catch (error) {
    // Peticiones simultáneas: el id único y el trigger dejan una sola reserva y deshacen los contadores del perdedor.
    const winner = await previous(); if (winner) return winner;
    if (String(error).includes('rate_limited')) fail(429, 'rate_limited');
    return fail(503, 'unavailable');
  }
}

/** Datos que se guardan: los campos validados y, en socios, la cuota leída en servidor. */
async function toRecord(env: FormsEnv, form: Form): Promise<Stored> {
  if ('subject' in form) return { kind: 'contact', name: form.name, email: form.email, data: { ...form } };
  const page = await env.DB.prepare("SELECT content FROM pages_content WHERE slug='membership'").first<{ content: string }>();
  const prices = JSON.parse(page?.content || '{}') as Record<string, number>;
  const price = ({ friend: prices.friendPrice ?? 40, general: prices.generalPrice ?? 135, youth: prices.youthPrice ?? 65 } as Record<string, number>)[form.type];
  if (!Number.isFinite(price) || price <= 0) fail(503, 'unavailable');
  return { kind: 'membership', name: `${form.name} ${form.surname}`, email: form.email, data: { ...form, tier: TIERS[form.type], price } };
}

/** Aviso sin DNI, IBAN, fecha de nacimiento ni teléfono (D2b): tipo, nombre, referencia y «ver panel». */
export function notice(id: string, record: Pick<Stored, 'kind' | 'name'>) {
  const type = record.kind === 'membership' ? 'Solicitud de alta de socio' : 'Mensaje de contacto';
  return {
    subject: `[Web] ${type} nueva`,
    text: `${type} recibida en la web.\nNombre: ${record.name}\nReferencia: ${id}\n\nLos datos completos solo están en el panel: ver panel > Solicitudes.`,
  };
}

/** Intenta el aviso y actualiza mail_status. No lanza: la solicitud ya está guardada. */
export async function notify(env: FormsEnv, id: string, record: Pick<Stored, 'kind' | 'name'>) {
  let status: 'sent' | 'failed' = 'failed';
  try { await sendMail(env, { ...notice(id, record), reference: id, membership: record.kind === 'membership' }); status = 'sent'; }
  catch { console.error(JSON.stringify({ event: 'form_mail_failed', reference: id })); }
  await env.DB.prepare("UPDATE form_requests SET mail_status=? WHERE id=? AND mail_status='pending'").bind(status, id).run();
  return status;
}

export async function publicForm(request: Request, env: FormsEnv, ctx: Pick<ExecutionContext, 'waitUntil'>) {
  if (request.method !== 'POST') return fail(405, 'method');
  if (!allowedOrigin(request, env)) fail(403, 'forbidden');
  const input = await bodyJSON(request, 16384);
  if (!uuid.test(String(input.requestId)) || input.website !== '') fail(400, 'invalid');
  let form: Form;
  try { form = validateForm(input); } catch (error) { if (error instanceof FormValidationError) return fail(400, 'invalid', error.field); throw error; }
  const id = String(input.requestId);
  const record = await toRecord(env, form);
  const mailOn = env.MAIL_ENABLED === 'true';
  const state = await reserve(env, id, form, request.headers.get('CF-Connecting-IP') || 'unknown', record, mailOn ? 'pending' : 'disabled');
  // «Recibida» en cuanto se guarda; el aviso sigue en segundo plano y no cambia la respuesta.
  if (state === 'allowed' && mailOn) ctx.waitUntil(notify(env, id, record));
  return json({ received: true, reference: id });
}
