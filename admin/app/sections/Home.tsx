// Inicio: solicitudes nuevas, estado de publicación y botón Publicar (plan §5).
import { useEffect, useState } from 'react';
import { api } from '../adminApi';
import { useTask } from '../useTask';

type Status = Awaited<ReturnType<typeof api.status>>;

export function Home() {
  const { busy, error, run } = useTask();
  const [status, setStatus] = useState<Status>();
  const [result, setResult] = useState<{ command?: string; revision: number }>();
  const [newRequests, setNewRequests] = useState<number>();
  const load = () => run(async () => {
    const [current, requests] = await Promise.all([api.status(), api.requests('new')]);
    setStatus(current); setNewRequests(requests.counts.new);
  });
  useEffect(() => { void load(); }, []);

  const publish = () => run(async () => {
    const published = await api.publish();
    setResult(published);
    setStatus(await api.status());
  });

  return (
    <section>
      <h2>Inicio</h2>
      {error && <p role="alert" className="error">{error} <button type="button" onClick={load}>Reintentar</button></p>}
      {newRequests !== undefined && (
        <p role="status" className={newRequests ? 'pending' : 'ok'} data-testid="new-requests">
          {newRequests ? <><strong>{newRequests === 1 ? '1 solicitud nueva' : `${newRequests} solicitudes nuevas`}</strong> sin tramitar. <a href="#/solicitudes">Ver solicitudes</a></> : 'No hay solicitudes nuevas.'}
        </p>
      )}
      {status && (
        <div className="card">
          {status.pending
            ? <p role="status" className="pending"><strong>Hay cambios sin publicar.</strong> La web no los mostrará hasta que pulses Publicar.</p>
            : <p role="status" className="ok">La web está al día: no hay cambios sin publicar.</p>}
          <p className="muted">
            Revisión del contenido: {status.revision}. Última publicada: {status.published ?? 'ninguna'}
            {status.lastAt ? ` (${new Date(status.lastAt).toLocaleString('es-ES')}, ${status.lastBy})` : ''}.
          </p>
          <button type="button" className="button" disabled={busy || status.mode === 'disabled'} onClick={publish}>Publicar</button>
          {status.mode === 'disabled' && <p className="muted">La publicación no está activada en este entorno.</p>}
        </div>
      )}
      {result?.command && (
        <div className="card" role="status">
          <p>Publicación registrada (revisión {result.revision}). En local, ejecuta en la raíz del proyecto, con <code>npm run dev:api</code> en marcha:</p>
          <pre><code>{result.command}</code></pre>
        </div>
      )}
      {result && !result.command && <p role="status" className="ok">Publicación lanzada (revisión {result.revision}). La web se actualizará en unos minutos.</p>}
    </section>
  );
}
