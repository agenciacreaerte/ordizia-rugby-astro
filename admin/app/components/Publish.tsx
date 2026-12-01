// Indicador «Cambios sin publicar» y botón Publicar (plan §5), siempre a la vista en la barra superior.
import { useState } from 'react';
import { toast } from 'sonner';
import { CircleCheckIcon, CircleDotIcon, Loader2Icon, RocketIcon } from 'lucide-react';
import { api, errorText } from '../adminApi';
import { useDashboard } from '../lib/store';
import { cn, formatDateTime } from '../lib/utils';
import { confirmAction } from './confirm';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose } from './ui/dialog';

export function PendingIndicator({ compact }: { compact?: boolean }) {
  const publication = useDashboard().dashboard?.publication;
  if (!publication) return null;
  return publication.pending
    ? <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-300" title="Hay cambios guardados que la web todavía no muestra">
        <CircleDotIcon className="size-3.5" /><span className={cn(compact && 'sr-only sm:not-sr-only')}>Cambios sin publicar</span>
      </span>
    : <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" title="La web muestra todo lo guardado">
        <CircleCheckIcon className="size-3.5" /><span className={cn(compact && 'sr-only sm:not-sr-only')}>Web al día</span>
      </span>;
}

export function PublishButton({ size = 'default', className }: { size?: 'default' | 'sm'; className?: string }) {
  const publication = useDashboard().dashboard?.publication;
  const [busy, setBusy] = useState(false);
  const [command, setCommand] = useState<{ command: string; revision: number }>();
  const disabled = !publication || publication.mode === 'disabled' || busy;
  const publish = async () => {
    const ok = await confirmAction({
      title: '¿Publicar los cambios en la web?',
      description: 'La web pública se actualizará con todo lo guardado en el panel. Tarda unos minutos.',
      action: 'Publicar en la web',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await api.publish();
      if (result.command) setCommand({ command: result.command, revision: result.revision });
      else toast.success('Publicación lanzada', { description: 'La web se actualizará en unos minutos.' });
    } catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Button size={size} className={className} variant={publication?.pending ? 'default' : 'outline'} disabled={disabled} onClick={publish}
        title={publication?.mode === 'disabled' ? 'La publicación no está activada en este entorno' : undefined}>
        {busy ? <Loader2Icon className="animate-spin" /> : <RocketIcon />}Publicar
      </Button>
      <Dialog open={Boolean(command)} onOpenChange={open => { if (!open) setCommand(undefined); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicación registrada</DialogTitle>
            <DialogDescription>Revisión {command?.revision}. En local, ejecuta en la raíz del proyecto (con <code>npm run dev:api</code> en marcha):</DialogDescription>
          </DialogHeader>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-sm text-slate-50"><code>{command?.command}</code></pre>
          <DialogFooter>
            <Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(command?.command ?? ''); toast.success('Comando copiado'); }}>Copiar comando</Button>
            <DialogClose asChild><Button>Entendido</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function LastPublication() {
  const publication = useDashboard().dashboard?.publication;
  if (!publication) return null;
  return <p className="text-sm text-muted-foreground">
    {publication.lastAt ? <>Última publicación: {formatDateTime(publication.lastAt)}{publication.lastBy ? ` · ${publication.lastBy}` : ''}.</> : 'Todavía no se ha publicado desde este panel.'}
  </p>;
}
