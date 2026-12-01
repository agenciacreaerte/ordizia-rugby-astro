// Portado de Ordizia_Rugby/worker/test/integration.test.mjs (formularios) y mail.test.mjs, con el orden nuevo:
// la solicitud se guarda en form_requests antes del correo. El transporte SMTP está simulado: nunca se envía correo.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';

const smtp = vi.hoisted(() => ({ send: vi.fn(), close: vi.fn() }));
vi.mock('../api/src/smtpTransport', () => ({ createSmtpTransport: () => ({ sendMail: smtp.send, close: smtp.close }) }));

import worker, { type Env } from '../api/src/index';
import { reserve } from '../api/src/forms';
import { smtpReceipt } from '../api/src/mail';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (promise: Promise<unknown>) => { pending.push(promise); }, passThroughOnException() {} } as unknown as ExecutionContext;
const ORIGIN = 'http://localhost:4321';
const mailEnv = () => ({ ...env, MAIL_ENABLED: 'true', SMTP_USER: 'fixture@example.com', SMTP_PASS: 'fixture-secret', SMTP_FROM: 'web@example.com', CONTACT_TO: 'contact@example.com', MEMBERSHIP_TO: 'members@example.com' });

let ip = 0;
function post(body: unknown, options: { env?: Env; origin?: string | null; ip?: string } = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'CF-Connecting-IP': options.ip ?? `10.0.0.${++ip}` });
  if (options.origin !== null) headers.set('Origin', options.origin ?? ORIGIN);
  return worker.fetch(new Request('http://127.0.0.1:8787/api/forms', { method: 'POST', headers, body: JSON.stringify(body) }), options.env ?? env, ctx);
}
let mail = 0;
const contact = (extra: Record<string, unknown> = {}) => ({ kind: 'contact', name: 'Fixture', email: `contact-${++mail}@example.com`, subject: 'General', message: 'Mensaje sintético', consent: true, website: '', requestId: crypto.randomUUID(), ...extra });
const membership = (extra: Record<string, unknown> = {}) => ({
  kind: 'membership', name: 'Fixture', surname: 'Synthetic', email: `member-${++mail}@example.com`, dni: '00000000T', birthDate: '2000-01-01', phone: '600000000',
  type: 'friend', paymentMethod: 'direct', iban: 'ES9121000418450200051332', price: 1, to: 'attacker@example.com', consent: true, website: '', requestId: crypto.randomUUID(), ...extra,
});
const row = (id: string) => env.DB.prepare('SELECT * FROM form_requests WHERE id=?').bind(id).first<Record<string, any>>();

beforeAll(async () => {
  // D1 en memoria (persist: false); no toca .wrangler/state.
  proxy = await getPlatformProxy<Env>({ configPath: 'api/wrangler.jsonc', persist: false });
  env = { ...proxy.env, ENVIRONMENT: 'local', MAIL_ENABLED: 'false', FORM_HMAC_SECRET: 'test-hmac-key', APP_ORIGINS: `${ORIGIN},https://ordiziarugby.eus` };
  const sql = readFileSync('migrations/0001_init.sql', 'utf8');
  for (const table of ['pages_content', 'form_rate_limits', 'form_submissions', 'form_requests']) {
    await env.DB.prepare(sql.match(new RegExp(`^CREATE TABLE ${table} [\\s\\S]*?\\);$`, 'm'))![0]).run();
  }
  await env.DB.prepare(sql.match(/^CREATE TRIGGER reserve_form[\s\S]*?^END;$/m)![0]).run();
  await env.DB.prepare("INSERT INTO pages_content(slug,content) VALUES('membership',?)").bind(JSON.stringify({ friendPrice: 47 })).run();
});
afterAll(async () => proxy?.dispose());
beforeEach(() => { smtp.send.mockReset(); pending = []; });

describe('POST /api/forms: validación', () => {
  it('rechaza campos inválidos con 400 e indica el campo', async () => {
    const response = await post(membership({ dni: '12345678A' }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'invalid', field: 'dni' });
    expect((await post(contact({ consent: false }))).status).toBe(400);
    expect((await post(contact({ requestId: 'no-es-uuid' }))).status).toBe(400);
  });
  it('honeypot relleno → 400 y no guarda nada', async () => {
    const payload = contact({ website: 'http://spam.example' });
    expect((await post(payload)).status).toBe(400);
    expect(await row(payload.requestId)).toBeNull();
  });
});

describe('POST /api/forms: persistencia y correo', () => {
  it('con MAIL_ENABLED=false guarda la solicitud con mail_status=disabled y no llama al SMTP', async () => {
    const payload = contact();
    const response = await post(payload);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, reference: payload.requestId });
    expect(await row(payload.requestId)).toMatchObject({ kind: 'contact', name: 'Fixture', email: payload.email, status: 'new', mail_status: 'disabled' });
    expect(smtp.send).not.toHaveBeenCalled();
  });
  it('guarda la cuota del servidor y nunca el precio ni el destinatario enviados por el navegador', async () => {
    const payload = membership();
    expect((await post(payload)).status).toBe(200);
    const saved = await row(payload.requestId);
    expect(saved!.name).toBe('Fixture Synthetic');
    expect(JSON.parse(saved!.data)).toMatchObject({ price: 47, tier: 'Socio amigo', dni: '00000000T', iban: 'ES9121000418450200051332' });
    expect(saved!.data).not.toContain('attacker@example.com');
  });
  it('responde «recibida» con la solicitud ya guardada antes de intentar el correo; después mail_status=sent', async () => {
    let storedWhenSending: Record<string, any> | null = null;
    const payload = contact();
    smtp.send.mockImplementationOnce(async () => {
      storedWhenSending = await row(payload.requestId);
      return { accepted: ['contact@example.com'], rejected: [], response: '250 2.0.0 Ok: queued as ABC123' };
    });
    const response = await post(payload, { env: mailEnv() });
    expect(await response.json()).toEqual({ received: true, reference: payload.requestId });
    await Promise.all(pending);
    expect(storedWhenSending).toMatchObject({ id: payload.requestId, mail_status: 'pending' });
    expect(await row(payload.requestId)).toMatchObject({ mail_status: 'sent' });
    expect(smtp.send.mock.calls[0][0]).toMatchObject({ to: 'contact@example.com', envelope: { from: 'web@example.com', to: ['contact@example.com'] } });
  });
  it('si el SMTP falla, la solicitud queda guardada con mail_status=failed y la respuesta sigue siendo 200', async () => {
    const payload = membership();
    smtp.send.mockRejectedValueOnce(Object.assign(new Error('fixture timeout'), { command: 'DATA' }));
    expect((await post(payload, { env: mailEnv() })).status).toBe(200);
    await Promise.all(pending);
    expect(await row(payload.requestId)).toMatchObject({ status: 'new', mail_status: 'failed' });
  });
  it('el aviso de socio va a MEMBERSHIP_TO y no contiene DNI, IBAN, fecha de nacimiento, teléfono ni email', async () => {
    const payload = membership();
    smtp.send.mockResolvedValueOnce({ accepted: ['members@example.com'], rejected: [], response: '250 OK' });
    await post(payload, { env: mailEnv() });
    await Promise.all(pending);
    const message = smtp.send.mock.calls[0][0];
    expect(message.to).toBe('members@example.com');
    expect(message.replyTo).toBeUndefined();
    const text = `${message.subject}\n${message.text}`;
    for (const secret of ['00000000T', 'ES9121000418450200051332', '2000-01-01', '600000000', payload.email]) expect(text).not.toContain(secret);
    expect(text).toContain('Fixture Synthetic');
    expect(text).toContain(payload.requestId);
    expect(text).toContain('ver panel');
  });
});

describe('POST /api/forms: idempotencia y límites', () => {
  it('el mismo requestId se guarda una sola vez y no repite el correo', async () => {
    const payload = contact();
    smtp.send.mockResolvedValue({ accepted: ['contact@example.com'], rejected: [], response: '250 OK' });
    const first = await post(payload, { env: mailEnv() });
    const second = await post(payload, { env: mailEnv() });
    expect(await first.json()).toEqual({ received: true, reference: payload.requestId });
    expect(await second.json()).toEqual({ received: true, reference: payload.requestId });
    await Promise.all(pending);
    expect(smtp.send).toHaveBeenCalledTimes(1);
    const { results } = await env.DB.prepare('SELECT id FROM form_requests WHERE id=?').bind(payload.requestId).all();
    expect(results).toHaveLength(1);
    // Mismo requestId con otros datos → 409.
    expect((await post({ ...payload, message: 'Otro' })).status).toBe(409);
  });
  it('reserva un requestId repetido exactamente una vez con concurrencia', async () => {
    const id = crypto.randomUUID(); const form = { email: 'one@example.com', name: 'Test' };
    const outcomes = await Promise.all(Array.from({ length: 12 }, () => reserve(env, id, form, '127.0.0.1')));
    expect(outcomes.filter(x => x === 'allowed')).toHaveLength(1);
    expect(outcomes.filter(x => x === 'stored')).toHaveLength(11);
    await expect(reserve(env, id, { ...form, name: 'Changed' }, '127.0.0.1')).rejects.toMatchObject({ status: 409 });
  });
  it('limita a 3 por email de forma atómica con peticiones simultáneas', async () => {
    const outcomes = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => reserve(env, crypto.randomUUID(), { email: 'limit@example.com', name: 'Test' }, `ip-${i}`)));
    expect(outcomes.filter(x => x.status === 'fulfilled')).toHaveLength(3);
    expect(outcomes.filter(x => x.status === 'rejected' && x.reason.status === 429)).toHaveLength(5);
  });
  it('limita a 5 por IP: la sexta → 429 con CORS y sin guardar la solicitud', async () => {
    for (let i = 0; i < 5; i++) expect((await post(contact(), { ip: '192.0.2.1' })).status).toBe(200);
    const payload = contact();
    const response = await post(payload, { ip: '192.0.2.1' });
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ code: 'rate_limited' });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(await row(payload.requestId)).toBeNull();
  });
  it('limita a 100 globales por hora', async () => {
    const bucket = `global:${Math.floor(Date.now() / 3600000)}`;
    await env.DB.prepare('INSERT INTO form_rate_limits VALUES(?,100,?) ON CONFLICT(bucket) DO UPDATE SET attempts=100').bind(bucket, Date.now() + 7200000).run();
    expect((await post(contact())).status).toBe(429);
    await env.DB.prepare('DELETE FROM form_rate_limits WHERE bucket=?').bind(bucket).run();
  });
});

describe('POST /api/forms: CORS', () => {
  it('rechaza otros orígenes y peticiones sin Origin (403, sin cabecera CORS)', async () => {
    for (const origin of ['https://evil.example', null]) {
      const payload = contact();
      const response = await post(payload, { origin });
      expect(response.status).toBe(403);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(await row(payload.requestId)).toBeNull();
    }
  });
  it('preflight: 204 para un origen permitido y 403 para otro', async () => {
    const preflight = (origin: string) => worker.fetch(new Request('http://127.0.0.1:8787/api/forms', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } }), env, ctx);
    const ok = await preflight('https://ordiziarugby.eus');
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://ordiziarugby.eus');
    expect(ok.headers.get('Access-Control-Allow-Methods')).toBe('POST');
    expect((await preflight('https://evil.example')).status).toBe(403);
  });
});

// mail.test.mjs
describe('smtpReceipt', () => {
  const to = 'recipient@example.com';
  const id = '<00000000-0000-4000-8000-000000000001@ordiziarugby.eus>';
  it('exige la aceptación final de DATA y un único destinatario completo', () => {
    for (const result of [
      { accepted: [to], response: '354 End data' }, { accepted: [to], response: '550 Rejected' }, { accepted: [to] },
      { accepted: [], response: '250 OK' }, { accepted: ['other@example.com'], response: '250 OK' },
      { accepted: [to, 'other@example.com'], response: '250 OK' }, { accepted: [to], rejected: ['other@example.com'], response: '250 OK' },
    ]) expect(() => smtpReceipt(result, to, id)).toThrow();
  });
  it('conserva los metadatos del protocolo sin filtrar el texto de la respuesta SMTP', () => {
    const receipt = smtpReceipt({ accepted: [to.toUpperCase()], response: '250 2.0.0 Ok: queued as AA123_B-7.2 private@example.com fixture-secret' }, to, id);
    expect(receipt).toMatchObject({ responseCode: 250, queueId: 'AA123_B-7.2', messageId: id });
    expect(JSON.stringify(receipt)).not.toContain('private@example.com');
    expect(JSON.stringify(receipt)).not.toContain('fixture-secret');
    expect(smtpReceipt({ accepted: [to], response: '250 Accepted private@example.com' }, to, id).queueId).toBe(null);
    expect(smtpReceipt({ accepted: [to], response: '250 queued as private@example.com' }, to, id).queueId).toBe(null);
  });
});
