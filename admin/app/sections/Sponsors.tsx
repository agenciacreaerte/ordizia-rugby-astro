// Patrocinadores (AdminPanel.tsx 488–512, JSX 1038–1075).
import { useEffect, useState } from 'react';
import { api } from '../adminApi';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { Edit, Trash2 } from '../icons';
import { canReplace, useTask } from '../useTask';

type Sponsor = { id: number; name: string; logo: string; url: string | null; tier: 'main' | 'partner' };
const empty: Sponsor = { id: 0, name: '', logo: '', url: '', tier: 'partner' };

export function Sponsors() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [item, setItem] = useState<Sponsor>(empty);
  const load = () => run(async () => setSponsors(await api.list<Sponsor>('sponsors', 'order=id.asc')));
  useEffect(() => { void load(); }, []);

  const change = (next: Partial<Sponsor>) => { setItem(previous => ({ ...previous, ...next })); setDirty(true); };
  const reset = () => { setItem(empty); setDirty(false); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!item.name.trim() || !item.logo) { setError('El patrocinador necesita un nombre y un logo.'); return; }
    const row = { name: item.name, logo: item.logo, url: item.url?.trim() || null, tier: item.tier };
    if (await run(() => item.id ? api.update('sponsors', 'id', item.id, row) : api.insert('sponsors', row))) { reset(); await load(); }
  };
  const remove = async (row: Sponsor) => {
    if (busy || !confirm('¿Eliminar este patrocinador?')) return;
    if (await run(() => api.remove('sponsors', 'id', row.id))) { if (item.id === row.id) reset(); await load(); }
  };

  return (
    <section>
      <h2>Patrocinadores</h2>
      {error && <p role="alert" className="error">{error}</p>}
      <form className="card" onSubmit={save}><fieldset disabled={busy}>
        <h3>{item.id ? 'Editar' : 'Nuevo'} patrocinador</h3>
        <label>Nombre<input value={item.name} onChange={e => change({ name: e.target.value })} required /></label>
        <label>Nivel<select value={item.tier} onChange={e => change({ tier: e.target.value as Sponsor['tier'] })}><option value="partner">Partner</option><option value="main">Principal</option></select></label>
        <label>Web<input type="url" value={item.url ?? ''} onChange={e => change({ url: e.target.value })} /></label>
        <ImageUpload label="Subir logo" bucket="logos" value={item.logo} onChange={url => change({ logo: url })} onBusy={setBusy} />
        <div className="row"><button type="submit" className="button">Guardar</button>{item.id > 0 && <button type="button" className="button secondary" onClick={reset}>Cancelar edición</button>}</div>
      </fieldset></form>
      <ul className="list">{sponsors.map(row => <li key={row.id}>
        <img alt={`Logo de ${row.name}`} src={row.logo} />
        <div className="grow"><strong>{row.name}</strong> <span className={`badge ${row.tier}`}>{row.tier}</span>{safeWebUrl(row.url) && <><br /><a className="muted" href={safeWebUrl(row.url)} target="_blank" rel="noopener noreferrer">{row.url}</a></>}</div>
        <button type="button" className="icon" aria-label={`Editar patrocinador ${row.name}`} onClick={() => canReplace(dirty) && (setItem(row), setDirty(false))}><Edit /></button>
        <button type="button" className="icon danger" aria-label={`Eliminar patrocinador ${row.name}`} onClick={() => remove(row)}><Trash2 /></button>
      </li>)}</ul>
      {!busy && sponsors.length === 0 && <p className="muted">No hay patrocinadores.</p>}
    </section>
  );
}
