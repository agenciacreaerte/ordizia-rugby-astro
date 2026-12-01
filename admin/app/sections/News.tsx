// Noticias (AdminPanel.tsx 392, 406, JSX 898–935), sin traducción automática.
import { useEffect, useState } from 'react';
import { api, uploadNewsImage, type Lang, type Localized } from '../adminApi';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { LanguageTabs } from '../LanguageTabs';
import { RichTextEditor } from '../RichTextEditor';
import { Edit, Trash2 } from '../icons';
import { canReplace, sameText, useTask } from '../useTask';

type NewsItem = { id: number; slug?: string; title: Localized; date: string; summary: Localized; content: Localized; image: string | null };
const empty = (): NewsItem => ({ id: 0, title: { es: '' }, date: new Date().toISOString().slice(0, 10), summary: { es: '' }, content: { es: '' }, image: '' });
const asLocalized = (value: unknown): Localized => typeof value === 'string' ? { es: value } : (value && typeof value === 'object' ? value as Localized : { es: '' });

function slugFor(title: Localized) {
  const source = Object.values(title).find(value => typeof value === 'string' && value.trim()) || 'noticia';
  const base = source.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'noticia';
  return `${base}-${crypto.randomUUID()}`;
}

export function News() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [news, setNews] = useState<NewsItem[]>([]);
  const [item, setItem] = useState<NewsItem>(empty);
  const [editing, setEditing] = useState(false);
  const [lang, setLang] = useState<Lang>('eu');
  const load = () => run(async () => {
    const rows = await api.list<NewsItem>('news', 'order=date.desc');
    setNews(rows.map(row => ({ ...row, title: asLocalized(row.title), summary: asLocalized(row.summary), content: asLocalized(row.content) })));
  });
  useEffect(() => { void load(); }, []);

  const change = (next: Partial<NewsItem>) => { setItem(previous => ({ ...previous, ...next })); setDirty(true); };
  // El editor puede emitir el mismo HTML al montarse: solo cuenta como cambio si el texto es distinto.
  const setText = (field: 'title' | 'summary' | 'content', value: string) => { if (sameText(value, item[field][lang] ?? '')) return; setItem(previous => ({ ...previous, [field]: { ...previous[field], [lang]: value } })); setDirty(true); };
  const reset = () => { setItem(empty()); setEditing(false); setDirty(false); };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!(['es', 'eu', 'en'] as const).some(language => item.title[language]?.trim()) || !item.date) { setError('La noticia necesita un título en al menos un idioma y una fecha.'); return; }
    const image = (item.image ?? '').trim();
    if (image && !safeWebUrl(image)) { setError('La imagen debe usar una URL HTTPS o una ruta local que comience por /.'); return; }
    const payload = { title: item.title, date: item.date, summary: item.summary, content: item.content, image: image || null };
    const ok = await run(() => item.id > 0 ? api.update('news', 'id', item.id, payload) : api.insert('news', { ...payload, slug: slugFor(item.title) }));
    if (ok) { reset(); await load(); }
  };
  const remove = async (row: NewsItem) => {
    if (busy || !confirm('¿Eliminar esta noticia?')) return;
    if (await run(() => api.remove('news', 'id', row.id))) { if (item.id === row.id) reset(); await load(); }
  };

  return (
    <section>
      <div className="row between"><h2>Noticias</h2>{!editing && <button type="button" className="button" onClick={() => { if (canReplace(dirty)) { reset(); setEditing(true); } }}>Nueva noticia</button>}</div>
      {error && <p role="alert" className="error">{error}</p>}
      {editing && (
        <form className="card" onSubmit={save}>
          <fieldset disabled={busy}>
            <LanguageTabs value={lang} onChange={setLang} />
            {dirty && <p role="status" className="pending">Cambios sin guardar</p>}
            <label>Título ({lang.toUpperCase()})<input type="text" value={item.title[lang] ?? ''} onChange={e => setText('title', e.target.value)} /></label>
            <label>Fecha de publicación<input type="date" value={item.date} onChange={e => change({ date: e.target.value })} required /></label>
            <label>Resumen ({lang.toUpperCase()})<textarea rows={2} value={item.summary[lang] ?? ''} onChange={e => setText('summary', e.target.value)} /></label>
            <span className="label">Contenido completo ({lang.toUpperCase()})</span>
            <RichTextEditor key={item.id + ':' + lang} label="Contenido completo" value={item.content[lang] ?? ''} disabled={busy} uploadImage={uploadNewsImage} onUploadStateChange={setBusy} onChange={value => setText('content', value)} />
            <ImageUpload label="Imagen de la noticia" bucket="news-images" value={item.image ?? ''} onChange={url => change({ image: url })} onBusy={setBusy} showUrl />
            <div className="row"><button type="submit" className="button">Guardar</button><button type="button" className="button secondary" onClick={() => { if (canReplace(dirty)) reset(); }}>Cancelar</button></div>
          </fieldset>
        </form>
      )}
      <ul className="list">
        {news.map(row => (
          <li key={row.id}>
            {row.image ? <img alt="" src={row.image} /> : <span className="thumb" />}
            <div className="grow"><strong>{row.title.es || row.title.eu || row.title.en || 'Sin título'}</strong><br /><span className="muted">{row.date} · #{row.id}</span></div>
            <button type="button" className="icon" aria-label={`Editar noticia ${row.id}`} disabled={busy} onClick={() => { if (canReplace(dirty)) { setItem({ ...row, image: row.image ?? '' }); setEditing(true); setDirty(false); } }}><Edit /></button>
            <button type="button" className="icon danger" aria-label={`Eliminar noticia ${row.id}`} disabled={busy} onClick={() => remove(row)}><Trash2 /></button>
          </li>
        ))}
      </ul>
      {!busy && news.length === 0 && <p className="muted">No hay noticias.</p>}
    </section>
  );
}
