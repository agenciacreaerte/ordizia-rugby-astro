// Noticias (AdminPanel.tsx 392, 406, JSX 898–935), sin traducción automática.
// #/noticias: tabla con búsqueda, filtro de idioma y orden por fecha. #/noticias/<id> o /nueva: edición en dos columnas.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, Loader2Icon, NewspaperIcon, PencilIcon, PlusIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { api, uploadNewsImage, type Lang, type Localized } from '../adminApi';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { LANG_LABELS, LANGS, LanguageTabs } from '../LanguageTabs';
import { RichTextEditor } from '../RichTextEditor';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Input, NativeSelect, Textarea } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { href, navigate } from '../lib/router';
import { formatDate } from '../lib/utils';
import { sameText, useTask } from '../useTask';

type NewsItem = { id: number; slug?: string; title: Localized; date: string; summary: Localized; content: Localized; image: string | null };
const empty = (): NewsItem => ({ id: 0, title: { es: '' }, date: new Date().toISOString().slice(0, 10), summary: { es: '' }, content: { es: '' }, image: '' });
const asLocalized = (value: unknown): Localized => typeof value === 'string' ? { es: value } : (value && typeof value === 'object' ? value as Localized : { es: '' });
const titleOf = (item: NewsItem) => item.title.es || item.title.eu || item.title.en || 'Sin título';
// Como la web (web/src/lib/alternates.ts): un idioma cuenta si tiene título y texto.
const hasLang = (item: NewsItem, lang: Lang) => Boolean(item.title[lang]?.trim() && item.content[lang]?.replace(/<[^>]*>/g, '').trim());

function slugFor(title: Localized) {
  const source = Object.values(title).find(value => typeof value === 'string' && value.trim()) || 'noticia';
  const base = source.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'noticia';
  return `${base}-${crypto.randomUUID()}`;
}

export function News({ param }: { param: string }) {
  const task = useTask();
  const [news, setNews] = useState<NewsItem[]>();
  const load = () => task.run(async () => {
    const rows = await api.list<NewsItem>('news', 'order=date.desc');
    setNews(rows.map(row => ({ ...row, title: asLocalized(row.title), summary: asLocalized(row.summary), content: asLocalized(row.content) })));
  });
  useEffect(() => { void load(); }, []);

  if (param) {
    if (!news) return <><ErrorNotice onRetry={load}>{task.error}</ErrorNotice>{!task.error && <p className="text-sm text-muted-foreground">Cargando…</p>}</>;
    const item = param === 'nueva' ? empty() : news.find(row => String(row.id) === param);
    if (!item) return <EmptyState icon={NewspaperIcon} title="Esta noticia no existe" action={<Button asChild variant="outline"><a href={href('noticias')}>Volver a Noticias</a></Button>}>Puede que se haya eliminado.</EmptyState>;
    return <NewsEditor key={param} initial={item} onSaved={load} />;
  }
  return <NewsList news={news} error={task.error} busy={task.busy} reload={load} remove={async row => {
    if (!await confirmAction({ title: '¿Eliminar esta noticia?', description: `«${titleOf(row)}» desaparecerá de la web al publicar. No se puede deshacer.`, action: 'Eliminar', destructive: true })) return;
    if (await task.run(() => api.remove('news', 'id', row.id))) { toast.success('Noticia eliminada'); await load(); }
  }} />;
}

function NewsList({ news, error, busy, reload, remove }: { news?: NewsItem[]; error: string; busy: boolean; reload: () => void; remove: (row: NewsItem) => void }) {
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState<'all' | Lang | 'missing'>('all');
  const [asc, setAsc] = useState(false);
  const rows = useMemo(() => (news ?? [])
    .filter(row => !query || fold(Object.values(row.title).join(' ')).includes(fold(query)))
    .filter(row => lang === 'all' || (lang === 'missing' ? LANGS.some(l => !hasLang(row, l)) : hasLang(row, lang)))
    .sort((a, b) => (asc ? 1 : -1) * (a.date.localeCompare(b.date) || a.id - b.id)), [news, query, lang, asc]);

  return (
    <>
      <PageHeader title="Noticias" description="Las noticias del club en español, euskera e inglés." actions={<Button asChild><a href={href('noticias', 'nueva')}><PlusIcon />Añadir noticia</a></Button>} />
      <ErrorNotice onRetry={reload}>{error}</ErrorNotice>
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <SearchBox value={query} onChange={setQuery} label="Buscar por título" />
          <NativeSelect className="sm:w-56" aria-label="Filtrar por idioma" value={lang} onChange={event => setLang(event.target.value as typeof lang)}>
            <option value="all">Todos los idiomas</option>
            {LANGS.map(l => <option key={l} value={l}>Con {LANG_LABELS[l].toLowerCase()}</option>)}
            <option value="missing">Falta alguna traducción</option>
          </NativeSelect>
          <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">{news ? `${rows.length} de ${news.length}` : ''}</span>
        </div>
        {news && !news.length && <div className="p-4"><EmptyState icon={NewspaperIcon} title="Aún no hay noticias" action={<Button asChild><a href={href('noticias', 'nueva')}><PlusIcon />Crear la primera</a></Button>} /></div>}
        {news && news.length > 0 && !rows.length && <p className="p-6 text-center text-sm text-muted-foreground">Ninguna noticia coincide con la búsqueda.</p>}
        {!news && !error && <p className="p-6 text-center text-sm text-muted-foreground">Cargando…</p>}
        {rows.length > 0 && (
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="w-20"><span className="sr-only">Imagen</span></TableHead>
              <TableHead>Título</TableHead>
              <TableHead className="hidden md:table-cell">Idiomas</TableHead>
              <TableHead className="hidden sm:table-cell" aria-sort={asc ? 'ascending' : 'descending'}>
                <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setAsc(!asc)}>Fecha {asc ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />}<span className="sr-only">(cambiar orden)</span></button>
              </TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.id}>
                  <TableCell>{row.image ? <img src={row.image} alt="" loading="lazy" className="h-10 w-14 max-w-none rounded object-cover" /> : <span className="block h-10 w-14 rounded bg-muted" />}</TableCell>
                  <TableCell className="max-w-0 w-full">
                    <a href={href('noticias', row.id)} className="line-clamp-2 font-medium hover:underline">{titleOf(row)}</a>
                    <span className="text-xs text-muted-foreground sm:hidden">{formatDate(row.date)} · </span><span className="text-xs text-muted-foreground">/noticias/{row.id}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><div className="flex gap-1">{LANGS.map(l => <Badge key={l} variant={hasLang(row, l) ? 'brand' : 'muted'} title={`${LANG_LABELS[l]}: ${hasLang(row, l) ? 'con texto' : 'sin traducir'}`} className={hasLang(row, l) ? '' : 'line-through opacity-70'}>{l.toUpperCase()}</Badge>)}</div></TableCell>
                  <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDate(row.date)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="icon" asChild><a href={href('noticias', row.id)} aria-label={`Editar noticia ${row.id}`}><PencilIcon /></a></Button>
                    <Button variant="ghost" size="icon" className="text-red-700 hover:text-red-700 dark:text-red-400" disabled={busy} aria-label={`Eliminar noticia ${row.id}`} onClick={() => remove(row)}><Trash2Icon /></Button>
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

function NewsEditor({ initial, onSaved }: { initial: NewsItem; onSaved: () => Promise<unknown> }) {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [item, setItem] = useState<NewsItem>({ ...initial, image: initial.image ?? '' });
  const [lang, setLang] = useState<Lang>('eu');
  const isNew = item.id === 0;
  const change = (next: Partial<NewsItem>) => { setItem(previous => ({ ...previous, ...next })); setDirty(true); };
  // El editor puede emitir el mismo HTML al montarse: solo cuenta como cambio si el texto es distinto.
  const setText = (field: 'title' | 'summary' | 'content', value: string) => { if (sameText(value, item[field][lang] ?? '')) return; setItem(previous => ({ ...previous, [field]: { ...previous[field], [lang]: value } })); setDirty(true); };
  const filled = Object.fromEntries(LANGS.map(l => [l, hasLang(item, l)])) as Record<Lang, boolean>;

  const save = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    if (!LANGS.some(language => item.title[language]?.trim()) || !item.date) { setError('La noticia necesita un título en al menos un idioma y una fecha.'); return; }
    const image = (item.image ?? '').trim();
    if (image && !safeWebUrl(image)) { setError('La imagen debe usar una URL HTTPS o una ruta local que comience por /.'); return; }
    const payload = { title: item.title, date: item.date, summary: item.summary, content: item.content, image: image || null };
    let created: NewsItem | undefined;
    const ok = await run(async () => { if (isNew) [created] = await api.insert<NewsItem>('news', { ...payload, slug: slugFor(item.title) }); else await api.update('news', 'id', item.id, payload); });
    if (!ok) return;
    setDirty(false);
    toast.success(isNew ? 'Noticia creada' : 'Cambios guardados', { description: 'Se verán en la web cuando pulses Publicar.' });
    await onSaved();
    if (created) navigate('noticias', created.id);
  };
  const remove = async () => {
    if (!await confirmAction({ title: '¿Eliminar esta noticia?', description: 'Desaparecerá de la web al publicar. No se puede deshacer.', action: 'Eliminar', destructive: true })) return;
    if (await run(() => api.remove('news', 'id', item.id))) { setDirty(false); toast.success('Noticia eliminada'); await onSaved(); navigate('noticias'); }
  };

  return (
    <form onSubmit={save}>
      <PageHeader
        back={<a href={href('noticias')} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-4" />Noticias</a>}
        title={isNew ? 'Nueva noticia' : 'Editar noticia'}
        description={isNew ? 'Escribe la noticia en uno o varios idiomas.' : <>Dirección en la web: <code className="text-xs">/noticias/{item.id}</code></>}
        actions={<>{dirty && <Badge variant="warning" role="status">Cambios sin guardar</Badge>}</>}
      />
      <ErrorNotice>{error}</ErrorNotice>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardContent className="grid gap-4 p-5">
            <LanguageTabs value={lang} onChange={setLang} filled={filled} />
            <Field label={`Título (${LANG_LABELS[lang]})`}><Input value={item.title[lang] ?? ''} onChange={e => setText('title', e.target.value)} /></Field>
            <Field label={`Resumen (${LANG_LABELS[lang]})`} hint="Aparece en el listado de noticias."><Textarea rows={2} value={item.summary[lang] ?? ''} onChange={e => setText('summary', e.target.value)} /></Field>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Texto de la noticia ({LANG_LABELS[lang]})</span>
              <div className="overflow-hidden rounded-md border border-input bg-card">
                <RichTextEditor key={item.id + ':' + lang} label="Texto de la noticia" value={item.content[lang] ?? ''} disabled={busy} uploadImage={uploadNewsImage} onUploadStateChange={setBusy} onChange={value => setText('content', value)} />
              </div>
            </div>
          </CardContent>
        </Card>
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader><CardTitle>Publicación</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
              <Field label="Fecha de la noticia"><Input type="date" value={item.date} onChange={e => change({ date: e.target.value })} required /></Field>
              <p className="text-xs text-muted-foreground">Al guardar, la noticia queda lista. Se verá en la web cuando pulses <strong>Publicar</strong>.</p>
              <Button type="submit" className="w-full">{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}{isNew ? 'Crear noticia' : 'Guardar cambios'}</Button>
              {!isNew && <Button variant="ghost" className="w-full text-red-700 hover:text-red-700 dark:text-red-400" onClick={remove}><Trash2Icon />Eliminar noticia</Button>}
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
        </div>
      </fieldset>
    </form>
  );
}
