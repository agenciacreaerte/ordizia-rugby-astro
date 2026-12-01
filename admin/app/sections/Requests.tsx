// Solicitudes de contacto y de socios (plan §6). Al listar, el Worker borra las tramitadas hace más de 90 días (D3).
import { useEffect, useState } from 'react';
import { api, type FormRequest } from '../adminApi';
import { useTask } from '../useTask';

const KIND: Record<string, string> = { contact: 'Contacto', membership: 'Socio' };
const MAIL: Record<string, string> = { pending: 'pendiente', sent: 'enviado', failed: 'falló', disabled: 'desactivado' };
const LABELS: Record<string, string> = {
  name: 'Nombre', surname: 'Apellidos', email: 'Email', subject: 'Asunto', message: 'Mensaje', dni: 'DNI/NIE',
  birthDate: 'Fecha de nacimiento', phone: 'Teléfono', tier: 'Modalidad', price: 'Cuota (EUR)', paymentMethod: 'Pago', iban: 'IBAN', consent: 'Consentimiento',
};
const HIDDEN = new Set(['kind', 'type']);
const date = (value: number) => new Date(value).toLocaleString('es-ES');
const show = (key: string, value: unknown) => {
  if (key === 'paymentMethod') return value === 'direct' ? 'Domiciliación' : 'Transferencia';
  if (key === 'consent') return value === true ? 'Aceptado' : 'No';
  return String(value ?? '');
};

export function Requests() {
  const { busy, error, run } = useTask();
  const [filter, setFilter] = useState<'new' | 'handled'>('new');
  const [rows, setRows] = useState<FormRequest[]>([]);
  const [counts, setCounts] = useState({ new: 0, handled: 0 });
  const [open, setOpen] = useState<string>();
  const load = (status = filter) => run(async () => { const result = await api.requests(status); setRows(result.requests); setCounts(result.counts); });
  useEffect(() => { void load(filter); }, [filter]);

  const markHandled = async (id: string) => {
    if (busy) return;
    if (await run(() => api.handleRequest(id))) { setOpen(undefined); await load(); }
  };

  return (
    <section>
      <h2>Solicitudes</h2>
      <p className="muted">Las solicitudes tramitadas se borran automáticamente 90 días después de marcarlas.</p>
      <div className="tabs" role="group" aria-label="Filtro">
        <button type="button" className={filter === 'new' ? 'active' : ''} aria-pressed={filter === 'new'} onClick={() => setFilter('new')}>Nuevas ({counts.new})</button>
        <button type="button" className={filter === 'handled' ? 'active' : ''} aria-pressed={filter === 'handled'} onClick={() => setFilter('handled')}>Tramitadas ({counts.handled})</button>
      </div>
      {error && <p role="alert" className="error">{error} <button type="button" onClick={() => load()}>Reintentar</button></p>}
      <ul className="list">{rows.map(row => (
        <li key={row.id} className="request">
          <div className="grow">
            <div className="row between">
              <button type="button" className="link" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? undefined : row.id)}>
                <span className="badge">{KIND[row.kind] ?? row.kind}</span> <strong>{row.name}</strong> · {date(row.created_at)}
              </button>
              <span className="muted">Correo: {MAIL[row.mail_status] ?? row.mail_status}</span>
            </div>
            {open === row.id && (
              <div className="detail">
                <dl>
                  {Object.entries(row.data).filter(([key]) => !HIDDEN.has(key) && row.data[key] !== '').map(([key, value]) => (
                    <div key={key}><dt>{LABELS[key] ?? key}</dt><dd>{show(key, value)}</dd></div>
                  ))}
                  <div><dt>Referencia</dt><dd><code>{row.id}</code></dd></div>
                  <div><dt>Estado del aviso por correo</dt><dd data-testid="mail-status">{row.mail_status}</dd></div>
                  {row.status === 'handled' && <div><dt>Tramitada</dt><dd>{row.handled_at ? date(row.handled_at) : ''} por {row.handled_by}</dd></div>}
                </dl>
                {row.status === 'new' && <button type="button" className="button" disabled={busy} onClick={() => markHandled(row.id)}>Marcar como tramitada</button>}
              </div>
            )}
          </div>
        </li>
      ))}</ul>
      {!busy && rows.length === 0 && <p className="muted">{filter === 'new' ? 'No hay solicitudes nuevas.' : 'No hay solicitudes tramitadas.'}</p>}
    </section>
  );
}
