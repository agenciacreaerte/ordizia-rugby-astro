// SEO tipo Yoast (L9) en el panel lateral de edición: título SEO, metadescripción, frase clave, imagen para redes y noindex,
// con semáforo de SEO y legibilidad (shared/seoAnalysis.ts) y vistas previas de Google (escritorio y móvil) y de redes (Open Graph).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { EyeIcon, MonitorIcon, SmartphoneIcon } from 'lucide-react';
import { api, type Lang, type SeoFields } from '../adminApi';
import { DEFAULT_IMAGE, SITE_NAME, SITE_URL, type SiteSettings } from '../../../shared/seo';
import { analyze, DESCRIPTION_LENGTH, TITLE_LENGTH, type Check, type Light } from '../../../shared/seoAnalysis';
import { localePath } from '../../../shared/routes';
import { ImageUpload } from '../ImageUpload';
import { LANG_LABELS } from '../LanguageTabs';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Field, Input, Textarea } from './ui/input';

export const emptySeo = (): SeoFields => ({ title: '', description: '', keyphrase: '', image: null, noindex: false });
export const sameSeo = (a: SeoFields | undefined, b: SeoFields | undefined) => JSON.stringify(a ?? emptySeo()) === JSON.stringify(b ?? emptySeo());

// Ajustes del sitio (título y descripción por defecto): cambian los valores por defecto de la raíz (ES), como en la web.
let settings: SiteSettings | undefined;
let settingsLoading = false;
const settingsListeners = new Set<() => void>();
export function useSiteSettings() {
  useEffect(() => {
    if (settings || settingsLoading) return;
    settingsLoading = true;
    api.list<{ key: string; value: string | null }>('app_settings').then(rows => {
      const value = (key: string) => rows.find(row => row.key === key)?.value ?? '';
      settings = { site_title_default: value('site_title_default'), site_description_default: value('site_description_default'), google_analytics_id: '' };
      settingsListeners.forEach(listener => listener());
    }).catch(() => { settingsLoading = false; });
  }, []);
  return useSyncExternalStore(listener => { settingsListeners.add(listener); return () => { settingsListeners.delete(listener); }; }, () => settings)
    ?? { site_title_default: '', site_description_default: '', google_analytics_id: '' };
}

export const LIGHT_LABEL: Record<Light, string> = { good: 'Bien', ok: 'Mejorable', bad: 'Problemas' };
const DOT: Record<Light, string> = { good: 'bg-emerald-500', ok: 'bg-amber-500', bad: 'bg-red-600' };
export function LightDot({ score, className }: { score: Light; className?: string }) {
  return <span className={cn('inline-block size-2.5 shrink-0 rounded-full', DOT[score], className)} aria-hidden="true" />;
}
function Score({ label, score }: { label: string; score: Light | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium" data-testid={`score-${label}`}>
      {score ? <LightDot score={score} /> : <span className="size-2.5 rounded-full bg-muted-foreground/40" aria-hidden="true" />}
      {label}: {score ? LIGHT_LABEL[score] : 'sin texto'}
    </span>
  );
}

function Meter({ length, min, max, status, usingDefault }: { length: number; min: number; max: number; status?: Light; usingDefault: boolean }) {
  return (
    <span className="grid gap-1">
      <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={cn('block h-full rounded-full', status ? DOT[status] : 'bg-muted-foreground/40')} style={{ width: `${Math.min(100, (length / max) * 100)}%` }} />
      </span>
      <span className="text-xs text-muted-foreground">{length} caracteres (ideal: {min}–{max}){usingDefault ? ' · se usa el texto por defecto' : ''}</span>
    </span>
  );
}

const cut = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const breadcrumb = (path: string) => ['ordiziarugby.eus', ...path.split('/').filter(Boolean)].join(' › ');

/** Resultado de Google aproximado: escritorio (600 px, ~60/160 caracteres) o móvil (360 px, ~70/120). */
export function GooglePreview({ mode, title, description, path }: { mode: 'desktop' | 'mobile'; title: string; description: string; path: string }) {
  const desktop = mode === 'desktop';
  return (
    <div className={cn('rounded-lg bg-white p-4 font-[arial,sans-serif] text-left dark:bg-[#202124]', desktop ? 'max-w-[600px]' : 'max-w-[360px] border border-[#dadce0] dark:border-[#3c4043]')} data-testid={`google-${mode}`}>
      <div className="mb-1 flex items-center gap-2">
        <img src="/club-mark.svg" alt="" className="size-6 rounded-full border border-[#dadce0] bg-white p-0.5" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm text-[#202124] dark:text-[#dadce0]">{SITE_NAME}</span>
          <span className="block truncate text-xs text-[#4d5156] dark:text-[#bdc1c6]">{breadcrumb(path)}</span>
        </span>
      </div>
      <p className={cn('leading-snug text-[#1a0dab] dark:text-[#8ab4f8]', desktop ? 'text-xl' : 'text-lg')}>{cut(title, desktop ? 60 : 70)}</p>
      <p className="mt-1 text-sm leading-normal text-[#4d5156] dark:text-[#bdc1c6]">{cut(description, desktop ? 160 : 120)}</p>
    </div>
  );
}

/** Tarjeta al compartir en redes (Open Graph): imagen 1,91:1, dominio, título y descripción. */
export function SocialPreview({ title, description, image }: { title: string; description: string; image: string }) {
  return (
    <div className="max-w-[500px] overflow-hidden rounded-lg border bg-card text-left" data-testid="og-preview">
      <div className="aspect-[1.91/1] bg-muted"><img src={image} alt="" className="h-full w-full object-cover" /></div>
      <div className="grid gap-0.5 border-t bg-muted/50 px-3 py-2">
        <span className="text-[11px] tracking-wide text-muted-foreground uppercase">ordiziarugby.eus</span>
        <span className="line-clamp-2 text-sm font-semibold">{title}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground">{description}</span>
      </div>
    </div>
  );
}

function Checks({ title, checks }: { title: string; checks: Check[] }) {
  const order: Record<Light, number> = { bad: 0, ok: 1, good: 2 };
  return (
    <div className="grid gap-1.5">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      <ul className="grid gap-1.5">
        {[...checks].sort((a, b) => order[a.status] - order[b.status]).map(check => (
          <li key={check.id} className="flex gap-2 text-sm"><LightDot score={check.status} className="mt-1.5" /><span><span className="sr-only">{LIGHT_LABEL[check.status]}: </span>{check.text}</span></li>
        ))}
      </ul>
    </div>
  );
}

type Props = {
  lang: Lang;
  value: SeoFields | undefined;
  onChange: (next: SeoFields) => void;
  /** Lo que sale en la web sin datos SEO. */
  defaults: { title: string; description: string; image: string | null };
  /** Noticia sin resumen: la web usaría la descripción genérica de Noticias (cuenta como «sin metadescripción»). */
  descriptionMissing?: boolean;
  /** Texto editable (HTML) para el análisis; null si la página no tiene texto propio. */
  html: string | null;
  /** Ruta en la web sin prefijo de idioma (/noticias/7, /historia…). */
  path: string;
  /** false: este idioma no tiene versión en la web (la noticia no está traducida). */
  available?: boolean;
  onBusy?: (busy: boolean) => void;
  tabs?: React.ReactNode;
};

export function SeoPanel({ lang, value, onChange, defaults, descriptionMissing, html, path, available = true, onBusy, tabs }: Props) {
  const seo = value ?? emptySeo();
  const [preview, setPreview] = useState<'desktop' | 'mobile'>('mobile');
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<SeoFields>) => onChange({ ...seo, ...patch });
  const title = seo.title.trim() || defaults.title;
  const description = seo.description.trim() || defaults.description;
  const image = seo.image || defaults.image || DEFAULT_IMAGE;
  const url = localePath(path, lang);
  const analysis = useMemo(() => analyze({
    lang, title, description: seo.description.trim() || (descriptionMissing ? '' : defaults.description), keyphrase: seo.keyphrase, html, siteUrl: SITE_URL,
  }), [lang, title, description, seo.description, seo.keyphrase, html, descriptionMissing, defaults.description]);
  const status = (id: string) => analysis.seo.checks.find(check => check.id === id)?.status;

  return (
    <Card data-testid="seo-panel">
      <CardHeader className="gap-2">
        <CardTitle>SEO ({LANG_LABELS[lang]})</CardTitle>
        <div className="flex flex-wrap gap-1.5"><Score label="SEO" score={analysis.seo.score} /><Score label="Legibilidad" score={analysis.readability?.score ?? null} /></div>
      </CardHeader>
      <CardContent className="grid gap-4">
        {tabs}
        {!available && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Esta noticia aún no tiene versión en {LANG_LABELS[lang].toLowerCase()}: estos datos se usarán cuando la tenga.</p>}
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Vista previa en Google</span>
            <div className="inline-flex rounded-md bg-muted p-0.5" role="group" aria-label="Tipo de vista previa">
              <Button type="button" size="icon" variant="ghost" className={cn('size-7', preview === 'mobile' && 'bg-card shadow-sm')} aria-pressed={preview === 'mobile'} aria-label="Móvil" onClick={() => setPreview('mobile')}><SmartphoneIcon /></Button>
              <Button type="button" size="icon" variant="ghost" className={cn('size-7', preview === 'desktop' && 'bg-card shadow-sm')} aria-pressed={preview === 'desktop'} aria-label="Escritorio" onClick={() => setPreview('desktop')}><MonitorIcon /></Button>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border bg-white dark:bg-[#202124]"><GooglePreview mode={preview} title={title} description={description} path={url} /></div>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><EyeIcon />Ver vistas previas a tamaño real</Button>
        </div>
        <Field label="Frase clave" hint="La búsqueda por la que quieres aparecer, p. ej. «rugby Ordizia».">
          <Input value={seo.keyphrase} maxLength={100} onChange={e => set({ keyphrase: e.target.value })} />
        </Field>
        <div className="grid gap-1.5">
          <Field label="Título SEO"><Input value={seo.title} maxLength={120} placeholder={defaults.title} onChange={e => set({ title: e.target.value })} /></Field>
          <Meter length={title.length} min={TITLE_LENGTH.min} max={TITLE_LENGTH.max} status={status('title-length')} usingDefault={!seo.title.trim()} />
        </div>
        <div className="grid gap-1.5">
          <Field label="Metadescripción"><Textarea rows={4} value={seo.description} maxLength={320} placeholder={descriptionMissing ? 'Escribe un resumen de la página para Google' : defaults.description} onChange={e => set({ description: e.target.value })} /></Field>
          <Meter length={seo.description.trim() || !descriptionMissing ? description.length : 0} min={DESCRIPTION_LENGTH.min} max={DESCRIPTION_LENGTH.max} status={status('description-length')} usingDefault={!seo.description.trim()} />
        </div>
        <ImageUpload label="Imagen para redes sociales" bucket="news-images" value={seo.image ?? ''} onChange={url => set({ image: url || null })} onBusy={onBusy}
          hint={seo.image ? undefined : 'Sin elegir: se usa la imagen destacada o el escudo del club.'} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={seo.noindex} onChange={e => set({ noindex: e.target.checked })} />
          <span><span className="font-medium">Ocultar en los buscadores</span><span className="block text-xs text-muted-foreground">Añade «noindex» y la quita del mapa del sitio. La página sigue visible en la web.</span></span>
        </label>
        <details className="rounded-lg border p-3 [&_summary]:cursor-pointer" open>
          <summary className="text-sm font-medium">Análisis ({analysis.seo.checks.filter(check => check.status !== 'good').length + (analysis.readability?.checks.filter(check => check.status !== 'good').length ?? 0)} por mejorar)</summary>
          <div className="mt-3 grid gap-4">
            <Checks title="SEO" checks={analysis.seo.checks} />
            {analysis.readability ? <Checks title={lang === 'es' ? 'Legibilidad' : 'Legibilidad (comprobaciones generales)'} checks={analysis.readability.checks} />
              : <p className="text-xs text-muted-foreground">{html === null ? 'Esta página se compone sola: la legibilidad se analiza en las páginas con texto propio.' : 'Escribe el texto para analizar la legibilidad.'}</p>}
          </div>
        </details>
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Vistas previas ({LANG_LABELS[lang]})</DialogTitle>
            <DialogDescription>Aproximadas: Google puede cortar o cambiar el texto.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5">
            <section className="grid gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><MonitorIcon className="size-4" />Google en el ordenador</h3><div className="overflow-x-auto rounded-lg border bg-white dark:bg-[#202124]"><GooglePreview mode="desktop" title={title} description={description} path={url} /></div></section>
            <section className="grid gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><SmartphoneIcon className="size-4" />Google en el móvil</h3><div className="rounded-lg bg-[#f1f3f4] p-3 dark:bg-[#171717]"><GooglePreview mode="mobile" title={title} description={description} path={url} /></div></section>
            <section className="grid gap-2"><h3 className="text-sm font-semibold">Al compartir en redes (Facebook, WhatsApp, X…)</h3><SocialPreview title={title} description={description} image={image} /></section>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
