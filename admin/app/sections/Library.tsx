// Biblioteca de medios (plan §5.1, L8): cuadrícula con búsqueda y filtros, subida múltiple (también arrastrando)
// y ficha con texto alternativo ES/EU/EN, copiar URL, «Usado en» y borrado (bloqueado si el archivo se usa).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CopyIcon, FilmIcon, ImagesIcon, Loader2Icon, SaveIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { api, bucketFor, errorText, type Lang, type MediaItem, type Usage } from '../adminApi';
import { LANG_LABELS, LANGS } from '../LanguageTabs';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Field, Input, NativeSelect } from '../components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../components/ui/sheet';
import { href, navigate } from '../lib/router';
import { cn, formatBytes, formatDateTime } from '../lib/utils';
import { useTask } from '../useTask';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm';
const FOLDERS: Record<string, string> = { 'news-images': 'Noticias y páginas', logos: 'Logos', gallery: 'Galería', videos: 'Vídeos' };
const USAGE_LINK: Record<Usage['type'], (id: string) => string> = {
  news: id => href('noticias', id), page: id => href('paginas', id), sponsor: () => href('patrocinadores'),
  category: () => href('galeria'), photo: () => href('galeria'), setting: () => href('ajustes'),
};
const USAGE_TYPE: Record<Usage['type'], string> = { news: 'Noticia', page: 'Página', sponsor: 'Patrocinador', category: 'Galería (categoría)', photo: 'Galería (foto)', setting: 'Ajustes' };

export function Library({ param }: { param: string }) {
  const { busy, error, run } = useTask();
  const [items, setItems] = useState<MediaItem[]>();
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [usage, setUsage] = useState<'all' | 'used' | 'unused'>('all');
  const [uploading, setUploading] = useState<{ done: number; total: number }>();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const load = () => run(async () => setItems(await api.media()));
  useEffect(() => { void load(); }, []);
  // Atajo «Subir imágenes» del Escritorio (#/biblioteca/subir).
  useEffect(() => { if (param === 'subir') { navigate('biblioteca'); fileInput.current?.click(); } }, [param]);

  const visible = useMemo(() => (items ?? []).filter(item =>
    (folder === 'all' || item.key.startsWith(`${folder}/`)) &&
    (usage === 'all' || (usage === 'used') === item.usedIn.length > 0) &&
    (!query || fold(`${item.name} ${Object.values(item.alt).join(' ')}`).includes(fold(query)))), [items, query, folder, usage]);
  const selected = param && param !== 'subir' ? items?.find(item => item.key === param) : undefined;

  const upload = async (files: File[]) => {
    const valid = files.filter(file => ACCEPT.split(',').includes(file.type));
    if (valid.length < files.length) toast.error(`${files.length - valid.length} archivo(s) no admitidos`, { description: 'Usa JPG, PNG, WebP, GIF, AVIF, MP4 o WebM.' });
    if (!valid.length) return;
    setUploading({ done: 0, total: valid.length });
    let ok = 0;
    for (const file of valid) {
      try { await api.upload(bucketFor(file), file); ok++; }
      catch (err) { toast.error(`${file.name}: ${errorText(err)}`); }
      setUploading(previous => previous && { ...previous, done: previous.done + 1 });
    }
    setUploading(undefined);
    if (ok) toast.success(ok === 1 ? 'Archivo subido' : `${ok} archivos subidos`);
    await load();
  };
  const onDrop = (event: React.DragEvent) => { event.preventDefault(); setDragging(false); void upload([...event.dataTransfer.files]); };

  return (
    <div onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }} onDrop={onDrop} className="relative">
      <PageHeader title="Biblioteca" description="Todas las imágenes y vídeos de la web. Arrastra archivos aquí para subirlos."
        actions={<Button disabled={Boolean(uploading)} onClick={() => fileInput.current?.click()}>
          {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}{uploading ? `Subiendo ${uploading.done + 1} de ${uploading.total}…` : 'Subir archivos'}
        </Button>} />
      <input ref={fileInput} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={event => { const files = [...(event.target.files ?? [])]; event.target.value = ''; void upload(files); }} />
      <ErrorNotice onRetry={load}>{error}</ErrorNotice>
      <Card className="mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <SearchBox value={query} onChange={setQuery} label="Buscar por nombre o texto alternativo" />
        <NativeSelect className="sm:w-auto sm:shrink-0" aria-label="Carpeta" value={folder} onChange={e => setFolder(e.target.value)}>
          <option value="all">Todas las carpetas</option>{Object.entries(FOLDERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </NativeSelect>
        <NativeSelect className="sm:w-auto sm:shrink-0" aria-label="Uso" value={usage} onChange={e => setUsage(e.target.value as typeof usage)}>
          <option value="all">En uso o no</option><option value="used">En uso</option><option value="unused">Sin usar</option>
        </NativeSelect>
        <span className="text-sm whitespace-nowrap text-muted-foreground sm:ml-auto" aria-live="polite" data-testid="media-count">{items ? `${visible.length} de ${items.length} archivos` : ''}</span>
      </Card>
      {!items && !error && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {items && !items.length && <EmptyState icon={ImagesIcon} title="La biblioteca está vacía" action={<Button onClick={() => fileInput.current?.click()}><UploadIcon />Subir el primer archivo</Button>} />}
      {items && items.length > 0 && !visible.length && <p className="py-10 text-center text-sm text-muted-foreground">Ningún archivo coincide con la búsqueda.</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {visible.map(item => (
          <li key={item.key}>
            <a href={href('biblioteca', item.key)} className="group block overflow-hidden rounded-lg border bg-card shadow-xs transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-ring">
              <span className="relative flex aspect-square items-center justify-center bg-muted">
                {item.type.startsWith('video/') ? <FilmIcon className="size-10 text-muted-foreground" /> : <img src={item.url} alt={item.alt.es ?? ''} loading="lazy" className="h-full w-full object-cover" />}
                {item.usedIn.length > 0 && <Badge variant="secondary" className="absolute top-1.5 left-1.5 shadow-sm">En uso</Badge>}
              </span>
              <span className="block truncate px-2 pt-1.5 text-xs font-medium" title={item.name}>{item.name}</span>
              <span className="block px-2 pb-1.5 text-[11px] text-muted-foreground">{formatBytes(item.size)}{item.width ? ` · ${item.width}×${item.height}` : ''}</span>
            </a>
          </li>
        ))}
      </ul>
      {dragging && <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-brand/10 backdrop-blur-[1px]"><div className="rounded-xl border-2 border-dashed border-brand bg-card px-8 py-6 text-center font-medium shadow-lg"><UploadIcon className="mx-auto mb-2 size-8 text-brand" />Suelta los archivos para subirlos</div></div>}
      <Sheet open={Boolean(selected)} onOpenChange={open => { if (!open) navigate('biblioteca'); }}>
        {selected && <MediaDetail key={selected.key} item={selected} busy={busy} onChanged={next => setItems(list => list?.map(row => row.key === next.key ? next : row))} onDeleted={async () => { navigate('biblioteca'); await load(); }} />}
      </Sheet>
      {param && param !== 'subir' && items && !selected && <ErrorNotice>No se encuentra el archivo «{param}». <a className="underline" href={href('biblioteca')}>Ver todos</a></ErrorNotice>}
    </div>
  );
}

function MediaDetail({ item, onChanged, onDeleted }: { item: MediaItem; busy: boolean; onChanged: (item: MediaItem) => void; onDeleted: () => Promise<void> }) {
  const { busy, error, dirty, setDirty, run } = useTask();
  const [alt, setAlt] = useState(item.alt);
  const isVideo = item.type.startsWith('video/');
  const absolute = `${location.origin}${item.url}`;
  const saveAlt = async (event: React.FormEvent) => {
    event.preventDefault();
    let saved: MediaItem | undefined;
    if (await run(async () => { saved = await api.saveAlt(item.key, alt); })) { setDirty(false); onChanged(saved!); setAlt(saved!.alt); toast.success('Texto alternativo guardado'); }
  };
  const remove = async () => {
    if (!await confirmAction({ title: '¿Borrar este archivo?', description: `«${item.name}» se borrará de la biblioteca. No se puede deshacer.`, action: 'Borrar archivo', destructive: true })) return;
    if (await run(() => api.deleteMedia(item.key))) { toast.success('Archivo borrado'); await onDeleted(); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(item.url); toast.success('URL copiada', { description: item.url }); }
    catch { toast.error('No se ha podido copiar. Selecciona la URL y cópiala a mano.'); }
  };
  return (
    <SheetContent className="sm:max-w-lg" onInteractOutside={event => { if (dirty && !confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?')) event.preventDefault(); }}
      onEscapeKeyDown={event => { if (dirty && !confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?')) event.preventDefault(); }}>
      <SheetHeader>
        <SheetTitle>{item.name}</SheetTitle>
        <SheetDescription>{item.type} · {formatBytes(item.size)}{item.width ? ` · ${item.width}×${item.height} px` : ''}</SheetDescription>
      </SheetHeader>
      <div className="grid flex-1 auto-rows-max grid-cols-[minmax(0,1fr)] content-start gap-5 overflow-y-auto p-5">
        <div className="flex max-h-64 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {isVideo ? <video src={item.url} controls preload="metadata" className="max-h-64 w-full" aria-label={`Vídeo ${item.name}`} /> : <img src={item.url} alt={alt.es ?? ''} className="max-h-64 object-contain" />}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Subido</dt><dd>{formatDateTime(item.created_at)}{item.created_by ? ` · ${item.created_by}` : ''}</dd>
          <dt className="text-muted-foreground">Carpeta</dt><dd>{FOLDERS[item.key.split('/')[0]] ?? item.key.split('/')[0]}</dd>
        </dl>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium" id="media-url">Dirección (URL)</span>
          <div className="flex gap-2">
            <Input readOnly value={item.url} aria-labelledby="media-url" onFocus={event => event.target.select()} />
            <Button variant="outline" onClick={copy} title={absolute}><CopyIcon />Copiar</Button>
          </div>
        </div>
        {!isVideo && (
          <form onSubmit={saveAlt} className="grid gap-3 rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Texto alternativo</p>
              <p className="text-xs text-muted-foreground">Describe la imagen para quien no puede verla. Se usa en la imagen destacada de las noticias; si falta, se usa el título.</p>
            </div>
            {LANGS.map((lang: Lang) => (
              <Field key={lang} label={LANG_LABELS[lang]}>
                <Input value={alt[lang] ?? ''} maxLength={300} disabled={busy} onChange={event => { setAlt(previous => ({ ...previous, [lang]: event.target.value })); setDirty(true); }} />
              </Field>
            ))}
            <div className="flex items-center gap-2">
              <Button type="submit" disabled={busy || !dirty}>{busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}Guardar texto alternativo</Button>
              {dirty && <Badge variant="warning">Sin guardar</Badge>}
            </div>
          </form>
        )}
        <div className="grid gap-2">
          <p className="text-sm font-medium">Usado en</p>
          {item.usedIn.length
            ? <ul className="grid gap-1" data-testid="used-in">{item.usedIn.map(use => (
                <li key={`${use.type}:${use.id}`}><a href={USAGE_LINK[use.type](use.id)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <Badge variant="muted">{USAGE_TYPE[use.type]}</Badge><span className="truncate">{use.label}</span>
                </a></li>))}</ul>
            : <p className="text-sm text-muted-foreground" data-testid="used-in">No se usa en ningún sitio de la web.</p>}
        </div>
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      </div>
      <div className="border-t p-4">
        <Button variant="outline" className={cn('w-full', item.usedIn.length === 0 && 'border-red-300 text-red-700 hover:bg-red-50 hover:text-red-700 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10')}
          disabled={busy || item.usedIn.length > 0} onClick={remove}><Trash2Icon />Borrar archivo</Button>
        {item.usedIn.length > 0 && <p className="mt-2 text-center text-xs text-muted-foreground">No se puede borrar: se usa en {item.usedIn.length === 1 ? '1 sitio' : `${item.usedIn.length} sitios`}. Quítalo de allí primero.</p>}
      </div>
    </SheetContent>
  );
}

