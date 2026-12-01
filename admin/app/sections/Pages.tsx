// Páginas: las 13 páginas fijas de la web y el pie (AdminPanel.tsx 272–345, JSX 752–897), sin traducción automática.
// #/paginas: listado. #/paginas/<slug>: edición en dos columnas. Solo las páginas actuales (sin páginas nuevas ni menú).
// Textos editables: history, stadium, contact, membership y footer (pages_content), con revisiones (L9).
// SEO tipo Yoast (L9) en las 13 páginas; parte de los textos de shared/seo.ts.
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeftIcon, FileTextIcon, Loader2Icon, PencilIcon, SaveIcon, SparklesIcon } from 'lucide-react';
import { api, uploadNewsImage, type Lang, type Localized, type SeoByLang } from '../adminApi';
import { PAGE_CONTENT, PAGE_LABELS, PAGE_NAMES, pageHtml, type PageSlug } from '../../../shared/contentContract';
import { pagePaths, type Page } from '../../../shared/routes';
import { applySiteSettings, metadataForRoute } from '../../../shared/seo';
import { ImageUpload } from '../ImageUpload';
import { LANG_LABELS, LANGS, LanguageTabs } from '../LanguageTabs';
import { RichTextEditor } from '../RichTextEditor';
import { EmptyState, ErrorNotice, PageHeader } from '../components/common';
import { Revisions } from '../components/Revisions';
import { emptySeo, sameSeo, SeoPanel, useSiteSettings } from '../components/SeoPanel';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Input, Textarea } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { href } from '../lib/router';
import { formatDateTime } from '../lib/utils';
import { sameText, useTask } from '../useTask';

type Slug = PageSlug;
const PAGES = Object.keys(pagePaths) as Page[];
/** Dirección del panel de cada página fija: la de sus textos (history…) o la clave en minúsculas (home, news…). */
const pageSlug = (page: Page) => PAGE_CONTENT[page] ?? page.toLowerCase();
const PAGE_OF: Record<string, Page> = Object.fromEntries(PAGES.map(page => [pageSlug(page), page]));
const FOOTER = 'footer' satisfies Slug;
/** Qué compone cada página que no tiene textos propios en el panel. */
const AUTOMATIC: Partial<Record<Page, string>> = {
  HOME: 'Portada (Ajustes), últimas noticias, vídeo, Instagram y patrocinadores.', NEWS: 'Listado de noticias publicadas.', LIVE: 'Directo y próximos partidos (Ajustes).',
  PHOTOS: 'Galería de fotos.', SPONSORS: 'Patrocinadores.', PRIVACY: 'Texto legal fijo.', COOKIES: 'Texto legal fijo.', LEGAL: 'Texto legal fijo.', BYLAWS: 'Estatutos (Ajustes).',
};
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

export function Pages({ param }: { param: string }) {
  const [version, setVersion] = useState(0); // remonta el editor tras restaurar una revisión
  if (param === FOOTER || Object.hasOwn(PAGE_OF, param)) {
    const page = param === FOOTER ? undefined : PAGE_OF[param];
    const slug = param === FOOTER ? FOOTER : PAGE_CONTENT[page!];
    return <PageEditor key={`${param}:${version}`} page={page} slug={slug} onRestored={() => setVersion(v => v + 1)} />;
  }
  if (param) return <EmptyState icon={FileTextIcon} title="Esta página no existe" action={<Button asChild variant="outline"><a href={href('paginas')}>Volver a Páginas</a></Button>} />;
  return <PageList />;
}

function PageList() {
  const { error, run } = useTask();
  const [updated, setUpdated] = useState<Record<string, string>>({});
  const load = () => run(async () => {
    const rows = await api.list<{ slug: string; updated_at: string }>('pages_content', 'select=slug,updated_at');
    setUpdated(Object.fromEntries(rows.map(row => [row.slug, row.updated_at])));
  });
  useEffect(() => { void load(); }, []);
  const rows: { key: string; name: string; path: string; slug?: Slug; seo: boolean }[] = [
    ...PAGES.map(page => ({ key: pageSlug(page), name: PAGE_NAMES[page], path: pagePaths[page], slug: PAGE_CONTENT[page], seo: true })),
    { key: FOOTER, name: PAGE_LABELS.footer, path: 'Todas las páginas (pie)', slug: FOOTER, seo: false },
  ];
  return (
    <>
      <PageHeader title="Páginas" description="Textos y SEO de las páginas fijas de la web. El menú y las páginas nuevas no se editan desde aquí." />
      <ErrorNotice onRetry={load}>{error}</ErrorNotice>
      <Card>
        <Table>
          <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Página</TableHead><TableHead className="hidden sm:table-cell">Dirección</TableHead><TableHead className="hidden md:table-cell">Contenido</TableHead><TableHead className="hidden lg:table-cell">Última modificación</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map(row => (
              <TableRow key={row.key}>
                <TableCell><a href={href('paginas', row.key)} className="font-medium hover:underline">{row.name}</a></TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell"><code className="text-xs">{row.path}</code></TableCell>
                <TableCell className="hidden md:table-cell">{row.slug ? <Badge variant="brand">Textos{row.seo ? ' y SEO' : ''}</Badge> : <Badge variant="muted">Solo SEO</Badge>}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{row.slug && updated[row.slug] ? formatDateTime(Date.parse(updated[row.slug])) : '–'}</TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" asChild><a href={href('paginas', row.key)} aria-label={`Editar ${row.name}`}><PencilIcon /></a></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}

function PageEditor({ page, slug, onRestored }: { page?: Page; slug?: Slug; onRestored: () => void }) {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [data, setData] = useState<any>(slug ? undefined : null);
  const [updatedAt, setUpdatedAt] = useState('');
  const [contentDirty, setContentDirty] = useState(false); // textos cambiados (el SEO se guarda aparte)
  const [lang, setLang] = useState<Lang>(slug ? 'eu' : 'es');
  const [seo, setSeo] = useState<SeoByLang>({});
  const [savedSeo, setSavedSeo] = useState<SeoByLang>({});
  const settings = useSiteSettings();
  // Idioma visible ahora: un editor que se desmonta puede emitir tarde con el de su render.
  const visible = useRef({ lang, loaded: false });
  visible.current = { lang, loaded: Boolean(data) };
  const load = () => run(async () => {
    if (slug) {
      const [row] = await api.list<{ content: unknown; updated_at: string }>('pages_content', `slug=eq.${slug}`);
      setData(mergeContentDefaults(structuredClone(DEFAULTS[slug]), row?.content));
      setUpdatedAt(row?.updated_at ?? '');
    }
    if (page) { const stored = await api.seo('page', page); setSeo(stored); setSavedSeo(stored); }
  });
  useEffect(() => { void load(); }, []);
  const seoChanged = LANGS.some(l => !sameSeo(seo[l], savedSeo[l]));

  const set = (path: string[], value: unknown) => {
    setData((previous: any) => {
      if (!previous) return previous;
      const next = structuredClone(previous); let node = next;
      for (const key of path.slice(0, -1)) { if (!node[key] || typeof node[key] !== 'object') return previous; node = node[key]; }
      node[path.at(-1)!] = value; return next;
    });
    setDirty(true); setContentDirty(true);
  };
  const text = (path: string[]) => path.reduce((node, key) => node?.[key], data)?.[lang] ?? '';
  // El editor puede emitir el mismo HTML al montarse: solo cuenta como cambio si el texto es distinto.
  const setText = (path: string[], value: string) => {
    const now = visible.current;
    if (now.lang !== lang || !now.loaded || sameText(value, text(path))) return;
    set([...path, lang], value);
  };
  const save = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (slug === 'membership' && ['friendPrice', 'generalPrice', 'youthPrice'].some(key => !Number.isFinite(data[key]) || data[key] < 0)) { setError('Los precios deben ser números válidos mayores o iguales a cero.'); return; }
    const now = new Date().toISOString();
    const ok = await run(async () => {
      if (slug && contentDirty) { await api.upsert('pages_content', { slug, content: data, updated_at: now }); setUpdatedAt(now); }
      if (page && seoChanged) { const stored = await api.saveSeo('page', page, Object.fromEntries(LANGS.map(l => [l, seo[l] ?? emptySeo()]))); setSeo(stored); setSavedSeo(stored); }
    });
    if (ok) { setDirty(false); setContentDirty(false); toast.success('Página guardada', { description: 'Se verá en la web cuando pulses Publicar.' }); }
  };

  const label = (name: string) => `${name} (${LANG_LABELS[lang]})`;
  const area = (path: string[], name: string, rows = 3) => <Field label={label(name)}><Textarea rows={rows} value={text(path)} onChange={e => setText(path, e.target.value)} /></Field>;
  const line = (path: string[], name: string) => <Field label={label(name)}><Input value={text(path)} onChange={e => setText(path, e.target.value)} /></Field>;
  const plain = (path: string[], name: string, type = 'text') => <Field label={name}><Input type={type} value={path.reduce((node, key) => node?.[key], data) ?? ''} onChange={e => set(path, e.target.value)} /></Field>;
  const price = (key: string, name: string) => <Field label={`${name} (€)`}><Input type="number" min="0" step="0.01" value={data[key]} onChange={e => set([key], Number(e.target.value))} /></Field>;
  const hasHero = slug === 'history' || slug === 'stadium';
  const title = page ? PAGE_NAMES[page] : PAGE_LABELS.footer;
  const path = page ? pagePaths[page] : 'Todas las páginas (pie)';
  const base = page ? metadataForRoute({ page }, lang) : null;
  const defaults = page && base ? { ...(lang === 'es' ? applySiteSettings(base, page, settings) : base), image: null } : null;
  const ready = data !== undefined;

  return (
    <form onSubmit={save}>
      <PageHeader
        back={<a href={href('paginas')} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-4" />Páginas</a>}
        title={title}
        description={<>En la web: <code className="text-xs">{path}</code></>}
        actions={dirty || seoChanged ? <Badge variant="warning" role="status">Cambios sin guardar</Badge> : null}
      />
      <ErrorNotice onRetry={!ready ? load : undefined}>{error}</ErrorNotice>
      {!ready && !error && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {ready && (
        <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="self-start">
            <CardContent className="grid gap-4 p-5">
              <LanguageTabs value={lang} onChange={setLang} />
              {!slug && page && (
                <div className="flex gap-3 rounded-lg bg-muted/60 p-4 text-sm">
                  <SparklesIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div><p className="font-medium">Esta página se compone sola</p><p className="text-muted-foreground">{AUTOMATIC[page]} Aquí puedes ajustar cómo aparece en Google y en las redes, en cada idioma.</p></div>
                </div>
              )}
              {hasHero && <>
                <div className="grid gap-1.5">
                  <span className="text-sm font-medium">{label('Contenido')}</span>
                  <div className="overflow-hidden rounded-md border border-input bg-card">
                    <RichTextEditor key={slug + ':' + lang} label={`Contenido de ${title}`} value={text(['content'])} disabled={busy} uploadImage={uploadNewsImage} onUploadStateChange={setBusy} onChange={value => setText(['content'], value)} />
                  </div>
                </div>
                <details className="rounded-lg border p-4 [&_summary]:cursor-pointer">
                  <summary className="text-sm font-medium">{slug === 'history' ? 'Párrafos y hito' : 'Párrafos y cómo llegar'}</summary>
                  <div className="mt-4 grid gap-4">
                    {area(['p1'], 'Párrafo 1', 4)}{area(['p2'], 'Párrafo 2', 4)}{area(['p3'], 'Párrafo 3', 4)}
                    {slug === 'history' ? <>{line(['milestoneTitle'], 'Título del hito')}{line(['milestoneDesc'], 'Descripción del hito')}</> : line(['howToGet'], 'Cómo llegar (descripción breve)')}
                  </div>
                </details>
              </>}
              {slug === 'membership' && <>
                <div className="grid gap-4 sm:grid-cols-3">{price('friendPrice', 'Amigo')}{price('generalPrice', 'General')}{price('youthPrice', 'Joven')}</div>
                {area(['description'], 'Descripción de la campaña')}{area(['notice'], 'Aviso de domiciliación', 2)}
              </>}
              {slug === 'contact' && <>
                {area(['address'], 'Dirección completa')}{line(['schedule'], 'Horario de atención')}
                <div className="grid gap-4 sm:grid-cols-3">{plain(['phone'], 'Teléfono', 'tel')}{plain(['emailGeneral'], 'Email general', 'email')}{plain(['emailPress'], 'Email de prensa', 'email')}</div>
              </>}
              {slug === 'footer' && <>
                {area(['description'], 'Descripción breve del club')}{line(['contact', 'address'], 'Dirección')}
                <div className="grid gap-4 sm:grid-cols-2">{plain(['contact', 'phone'], 'Teléfono')}{plain(['contact', 'email'], 'Email')}</div>
                <h3 className="pt-2 font-semibold">Redes sociales (direcciones web)</h3>
                <div className="grid gap-4 sm:grid-cols-3">{plain(['social', 'facebook'], 'Facebook', 'url')}{plain(['social', 'twitter'], 'Twitter / X', 'url')}{plain(['social', 'instagram'], 'Instagram', 'url')}</div>
              </>}
            </CardContent>
          </Card>
          <div className="grid min-w-0 content-start gap-4">
            <Card>
              <CardHeader><CardTitle>Guardar</CardTitle></CardHeader>
              <CardContent className="grid gap-3">
                <p className="text-xs text-muted-foreground">{slug ? (updatedAt ? `Última modificación: ${formatDateTime(Date.parse(updatedAt))}. ` : 'Sin cambios guardados todavía. ') : ''}Se verá en la web cuando pulses <strong>Publicar</strong>.</p>
                <Button type="submit" className="w-full">{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}Guardar cambios</Button>
                {slug && <Revisions type="page" id={slug} dirty={dirty || seoChanged} onRestored={onRestored} initialLang={lang} />}
              </CardContent>
            </Card>
            {hasHero && <Card>
              <CardHeader><CardTitle>Imagen de cabecera</CardTitle></CardHeader>
              <CardContent><ImageUpload label="Imagen de cabecera" bucket="news-images" value={data.heroImage} onChange={url => set(['heroImage'], url)} onBusy={setBusy} /></CardContent>
            </Card>}
            {page && defaults && <SeoPanel lang={lang} value={seo[lang]} onChange={next => { setSeo(previous => ({ ...previous, [lang]: next })); setDirty(true); }}
              defaults={defaults} html={pageHtml(page, data, lang)} path={path} onBusy={setBusy} />}
          </div>
        </fieldset>
      )}
    </form>
  );
}
