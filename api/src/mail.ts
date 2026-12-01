// Adaptado de Ordizia_Rugby/worker/src/mail.ts. La configuración sale de secretos del Worker (D5), no de D1.
import { createSmtpTransport } from './smtpTransport';
import { fail, validEmail } from '../../shared/http';

export interface MailEnv {
  MAIL_ENABLED?: string;  // 'true' solo en producción (C1); en local siempre false
  SMTP_PORT?: string;     // 465 (TLS) o 587 (STARTTLS); por defecto 465
  SMTP_USER?: string; SMTP_PASS?: string; SMTP_FROM?: string;
  CONTACT_TO?: string; MEMBERSHIP_TO?: string;
}
export interface SmtpReceipt { messageId: string; responseCode: number; queueId: string | null; acceptedAt: number }

// Solo metadatos del protocolo: la respuesta SMTP puede contener direcciones u otros datos privados.
export function smtpReceipt(result: { response?: string; accepted?: unknown[]; rejected?: unknown[] }, to: string, messageId: string): SmtpReceipt {
  const responseCode = Number(/^([0-9]{3})(?:\s|$)/.exec(result.response || '')?.[1]);
  if (responseCode !== 250 || result.accepted?.length !== 1 ||
      String(result.accepted[0]).toLowerCase() !== to.toLowerCase() || result.rejected?.length) fail(502, 'mail_not_accepted');
  const queueId = /\bqueued as ([a-z0-9][a-z0-9._-]{0,127})(?:\s|$)/i.exec(result.response || '')?.[1] || null;
  return { messageId, responseCode, queueId, acceptedAt: Date.now() };
}
export function readyMail(env: MailEnv, membership = false) {
  if (env.MAIL_ENABLED !== 'true') return fail(503, 'mail_disabled');
  const port = Number(env.SMTP_PORT || '465');
  const to = membership ? env.MEMBERSHIP_TO : env.CONTACT_TO;
  if (![465, 587].includes(port) || !env.SMTP_USER || !env.SMTP_PASS || !validEmail(env.SMTP_FROM) || !validEmail(to)) fail(503, 'mail_unconfigured');
  return { port, to: to as string, from: env.SMTP_FROM as string };
}
/** Envía un aviso sin datos del formulario. Sin replyTo: ninguna dirección escrita por el visitante llega a nodemailer. */
export async function sendMail(env: MailEnv, message: { subject: string; text: string; reference: string; membership?: boolean }) {
  const { port, to, from } = readyMail(env, message.membership);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(message.reference)) fail(400, 'invalid');
  const messageId = `<${message.reference}@ordiziarugby.eus>`;
  const transport = createSmtpTransport({ port: String(port), user: env.SMTP_USER!, password: env.SMTP_PASS! });
  try {
    const result = await transport.sendMail({ from, to, subject: message.subject, text: message.text,
      envelope: { from, to: [to] }, messageId, disableFileAccess: true, disableUrlAccess: true });
    return smtpReceipt(result, to, messageId);
  } finally { transport.close(); }
}
