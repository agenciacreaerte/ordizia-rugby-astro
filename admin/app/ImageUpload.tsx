// «Elegir de la biblioteca o subir» (L8). Sustituye a las 6 subidas duplicadas de AdminPanel.tsx.
// Límites en el Worker: 10 MB imágenes, 50 MB vídeo. Lo que se sube queda también en la biblioteca.
import { useEffect, useMemo, useState } from 'react';
import { FilmIcon, ImageIcon, ImagesIcon, Loader2Icon, UploadIcon, XIcon } from 'lucide-react';
import { api, errorText, type Bucket, type MediaItem } from './adminApi';
import { fold, SearchBox } from './components/common';
import { Button } from './components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './components/ui/dialog';
import { Input } from './components/ui/input';
import { href } from './lib/router';
import { cn, formatBytes } from './lib/utils';

const IMAGES = 'image/jpeg,image/png,image/webp,image/gif,image/avif';
export const isVideo = (url: string) => /\.(mp4|webm)$/i.test(url);

type Props = {
  label: string;
  value: string;
  onChange: (url: string) => void;
  bucket: Bucket | ((file: File) => Bucket);
  accept?: string;
  onBusy?: (busy: boolean) => void;
  showUrl?: boolean; // campo de texto para pegar una URL a mano
  hint?: React.ReactNode;
};

export function ImageUpload({ label, value, onChange, bucket, accept = IMAGES, onBusy, showUrl, hint }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); onBusy?.(true); setError('');
    try { onChange(await api.upload(typeof bucket === 'function' ? bucket(file) : bucket, file)); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); onBusy?.(false); }
  };
  const mediaKey = value.startsWith('/media/') ? value.slice('/media/'.length) : '';
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {!value && <span className="flex flex-col items-center gap-1 text-sm text-muted-foreground"><ImageIcon className="size-6" />Sin archivo</span>}
        {value && !isVideo(value) && <img className="h-full w-full object-contain" alt={`Vista previa: ${label}`} src={value} />}
        {value && isVideo(value) && <video className="h-full w-full object-contain" src={value} muted controls preload="metadata" aria-label={`Vista previa: ${label}`} />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setPicking(true)}><ImagesIcon />Elegir de la biblioteca</Button>
        <Button size="sm" variant="outline" disabled={busy} asChild>
          <label className={cn(busy && 'pointer-events-none opacity-50')}>
            {busy ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}{busy ? 'Subiendo…' : 'Subir archivo'}
            <input type="file" className="sr-only" accept={accept} disabled={busy} aria-label={`Subir archivo: ${label}`}
              onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file); }} />
          </label>
        </Button>
        {value && <Button size="sm" variant="ghost" disabled={busy} onClick={() => onChange('')}><XIcon />Quitar</Button>}
      </div>
      {showUrl && <Input type="text" inputMode="url" aria-label={`URL: ${label}`} placeholder="/media/... o https://..." value={value} onChange={event => onChange(event.target.value)} />}
      {mediaKey && <a className="text-xs text-brand underline-offset-4 hover:underline" href={href('biblioteca', mediaKey)}>Ver en la biblioteca (texto alternativo y uso)</a>}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <MediaPicker open={picking} onOpenChange={setPicking} accept={accept} onPick={url => { onChange(url); setPicking(false); }} />
    </div>
  );
}

/** Diálogo de la biblioteca para elegir un archivo ya subido (filtrado por los tipos admitidos). */
export function MediaPicker({ open, onOpenChange, accept, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; accept: string; onPick: (url: string) => void }) {
  const [items, setItems] = useState<MediaItem[]>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!open) return;
    setError('');
    api.media().then(setItems).catch(err => setError(errorText(err)));
  }, [open]);
  const types = accept.split(',');
  const visible = useMemo(() => (items ?? []).filter(item => types.includes(item.type) && (!query || fold(`${item.name} ${Object.values(item.alt).join(' ')}`).includes(fold(query)))), [items, query, accept]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Elegir de la biblioteca</DialogTitle>
          <DialogDescription>Pulsa un archivo para usarlo. Para subir uno nuevo, usa «Subir archivo».</DialogDescription>
        </DialogHeader>
        <SearchBox value={query} onChange={setQuery} label="Buscar por nombre o texto alternativo" className="sm:max-w-none" />
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        {!items && !error && <p className="py-8 text-center text-sm text-muted-foreground">Cargando archivos…</p>}
        {items && !visible.length && <p className="py-8 text-center text-sm text-muted-foreground">No hay archivos que coincidan.</p>}
        <div className="grid max-h-[55vh] auto-rows-max grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-5">
          {visible.map(item => (
            <button key={item.key} type="button" onClick={() => onPick(item.url)} title={item.name}
              className="group flex flex-col overflow-hidden rounded-lg border bg-card text-left hover:border-brand focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={`Usar ${item.name}`}>
              <span className="flex aspect-square items-center justify-center bg-muted">
                {item.type.startsWith('video/') ? <FilmIcon className="size-8 text-muted-foreground" /> : <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
              </span>
              <span className="truncate px-1.5 py-1 text-[11px] text-muted-foreground">{formatBytes(item.size)}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
