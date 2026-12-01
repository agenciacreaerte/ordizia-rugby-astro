// Copiado sin cambios de Ordizia_Rugby/worker/src/smtpTransport.ts (TLS y AUTH verificados desde un Worker real).
import nodemailer from 'nodemailer';
import { connect as tlsConnect } from 'node:tls';
import { connect as tcpConnect, type Socket } from 'node:net';

export function createSmtpTransport(config: { port: string; user: string; password: string }) {
  const port = Number(config.port);
  if (![465, 587].includes(port)) throw new Error('Unsupported SMTP port');
  return nodemailer.createTransport({
    host: 'correo.sarenet.es', port, secure: port === 465, requireTLS: port === 587,
    auth: { user: config.user, pass: config.password },
    tls: { servername: 'correo.sarenet.es', rejectUnauthorized: true, minVersion: 'TLSv1.2' },
    // Preserve hostname/SNI through the Workers socket API. Nodemailer's
    // separate IP resolution failed in the real Worker; this path passed AUTH.
    getSocket: (_options, callback) => {
      let settled = false;
      let socket: Socket;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        socket.setTimeout(0);
        socket.removeListener('timeout', timeout);
        socket.removeListener('error', finish);
        if (error) { socket.destroy(); callback(error, {}); }
        else callback(null, { connection: socket, secured: port === 465 });
      };
      const timeout = () => finish(new Error('SMTP connection timeout'));
      socket = port === 465
        ? tlsConnect({ host: 'correo.sarenet.es', port, servername: 'correo.sarenet.es', rejectUnauthorized: true, minVersion: 'TLSv1.2' }, () => finish())
        : tcpConnect({ host: 'correo.sarenet.es', port }, () => finish());
      socket.once('error', finish);
      socket.once('timeout', timeout);
      socket.setTimeout(10000);
    },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}
