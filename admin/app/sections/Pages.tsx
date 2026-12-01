// Páginas: history, stadium, contact, membership, footer (AdminPanel.tsx 272–345, JSX 752–897), sin traducción automática.
import { useEffect, useRef, useState } from 'react';
import { api, uploadNewsImage, type Lang, type Localized } from '../adminApi';
import { ImageUpload } from '../ImageUpload';
import { LanguageTabs } from '../LanguageTabs';
import { RichTextEditor } from '../RichTextEditor';
import { sameText, useTask } from '../useTask';

type Slug = 'history' | 'stadium' | 'membership' | 'contact' | 'footer';
const LABELS: Record<Slug, string> = { history: 'Historia', stadium: 'Estadio', membership: 'Socios', contact: 'Contacto', footer: 'Footer' };
const L = (): Localized => ({ es: '' });
const DEFAULTS: Record<Slug, any> = {
  history: { heroImage: '', content: L(), p1: L(), p2: L(), p3: L(), milestoneTitle: L(), milestoneDesc: L() },
  stadium: { heroImage: '', content: L(), p1: L(), p2: L(), p3: L(), howToGet: L() },
  contact: { address: L(), schedule: L(), phone: '', emailGeneral: '', emailPress: '' },
  membership: { description: L(), notice: L(), friendPrice: 30, generalPrice: 130, youthPrice: 65 },
  footer: { description: L(), social: { facebook: '', twitter: '', instagram: '' }, contact: { address: L(), phone: '', email: '' } },
};

// Copiado de AdminPanel.tsx: rellena los campos que falten en filas antiguas y conserva los extra.
function mergeContentDefaults<T>(defaults: T, content: unknown): T {
  if (content === undefined || content === null) return defaults;
  if (typeof defaults === 'object' && defaults !== null) {
    if (typeof content === 'string' && 'es' in defaults) return { ...defaults, es: content };
    if (typeof content !== 'object' || Array.isArray(content)) throw new Error('Formato de contenido incompatible');
    const merged = { ...content } as Record<string, unknown>;
    for (const [key, value] of Object.entries(defaults)) merged[key] = mergeContentDefaults(value, (content as Record<string, unknown>)[key]);
    return merged as T;
  }
  if (typeof content !== typeof defaults || (typeof content === 'number' && !Number.isFinite(content))) throw new Error('Formato de contenido incompatible');
  return content as T;
}

export function Pages() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [slug, setSlug] = useState<Slug>('history');
  const [data, setData] = useState<any>();
  const [lang, setLang] = useState<Lang>('eu');
  // Página e idioma visibles ahora: un editor que se desmonta puede emitir tarde con los de su render.
  const visible = useRef({ slug, lang, loaded: false });
  visible.current = { slug, lang, loaded: Boolean(data) };
  const load = (target: Slug) => { setData(undefined); return run(async () => {
    const [row] = await api.list<{ content: unknown }>('pages_content', `slug=eq.${target}`);
    setData(mergeContentDefaults(structuredClone(DEFAULTS[target]), row?.content));
  }); };
  useEffect(() => { void load(slug); }, [slug]);

  const choose = (next: Slug) => { if (next === slug || (dirty && !confirm('Hay cambios sin guardar. ¿Descartarlos?'))) return; setDirty(false); setData(undefined); setSlug(next); }; // sin datos de la página anterior en el primer render
  const set = (path: string[], value: unknown) => {
    setData((previous: any) => {
      if (!previous) return previous;
      const next = structuredClone(previous); let node = next;
      for (const key of path.slice(0, -1)) { if (!node[key] || typeof node[key] !== 'object') return previous; node = node[key]; }
      node[path.at(-1)!] = value; return next;
    });
    setDirty(true);
  };
  const text = (path: string[]) => path.reduce((node, key) => node?.[key], data)?.[lang] ?? '';
  // El editor puede emitir el mismo HTML al montarse: solo cuenta como cambio si el texto es distinto.
  const setText = (path: string[], value: string) => {
    const now = visible.current;
    if (now.slug !== slug || now.lang !== lang || !now.loaded || sameText(value, text(path))) return;
    set([...path, lang], value);
  };
  const save = async () => {
    if (slug === 'membership' && ['friendPrice', 'generalPrice', 'youthPrice'].some(key => !Number.isFinite(data[key]) || data[key] < 0)) { setError('Los precios deben ser números válidos mayores o iguales a cero.'); return; }
    if (await run(() => api.upsert('pages_content', { slug, content: data, updated_at: new Date().toISOString() }))) setDirty(false);
  };

  const area = (path: string[], label: string, rows = 3) => <label>{label} ({lang.toUpperCase()})<textarea rows={rows} value={text(path)} onChange={e => setText(path, e.target.value)} /></label>;
  const line = (path: string[], label: string) => <label>{label} ({lang.toUpperCase()})<input value={text(path)} onChange={e => setText(path, e.target.value)} /></label>;
  const plain = (path: string[], label: string, type = 'text') => <label>{label}<input type={type} value={path.reduce((node, key) => node?.[key], data) ?? ''} onChange={e => set(path, e.target.value)} /></label>;
  const price = (key: string, label: string) => <label>{label} (€)<input type="number" min="0" step="0.01" value={data[key]} onChange={e => set([key], Number(e.target.value))} /></label>;

  return (
    <section>
      <h2>Páginas</h2>
      <div className="tabs">{(Object.keys(LABELS) as Slug[]).map(key => <button key={key} type="button" className={slug === key ? 'active' : ''} disabled={busy} onClick={() => choose(key)}>{LABELS[key]}</button>)}</div>
      {error && <p role="alert" className="error">{error} {!data && <button type="button" onClick={() => load(slug)}>Reintentar carga</button>}</p>}
      {data && (
        <div className="card">
          <fieldset disabled={busy}>
            <LanguageTabs value={lang} onChange={setLang} />
            {dirty && <p role="status" className="pending">Cambios sin guardar</p>}
            {(slug === 'history' || slug === 'stadium') && <>
              <ImageUpload label="Imagen de cabecera" bucket="news-images" value={data.heroImage} onChange={url => set(['heroImage'], url)} onBusy={setBusy} />
              <span className="label">Contenido ({lang.toUpperCase()})</span>
              <RichTextEditor key={slug + ':' + lang} label={`Contenido de ${LABELS[slug]}`} value={text(['content'])} disabled={busy} uploadImage={uploadNewsImage} onUploadStateChange={setBusy} onChange={value => setText(['content'], value)} />
              <details><summary>{slug === 'history' ? 'Párrafos y hito' : 'Párrafos y cómo llegar'}</summary>
                {area(['p1'], 'Párrafo 1', 4)}{area(['p2'], 'Párrafo 2', 4)}{area(['p3'], 'Párrafo 3', 4)}
                {slug === 'history' ? <>{line(['milestoneTitle'], 'Título del hito')}{line(['milestoneDesc'], 'Descripción del hito')}</> : line(['howToGet'], 'Cómo llegar (descripción breve)')}
              </details>
            </>}
            {slug === 'membership' && <>
              <div className="grid3">{price('friendPrice', 'Amigo')}{price('generalPrice', 'General')}{price('youthPrice', 'Joven')}</div>
              {area(['description'], 'Descripción de la campaña')}{area(['notice'], 'Aviso de domiciliación', 2)}
            </>}
            {slug === 'contact' && <>
              {area(['address'], 'Dirección completa')}{line(['schedule'], 'Horario de atención')}
              {plain(['phone'], 'Teléfono', 'tel')}{plain(['emailGeneral'], 'Email general', 'email')}{plain(['emailPress'], 'Email de prensa', 'email')}
            </>}
            {slug === 'footer' && <>
              {area(['description'], 'Descripción breve del club')}{line(['contact', 'address'], 'Dirección')}
              {plain(['contact', 'phone'], 'Teléfono')}{plain(['contact', 'email'], 'Email')}
              <h3>Redes sociales (URLs)</h3>
              {plain(['social', 'facebook'], 'Facebook', 'url')}{plain(['social', 'twitter'], 'Twitter / X', 'url')}{plain(['social', 'instagram'], 'Instagram', 'url')}
            </>}
            <button type="button" className="button" onClick={save}>Guardar cambios</button>
          </fieldset>
        </div>
      )}
    </section>
  );
}
