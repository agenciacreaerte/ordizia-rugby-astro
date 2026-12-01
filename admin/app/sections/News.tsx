// Noticias (AdminPanel.tsx 392, 406, JSX 898–935), sin traducción automática.
// #/noticias: tabla con búsqueda, filtros de estado e idioma, orden por fecha y papelera. #/noticias/<id> o /nueva: edición en dos columnas.
// L9: borrador o publicada (sin programación), papelera (30 días), revisiones y SEO tipo Yoast en el panel lateral.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, FileClockIcon, GlobeIcon, Loader2Icon, NewspaperIcon, PencilIcon, PlusIcon, RotateCcwIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { api, uploadNewsImage, type Lang, type Localized, type NewsStatus, type SeoByLang } from '../adminApi';
import { safeWebUrl } from '../../../shared/safeUrls';
import { localizedText } from '../../../shared/localizedText';
import { newsDefaultMetadata } from '../../../shared/seo';
import { ImageUpload } from '../ImageUpload';
import { LANG_LABELS, LANGS, LanguageTabs } from '../LanguageTabs';
import { RichTextEditor } from '../RichTextEditor';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Revisions } from '../components/Revisions';
import { emptySeo, sameSeo, SeoPanel, useSiteSettings } from '../components/SeoPanel';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Input, NativeSelect, Textarea } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { href, navigate } from '../lib/router';
import { cn, formatDate } from '../lib/utils';
import { sameText, useTask } from '../useTask';

type NewsItem = { id: number; slug?: string; title: Localized; date: string; summary: Localized; content: Localized; image: string | null; status: NewsStatus; deleted_at: number | null };
const TRASH_DAYS = 30;
const empty = (): NewsItem => ({ id: 0, title: { es: '' }, date: new Date().toISOString().slice(0, 10), summary: { es: '' }, content: { es: '' }, image: '', status: 'draft', deleted_at: null });
const asLocalized = (value: unknown): Localized => typeof value === 'string' ? { es: value } : (value && typeof value === 'object' ? value as Localized : { es: '' });
const titleOf = (item: NewsItem) => item.title.es || item.title.eu || item.title.en || 'Sin título';
// Como la web (web/src/lib/alternates.ts): un idioma cuenta si tiene título y texto.
const hasLang = (item: NewsItem, lang: Lang) => Boolean(item.title[lang]?.trim() && item.content[lang]?.replace(/<[^>]*>/g, '').trim());
const strip = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const purgeDate = (deletedAt: number) => formatDate(deletedAt + TRASH_DAYS * 86400000);

function slugFor(title: Localized) {
  const source = Object.values(title).find(value => typeof value === 'string' && value.trim()) || 'noticia';
  const base = source.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'noticia';
  return `${base}-${crypto.randomUUID()}`;
}

export function StatusBadge({ item }: { item: Pick<NewsItem, 'status' | 'deleted_at'> }) {
  if (item.deleted_at) return <Badge variant="muted"><Trash2Icon />En la papelera</Badge>;
  return item.status === 'draft' ? <Badge variant="warning"><FileClockIcon />Borrador</Badge> : <Badge variant="success"><GlobeIcon />Publicada</Badge>;
}

export function News({ param }: { param: string }) {
  const task = useTask();
  const [news, setNews] = useState<NewsItem[]>();
  const [version, setVersion] = useState(0); // remonta el editor tras restaurar una revisión
  const load = () => task.run(async () => {
    const rows = await api.list<NewsItem>('news', 'order=date.desc');
    setNews(rows.map(row => ({ ...row, title: asLocalized(row.title), summary: asLocalized(row.summary), content: asLocalized(row.content) })));
  });
  useEffect(() => { void load(); }, []);

  const trash = async (row: NewsItem) => {
    if (!await task.run(() => api.trash(row.id))) return;
    toast.success('Noticia movida a la papelera', { description: `Se borrará del todo el ${purgeDate(Date.now())}.`, action: { label: 'Deshacer', onClick: () => void api.untrash(row.id).then(load) } });
    await load();
  };

  if (param && !Object.hasOwn(LIST_VIEWS, param)) {
    if (!news) return <><ErrorNotice onRetry={load}>{task.error}</ErrorNotice>{!task.error && <p className="text-sm text-muted-foreground">Cargando…</p>}</>;
    const item = param === 'nueva' ? empty() : news.find(row => String(row.id) === param);
    if (!item) return <EmptyState icon={NewspaperIcon} title="Esta noticia no existe" action={<Button asChild variant="outline"><a href={href('noticias')}>Volver a Noticias</a></Button>}>Puede que se haya borrado de la papelera.</EmptyState>;
    return <NewsEditor key={`${param}:${version}`} initial={item} onSaved={load} onRestored={async () => { await load(); setVersion(v => v + 1); }} onTrash={async () => { await trash(item); navigate('noticias'); }} />;
  }
  return <NewsList initialView={Object.hasOwn(LIST_VIEWS, param) ? LIST_VIEWS[param] : 'all'} news={news} error={task.error} busy={task.busy} reload={load} trash={trash}
    restore={async row => { if (await task.run(() => api.untrash(row.id))) { toast.success('Noticia restaurada', { description: row.status === 'published' ? 'Volverá a la web cuando pulses Publicar.' : 'Sigue como borrador.' }); await load(); } }}
    emptyTrash={async count => {
      if (!await confirmAction({ title: '¿Vaciar la papelera?', description: `Se borrarán para siempre ${count === 1 ? 'la noticia' : `las ${count} noticias`} de la papelera, con su historial y su SEO. No se puede deshacer.`, action: 'Vaciar la papelera', destructive: true })) return;
      if (await task.run(() => api.emptyTrash())) { toast.success('Papelera vaciada'); await load(); }
    }} />;
}

type View = 'all' | 'published' | 'draft' | 'trash';
/** #/noticias/borradores, /publicadas o /papelera: el listado con ese filtro (p. ej. desde el Escritorio). */
const LIST_VIEWS: Record<string, View> = { publicadas: 'published', borradores: 'draft', papelera: 'trash' };
const VIEWS: { value: View; label: string }[] = [{ value: 'all', label: 'Todas' }, { value: 'published', label: 'Publicadas' }, { value: 'draft', label: 'Borradores' }, { value: 'trash', label: 'Papelera' }];

function NewsList({ initialView, news, error, busy, reload, trash, restore, emptyTrash }: { initialView: View; news?: NewsItem[]; error: string; busy: boolean; reload: () => void; trash: (row: NewsItem) => void; restore: (row: NewsItem) => void; emptyTrash: (count: number) => void }) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>(initialView);
  const [lang, setLang] = useState<'all' | Lang | 'missing'>('all');
  const [asc, setAsc] = useState(false);
  const counts = useMemo(() => {
    const live = (news ?? []).filter(row => !row.deleted_at);
    return { all: live.length, published: live.filter(row => row.status === 'published').length, draft: live.filter(row => row.status === 'draft').length, trash: (news ?? []).length - live.length };
  }, [news]);
  const rows = useMemo(() => (news ?? [])
    .filter(row => view === 'trash' ? Boolean(row.deleted_at) : !row.deleted_at && (view === 'all' || row.status === view))
    .filter(row => !query || fold(Object.values(row.title).join(' ')).includes(fold(query)))
    .filter(row => lang === 'all' || (lang === 'missing' ? LANGS.some(l => !hasLang(row, l)) : hasLang(row, lang)))
    .sort((a, b) => (asc ? 1 : -1) * (a.date.localeCompare(b.date) || a.id - b.id)), [news, view, query, lang, asc]);
  const inTrash = view === 'trash';

  return (
    <>
      <PageHeader title="Noticias" description="Las noticias del club en español, euskera e inglés. Solo las publicadas salen en la web."
        actions={<Button asChild><a href={href('noticias', 'nueva')}><PlusIcon />Añadir noticia</a></Button>} />
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      <div className="mb-3 flex flex-wrap items-center gap-1" role="tablist" aria-label="Estado">
        {VIEWS.map(item => (
          <button key={item.value} type="button" role="tab" aria-selected={view === item.value} onClick={() => setView(item.value)}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', view === item.value && 'bg-card text-foreground shadow-sm ring-1 ring-border')}>
            {item.value === 'trash' && <Trash2Icon className="size-3.5" />}{item.label}<span className="text-xs tabular-nums text-muted-foreground">{news ? counts[item.value] : ''}</span>
          </button>
        ))}
      </div>
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <SearchBox value={query} onChange={setQuery} label="Buscar por título" />
          <NativeSelect className="sm:w-auto sm:shrink-0" aria-label="Filtrar por idioma" value={lang} onChange={event => setLang(event.target.value as typeof lang)}>
            <option value="all">Todos los idiomas</option>
            {LANGS.map(l => <option key={l} value={l}>Con {LANG_LABELS[l].toLowerCase()}</option>)}
            <option value="missing">Falta alguna traducción</option>
          </NativeSelect>
          <span className="text-sm whitespace-nowrap text-muted-foreground sm:ml-auto" aria-live="polite">{news ? `${rows.length} de ${counts[view]}` : ''}</span>
          {inTrash && counts.trash > 0 && <Button variant="outline" size="sm" className="text-red-700 hover:text-red-700 dark:text-red-400" disabled={busy} onClick={() => emptyTrash(counts.trash)}><Trash2Icon />Vaciar papelera</Button>}
        </div>
        {inTrash && <p className="border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">Las noticias de la papelera no salen en la web y se borran solas a los {TRASH_DAYS} días.</p>}
        {news && !counts.all && !inTrash && <div className="p-4"><EmptyState icon={NewspaperIcon} title="Aún no hay noticias" action={<Button asChild><a href={href('noticias', 'nueva')}><PlusIcon />Crear la primera</a></Button>} /></div>}
        {news && inTrash && !counts.trash && <div className="p-4"><EmptyState icon={Trash2Icon} title="La papelera está vacía">Las noticias que muevas a la papelera aparecerán aquí durante {TRASH_DAYS} días.</EmptyState></div>}
        {news && counts[view] > 0 && !rows.length && <p className="p-6 text-center text-sm text-muted-foreground">Ninguna noticia coincide con la búsqueda.</p>}
        {news && !inTrash && counts.all > 0 && !counts[view] && <p className="p-6 text-center text-sm text-muted-foreground">{view === 'draft' ? 'No hay borradores.' : 'No hay noticias publicadas.'}</p>}
        {!news && !error && <p className="p-6 text-center text-sm text-muted-foreground">Cargando…</p>}
        {rows.length > 0 && (
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="w-20"><span className="sr-only">Imagen</span></TableHead>
              <TableHead>Título</TableHead>
              <TableHead className="hidden lg:table-cell">Estado</TableHead>
              <TableHead className="hidden md:table-cell">Idiomas</TableHead>
              <TableHead className="hidden sm:table-cell" aria-sort={asc ? 'ascending' : 'descending'}>
                <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setAsc(!asc)}>Fecha {asc ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />}<span className="sr-only">(cambiar orden)</span></button>
              </TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.id} className={cn(row.deleted_at && 'opacity-80')}>
                  <TableCell>{row.image ? <img src={row.image} alt="" loading="lazy" className="h-10 w-14 max-w-none rounded object-cover" /> : <span className="block h-10 w-14 rounded bg-muted" />}</TableCell>
                  <TableCell className="max-w-0 w-full">
                    <a href={href('noticias', row.id)} className="line-clamp-2 font-medium hover:underline">{titleOf(row)}</a>
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                      <span className="lg:hidden"><StatusBadge item={row} /></span>
                      <span className="sm:hidden">{formatDate(row.date)} ·</span>
                      {row.deleted_at ? <span>Se borrará el {purgeDate(row.deleted_at)}</span> : <span>/noticias/{row.id}</span>}
                    </span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell"><StatusBadge item={row} /></TableCell>
                  <TableCell className="hidden md:table-cell"><div className="flex gap-1">{LANGS.map(l => <Badge key={l} variant={hasLang(row, l) ? 'brand' : 'muted'} title={`${LANG_LABELS[l]}: ${hasLang(row, l) ? 'con texto' : 'sin traducir'}`} className={hasLang(row, l) ? '' : 'line-through opacity-70'}>{l.toUpperCase()}</Badge>)}</div></TableCell>
                  <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDate(row.date)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {row.deleted_at
                      ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => restore(row)} aria-label={`Restaurar noticia ${row.id}`}><RotateCcwIcon />Restaurar</Button>
                      : <>
                        <Button variant="ghost" size="icon" asChild><a href={href('noticias', row.id)} aria-label={`Editar noticia ${row.id}`}><PencilIcon /></a></Button>
                        <Button variant="ghost" size="icon" className="text-red-700 hover:text-red-700 dark:text-red-400" disabled={busy} aria-label={`Mover a la papelera la noticia ${row.id}`} title="Mover a la papelera" onClick={() => trash(row)}><Trash2Icon /></Button>
                      </>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}

function NewsEditor({ initial, onSaved, onRestored, onTrash }: { initial: NewsItem; onSaved: () => Promise<unknown>; onRestored: () => void; onTrash: () => Promise<void> }) {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [item, setItem] = useState<NewsItem>({ ...initial, image: initial.image ?? '' });
  const [lang, setLang] = useState<Lang>(initial.id ? (LANGS.find(l => hasLang(initial, l)) ?? 'es') : 'es');
  const [seo, setSeo] = useState<SeoByLang>({});
  const [savedSeo, setSavedSeo] = useState<SeoByLang>({});
  const [seoError, setSeoError] = useState('');
  const settings = useSiteSettings();
  const isNew = item.id === 0;
  const trashed = Boolean(item.deleted_at);
  useEffect(() => {
    if (isNew) return;
    api.seo('news', item.id).then(data => { setSeo(data); setSavedSeo(data); }).catch(err => setSeoError(err instanceof Error ? err.message : 'Error'));
  }, []);
  const change = (next: Partial<NewsItem>) => { setItem(previous => ({ ...previous, ...next })); setDirty(true); };
  // El editor puede emitir el mismo HTML al montarse: solo cuenta como cambio si el texto es distinto.
  const setText = (field: 'title' | 'summary' | 'content', value: string) => { if (sameText(value, item[field][lang] ?? '')) return; setItem(previous => ({ ...previous, [field]: { ...previous[field], [lang]: value } })); setDirty(true); };
  const filled = Object.fromEntries(LANGS.map(l => [l, hasLang(item, l)])) as Record<Lang, boolean>;
  const seoChanged = LANGS.some(l => !sameSeo(seo[l], savedSeo[l]));

  const save = async (status: NewsStatus) => {
    if (busy) return;
    if (!LANGS.some(language => item.title[language]?.trim()) || !item.date) { setError('La noticia necesita un título en al menos un idioma y una fecha.'); return; }
    const image = (item.image ?? '').trim();
    if (image && !safeWebUrl(image)) { setError('La imagen debe usar una URL HTTPS o una ruta local que comience por /.'); return; }
    const payload = { title: item.title, date: item.date, summary: item.summary, content: item.content, image: image || null, status };
    let created: NewsItem | undefined;
    const ok = await run(async () => {
      if (isNew) [created] = await api.insert<NewsItem>('news', { ...payload, slug: slugFor(item.title) }); else await api.update('news', 'id', item.id, payload);
      const id = created?.id ?? item.id;
      if (seoChanged) { const stored = await api.saveSeo('news', id, Object.fromEntries(LANGS.map(l => [l, seo[l] ?? emptySeo()]))); setSeo(stored); setSavedSeo(stored); }
    });
    if (!ok) return;
    setItem(previous => ({ ...previous, status }));
    setDirty(false);
    const publishedNow = status === 'published' && (isNew || item.status === 'draft');
    toast.success(publishedNow ? 'Noticia lista para la web' : status === 'draft' ? 'Borrador guardado' : 'Cambios guardados',
      { description: status === 'draft' ? 'Los borradores no salen en la web.' : 'Se verá en la web cuando pulses Publicar.' });
    await onSaved();
    if (created) navigate('noticias', created.id);
  };
  const submit = (event: React.FormEvent) => { event.preventDefault(); void save(isNew ? 'draft' : item.status); };
  const trash = async () => {
    if (!await confirmAction({ title: '¿Mover a la papelera?', description: `Dejará de salir en la web al publicar. Podrás restaurarla durante ${TRASH_DAYS} días.`, action: 'Mover a la papelera', destructive: true })) return;
    setDirty(false); await onTrash();
  };
  const restoreFromTrash = async () => { if (await run(() => api.untrash(item.id))) { toast.success('Noticia restaurada'); await onSaved(); setItem(previous => ({ ...previous, deleted_at: null })); } };

  // SEO: lo que saldría en la web sin datos SEO (como web/src/lib/meta.ts).
  const headline = (lang === 'es' ? localizedText(item.title, 'es') : item.title[lang] ?? '').trim();
  const summary = strip(lang === 'es' ? localizedText(item.summary, 'es') : item.summary[lang]);
  const defaults = { ...newsDefaultMetadata(headline, summary, lang, lang === 'es' ? settings.site_title_default : ''), image: image(item) };
  const html = item.content[lang] ?? '';

  return (
    <form onSubmit={submit}>
      <PageHeader
        back={<a href={href('noticias')} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-4" />Noticias</a>}
        title={isNew ? 'Nueva noticia' : 'Editar noticia'}
        description={isNew ? 'Escribe la noticia en uno o varios idiomas.' : <>Dirección en la web: <code className="text-xs">/noticias/{item.id}</code></>}
        actions={<>{!isNew && <StatusBadge item={item} />}{(dirty || seoChanged) && <Badge variant="warning" role="status">Cambios sin guardar</Badge>}</>}
      />
      <ErrorNotice>{error}</ErrorNotice>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="self-start">
          <CardContent className="grid gap-4 p-5">
            <LanguageTabs value={lang} onChange={setLang} filled={filled} />
            <Field label={`Título (${LANG_LABELS[lang]})`}><Input value={item.title[lang] ?? ''} onChange={e => setText('title', e.target.value)} /></Field>
            <Field label={`Resumen (${LANG_LABELS[lang]})`} hint="Aparece en el listado de noticias y, si no escribes una metadescripción, en Google."><Textarea rows={2} value={item.summary[lang] ?? ''} onChange={e => setText('summary', e.target.value)} /></Field>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Texto de la noticia ({LANG_LABELS[lang]})</span>
              <div className="overflow-hidden rounded-md border border-input bg-card">
                <RichTextEditor key={item.id + ':' + lang} label="Texto de la noticia" value={item.content[lang] ?? ''} disabled={busy} uploadImage={uploadNewsImage} onUploadStateChange={setBusy} onChange={value => setText('content', value)} />
              </div>
            </div>
          </CardContent>
        </Card>
        <div className="grid min-w-0 content-start gap-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between"><CardTitle>Estado</CardTitle>{isNew ? <Badge variant="muted">Sin guardar</Badge> : <StatusBadge item={item} />}</CardHeader>
            <CardContent className="grid gap-3">
              <Field label="Fecha de la noticia"><Input type="date" value={item.date} onChange={e => change({ date: e.target.value })} required /></Field>
              {trashed ? <>
                <p className="text-xs text-muted-foreground">Está en la papelera: no sale en la web y se borrará del todo el {purgeDate(item.deleted_at!)}.</p>
                <Button type="button" className="w-full" onClick={restoreFromTrash}><RotateCcwIcon />Restaurar de la papelera</Button>
              </> : item.status === 'published' && !isNew ? <>
                <Button type="submit" className="w-full">{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}Guardar cambios</Button>
                <Button type="button" variant="outline" className="w-full" onClick={() => void save('draft')}><FileClockIcon />Pasar a borrador</Button>
                <p className="text-xs text-muted-foreground">Está publicada: los cambios se verán en la web cuando pulses <strong>Publicar</strong>.</p>
              </> : <>
                <Button type="button" className="w-full" onClick={() => void save('published')}><GlobeIcon />Publicar en la web</Button>
                <Button type="submit" variant="outline" className="w-full">{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}Guardar borrador</Button>
                <p className="text-xs text-muted-foreground">Los borradores nunca salen en la web. «Publicar en la web» la deja lista y aparecerá cuando pulses <strong>Publicar</strong>.</p>
              </>}
              {!isNew && <Revisions type="news" id={item.id} dirty={dirty || seoChanged} onRestored={onRestored} initialLang={lang} />}
              {!isNew && !trashed && <Button type="button" variant="ghost" className="w-full text-red-700 hover:text-red-700 dark:text-red-400" onClick={trash}><Trash2Icon />Mover a la papelera</Button>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Imagen destacada</CardTitle></CardHeader>
            <CardContent>
              <ImageUpload label="Imagen de la noticia" bucket="news-images" value={item.image ?? ''} onChange={url => change({ image: url })} onBusy={setBusy} showUrl
                hint="El texto alternativo de la imagen se edita en la Biblioteca." />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Idiomas</CardTitle></CardHeader>
            <CardContent>
              <ul className="grid gap-1.5 text-sm">
                {LANGS.map(l => <li key={l} className="flex items-center justify-between">
                  <button type="button" className="hover:underline" onClick={() => setLang(l)}>{LANG_LABELS[l]}</button>
                  {filled[l] ? <Badge variant="success">Con texto</Badge> : <Badge variant="muted">Sin traducir</Badge>}
                </li>)}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">La versión en euskera o inglés solo aparece en la web si tiene título y texto.</p>
            </CardContent>
          </Card>
          {seoError && <ErrorNotice>{seoError}</ErrorNotice>}
          <SeoPanel lang={lang} value={seo[lang]} onChange={next => { setSeo(previous => ({ ...previous, [lang]: next })); setDirty(true); }} defaults={defaults} descriptionMissing={!summary}
            html={html} path={isNew ? '/noticias/…' : `/noticias/${item.id}`} available={filled[lang]} onBusy={setBusy} />
        </div>
      </fieldset>
    </form>
  );
}

const image = (item: NewsItem) => (item.image ?? '').trim() || null;
