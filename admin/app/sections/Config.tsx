// Ajustes: SEO, Analytics, portada, partidos, directo, vídeos y estatutos (AdminPanel.tsx 514–549, 568, JSX 1076–1167). Sin SMTP.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2Icon, SaveIcon } from 'lucide-react';
import { api, type Lang, type Localized } from '../adminApi';
import { PUBLIC_SETTING_KEYS } from '../../../shared/contentContract';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { LANG_LABELS, LanguageTabs } from '../LanguageTabs';
import { ErrorNotice, PageHeader } from '../components/common';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Input, Textarea } from '../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { useTask } from '../useTask';

type Settings = Record<string, string>;
type Hero = Record<'season' | 'title_prefix' | 'title_highlight' | 'description', Localized>;
const HERO_FIELDS = ['season', 'title_prefix', 'title_highlight', 'description'] as const;
const emptyHero = (): Hero => ({ season: { es: '' }, title_prefix: { es: '' }, title_highlight: { es: '' }, description: { es: '' } });
const MEDIA = 'video/mp4,video/webm,image/jpeg,image/png,image/webp,image/gif';
const LOGOS = 'image/jpeg,image/png,image/webp,image/gif';

// URLs que deben ser HTTPS o rutas locales /..., con su nombre para el mensaje de error.
const URL_FIELDS: Record<string, string> = {
  bylaws_url: 'Estatutos', home_video_desktop: 'Vídeo de portada (ordenador)', home_video_mobile: 'Vídeo de portada (móvil)', home_video_link: 'Enlace del vídeo de portada',
  promo_video_desktop: 'Vídeo promocional (ordenador)', promo_video_mobile: 'Vídeo promocional (móvil)', promo_video_link: 'Enlace del vídeo promocional',
  next_match_ordizia_logo: 'Logo de Ordizia (partido 1)', next_match_opponent_logo: 'Logo del rival (partido 1)',
  next_match_2_ordizia_logo: 'Logo de Ordizia (partido 2)', next_match_2_opponent_logo: 'Logo del rival (partido 2)',
};

export function Config() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [settings, setSettings] = useState<Settings>();
  const [hero, setHero] = useState<Hero>(emptyHero);
  const [lang, setLang] = useState<Lang>('eu');
  const [tab, setTab] = useState('general');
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

  const set = (key: string, value: string) => { setSettings(previous => ({ ...previous!, [key]: value })); setDirty(true); };
  const setHeroText = (field: keyof Hero, value: string) => { setHero(previous => ({ ...previous, [field]: { ...previous[field], [lang]: value } })); setDirty(true); };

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
    if (ok) { setDirty(false); toast.success('Ajustes guardados', { description: 'El directo se actualiza al momento; lo demás, al publicar.' }); }
  };

  if (!settings) return <><PageHeader title="Ajustes" /><ErrorNotice onRetry={load}>{error}</ErrorNotice>{!error && <p className="text-sm text-muted-foreground">Cargando…</p>}</>;
  const field = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) =>
    <Field label={label} hint={hint}><Input type="text" {...props} value={settings[key] ?? ''} onChange={e => set(key, e.target.value)} /></Field>;
  const media = (key: string, label: string, accept = MEDIA) =>
    <ImageUpload label={label} accept={accept} bucket={file => file.type.startsWith('video/') ? 'videos' : accept === LOGOS ? 'logos' : 'news-images'} value={settings[key] ?? ''} onChange={url => set(key, url)} onBusy={setBusy} showUrl={accept === MEDIA} />;
  const section = (title: string, description: string | undefined, children: React.ReactNode) => (
    <Card><CardHeader><CardTitle>{title}</CardTitle>{description && <CardDescription>{description}</CardDescription>}</CardHeader><CardContent className="grid gap-4">{children}</CardContent></Card>
  );

  return (
    <form onSubmit={save} className="pb-20">
      <PageHeader title="Ajustes" description="Datos generales de la web, portada, próximos partidos y vídeos." actions={dirty ? <Badge variant="warning" role="status">Cambios sin guardar</Badge> : null} />
      <ErrorNotice>{error}</ErrorNotice>
      <fieldset disabled={busy} className="min-w-0">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList><TabsTrigger value="general">General</TabsTrigger><TabsTrigger value="portada">Portada</TabsTrigger><TabsTrigger value="partidos">Partidos y directo</TabsTrigger><TabsTrigger value="videos">Vídeos</TabsTrigger></TabsList>
          <TabsContent value="general" className="grid gap-4">
            {section('Buscadores y estadísticas', 'Título y descripción por defecto de la web, y Google Analytics.', <>
              {field('site_title_default', 'Título de la web por defecto')}
              <Field label="Descripción de la web por defecto" hint="Unas 150–160 letras. Sale en los resultados de Google."><Textarea rows={2} value={settings.site_description_default} onChange={e => set('site_description_default', e.target.value)} /></Field>
              {field('google_analytics_id', 'ID de medición de Google Analytics', { placeholder: 'G-XXXXXXXXXX' }, 'Déjalo vacío para no medir visitas.')}
            </>)}
            {section('Estatutos', undefined, field('bylaws_url', 'Dirección de los estatutos (PDF)', { inputMode: 'url' }))}
          </TabsContent>
          <TabsContent value="portada" className="grid gap-4">
            {section('Texto de la portada', 'El titular grande de la página de inicio.', <>
              <LanguageTabs value={lang} onChange={setLang} />
              <Field label={`Temporada (${LANG_LABELS[lang]})`}><Input value={hero.season[lang] ?? ''} onChange={e => setHeroText('season', e.target.value)} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Título, primera parte (${LANG_LABELS[lang]})`}><Input value={hero.title_prefix[lang] ?? ''} onChange={e => setHeroText('title_prefix', e.target.value)} /></Field>
                <Field label={`Título, parte destacada (${LANG_LABELS[lang]})`}><Input value={hero.title_highlight[lang] ?? ''} onChange={e => setHeroText('title_highlight', e.target.value)} /></Field>
              </div>
              <Field label={`Descripción (${LANG_LABELS[lang]})`}><Textarea rows={2} value={hero.description[lang] ?? ''} onChange={e => setHeroText('description', e.target.value)} /></Field>
            </>)}
          </TabsContent>
          <TabsContent value="partidos" className="grid gap-4 lg:grid-cols-2">
            {(['next_match', 'next_match_2'] as const).map((prefix, index) => <div key={prefix}>{section(index === 0 ? 'Próximo partido' : 'Segundo partido (opcional)', index === 1 ? 'Deja la fecha vacía para ocultarlo.' : undefined, <>
              {field(`${prefix}_category`, 'Categoría', { placeholder: 'p. ej. SUB 23' })}
              {field(`${prefix}_date`, 'Fecha y hora')}
              {field(`${prefix}_opponent`, 'Rival')}
              <fieldset className="flex gap-4 text-sm"><legend className="mb-1.5 text-sm font-medium">¿Dónde se juega?</legend>
                <label className="inline-flex items-center gap-2"><input type="radio" className="accent-primary" name={`${prefix}-home`} checked={settings[`${prefix}_is_home`] === 'true'} onChange={() => set(`${prefix}_is_home`, 'true')} />En casa</label>
                <label className="inline-flex items-center gap-2"><input type="radio" className="accent-primary" name={`${prefix}-home`} checked={settings[`${prefix}_is_home`] === 'false'} onChange={() => set(`${prefix}_is_home`, 'false')} />Fuera</label>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">{media(`${prefix}_ordizia_logo`, 'Logo de Ordizia', LOGOS)}{media(`${prefix}_opponent_logo`, 'Logo del rival', LOGOS)}</div>
              {field(index === 0 ? 'live_match_url' : 'live_match_2_url', 'Enlace de la emisión en directo', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=…' }, 'Se actualiza en la web al momento, sin publicar.')}
            </>)}</div>)}
          </TabsContent>
          <TabsContent value="videos" className="grid gap-4 lg:grid-cols-2">
            {(['home', 'promo'] as const).map(name => <div key={name}>{section(name === 'home' ? 'Vídeo de portada' : 'Vídeo promocional (bajo las noticias)', 'Vídeo (.mp4, .webm) o imagen.', <>
              {media(`${name}_video_desktop`, 'Versión para ordenador')}
              {media(`${name}_video_mobile`, 'Versión para móvil')}
              {field(`${name}_video_link`, 'Enlace del botón (opcional)', { inputMode: 'url' })}
            </>)}</div>)}
          </TabsContent>
        </Tabs>
      </fieldset>
      <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-3">
          {dirty && <span className="text-sm text-amber-800 dark:text-amber-300">Tienes cambios sin guardar</span>}
          <Button type="submit" disabled={busy}>{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}Guardar ajustes</Button>
        </div>
      </div>
    </form>
  );
}
