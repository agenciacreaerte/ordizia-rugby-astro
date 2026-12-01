// Config: SEO, Analytics, portada, partidos, directo, vídeos y estatutos (AdminPanel.tsx 514–549, 568, JSX 1076–1167). Sin SMTP.
import { useEffect, useState } from 'react';
import { api, type Lang, type Localized } from '../adminApi';
import { PUBLIC_SETTING_KEYS } from '../../../shared/contentContract';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { LanguageTabs } from '../LanguageTabs';
import { useTask } from '../useTask';

type Settings = Record<string, string>;
type Hero = Record<'season' | 'title_prefix' | 'title_highlight' | 'description', Localized>;
const HERO_FIELDS = ['season', 'title_prefix', 'title_highlight', 'description'] as const;
const emptyHero = (): Hero => ({ season: { es: '' }, title_prefix: { es: '' }, title_highlight: { es: '' }, description: { es: '' } });
const MEDIA = 'video/mp4,video/webm,image/jpeg,image/png,image/webp,image/gif';
const LOGOS = 'image/jpeg,image/png,image/webp,image/gif';

// URLs que deben ser HTTPS o rutas locales /..., con su nombre para el mensaje de error.
const URL_FIELDS: Record<string, string> = {
  bylaws_url: 'Estatutos', home_video_desktop: 'Medio home desktop', home_video_mobile: 'Medio home mobile', home_video_link: 'Enlace home',
  promo_video_desktop: 'Medio promo desktop', promo_video_mobile: 'Medio promo mobile', promo_video_link: 'Enlace promo',
  next_match_ordizia_logo: 'Logo Ordizia partido 1', next_match_opponent_logo: 'Logo rival partido 1',
  next_match_2_ordizia_logo: 'Logo Ordizia partido 2', next_match_2_opponent_logo: 'Logo rival partido 2',
};

export function Config() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [settings, setSettings] = useState<Settings>();
  const [hero, setHero] = useState<Hero>(emptyHero);
  const [lang, setLang] = useState<Lang>('eu');
  const [saved, setSaved] = useState(false);
  const load = () => run(async () => {
    const [rows, heroRows] = await Promise.all([api.list<{ key: string; value: string | null }>('app_settings'), api.list<Partial<Hero>>('hero', 'id=eq.1')]);
    const values: Settings = Object.fromEntries(PUBLIC_SETTING_KEYS.map(key => [key, '']));
    for (const row of rows) values[row.key] = row.value ?? '';
    if (!values.next_match_is_home) values.next_match_is_home = 'true';
    if (!values.next_match_2_is_home) values.next_match_2_is_home = 'true';
    setSettings(values);
    const current = emptyHero();
    for (const field of HERO_FIELDS) { const value = heroRows[0]?.[field] as unknown; if (value && typeof value === 'object') current[field] = value as Localized; else if (typeof value === 'string') current[field] = { es: value }; }
    setHero(current);
  });
  useEffect(() => { void load(); }, []);

  const set = (key: string, value: string) => { setSettings(previous => ({ ...previous!, [key]: value })); setDirty(true); setSaved(false); };
  const setHeroText = (field: keyof Hero, value: string) => { setHero(previous => ({ ...previous, [field]: { ...previous[field], [lang]: value } })); setDirty(true); setSaved(false); };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!settings || busy) return;
    const invalid = Object.entries(URL_FIELDS).find(([key]) => settings[key]?.trim() && !safeWebUrl(settings[key]));
    if (invalid) { setError(`${invalid[1]}: usa una URL HTTPS o una ruta local que comience por /.`); return; }
    if (['live_match_url', 'live_match_2_url'].some(key => settings[key]?.trim() && !safeWebUrl(settings[key], false))) { setError('Los enlaces de emisión deben usar una URL HTTPS válida.'); return; }
    const ok = await run(async () => {
      await api.upsert('app_settings', PUBLIC_SETTING_KEYS.map(key => ({ key, value: settings[key] ?? '' })));
      await api.upsert('hero', { id: 1, ...hero });
    });
    if (ok) { setDirty(false); setSaved(true); }
  };

  if (!settings) return <section><h2>Configuración</h2>{error && <p role="alert" className="error">{error} <button type="button" onClick={load}>Reintentar carga</button></p>}</section>;
  const field = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <label>{label}<input type="text" {...props} value={settings[key] ?? ''} onChange={e => set(key, e.target.value)} /></label>;
  const media = (key: string, label: string, accept = MEDIA) =>
    <ImageUpload label={label} accept={accept} bucket={file => file.type.startsWith('video/') ? 'videos' : accept === LOGOS ? 'logos' : 'news-images'} value={settings[key] ?? ''} onChange={url => set(key, url)} onBusy={setBusy} showUrl={accept === MEDIA} />;

  return (
    <section>
      <h2>Configuración</h2>
      {error && <p role="alert" className="error">{error}</p>}
      <form onSubmit={save}><fieldset disabled={busy}>
        {dirty && <p role="status" className="pending">Cambios sin guardar</p>}
        {saved && <p role="status" className="ok">Configuración guardada.</p>}
        <div className="card"><h3>SEO y Google Analytics</h3>
          {field('site_title_default', 'Título web por defecto')}
          {field('google_analytics_id', 'ID de medición GA4 (G-XXXXXXXXXX)', { placeholder: 'G-...' })}
          <label>Meta descripción global<textarea rows={2} value={settings.site_description_default} onChange={e => set('site_description_default', e.target.value)} /></label>
        </div>
        <div className="card"><h3>Portada (hero)</h3>
          <LanguageTabs value={lang} onChange={setLang} />
          <label>Temporada ({lang.toUpperCase()})<input value={hero.season[lang] ?? ''} onChange={e => setHeroText('season', e.target.value)} /></label>
          <label>Título, prefijo ({lang.toUpperCase()})<input value={hero.title_prefix[lang] ?? ''} onChange={e => setHeroText('title_prefix', e.target.value)} /></label>
          <label>Título, destacado ({lang.toUpperCase()})<input value={hero.title_highlight[lang] ?? ''} onChange={e => setHeroText('title_highlight', e.target.value)} /></label>
          <label>Descripción ({lang.toUpperCase()})<textarea rows={2} value={hero.description[lang] ?? ''} onChange={e => setHeroText('description', e.target.value)} /></label>
        </div>
        {(['next_match', 'next_match_2'] as const).map((prefix, index) => (
          <div className="card" key={prefix}><h3>{index === 0 ? 'Próximo partido (principal)' : 'Próximo partido 2 (opcional)'}</h3>
            {index === 1 && <p className="muted">Deja la fecha vacía para ocultar este bloque.</p>}
            {field(`${prefix}_category`, 'Categoría', { placeholder: 'ej. SUB 23' })}
            {field(`${prefix}_date`, 'Fecha / hora')}
            {field(`${prefix}_opponent`, 'Rival')}
            <div className="row">
              <label className="inline"><input type="radio" name={`${prefix}-home`} checked={settings[`${prefix}_is_home`] === 'true'} onChange={() => set(`${prefix}_is_home`, 'true')} /> En casa</label>
              <label className="inline"><input type="radio" name={`${prefix}-home`} checked={settings[`${prefix}_is_home`] === 'false'} onChange={() => set(`${prefix}_is_home`, 'false')} /> Fuera</label>
            </div>
            {media(`${prefix}_ordizia_logo`, 'Logo Ordizia', LOGOS)}
            {media(`${prefix}_opponent_logo`, 'Logo rival', LOGOS)}
            {field(index === 0 ? 'live_match_url' : 'live_match_2_url', 'Enlace de la emisión en directo', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=...' })}
          </div>
        ))}
        {(['home', 'promo'] as const).map(section => (
          <div className="card" key={section}><h3>{section === 'home' ? 'Vídeo de portada' : 'Vídeo promocional (bajo noticias)'}</h3>
            <p className="muted">Vídeo (.mp4, .webm) o imagen.</p>
            {media(`${section}_video_desktop`, 'Versión escritorio')}
            {media(`${section}_video_mobile`, 'Versión móvil')}
            {field(`${section}_video_link`, 'Enlace del botón (opcional)', { inputMode: 'url' })}
          </div>
        ))}
        <div className="card"><h3>Estatutos</h3>
          {field('bylaws_url', 'URL de los estatutos (PDF)', { inputMode: 'url' })}
        </div>
        <button type="submit" className="button">Guardar toda la configuración</button>
      </fieldset></form>
    </section>
  );
}
