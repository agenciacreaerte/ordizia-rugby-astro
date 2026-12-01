// Patrocinadores (AdminPanel.tsx 488–512, JSX 1038–1075): tabla con búsqueda y filtro de nivel; alta y edición en un diálogo.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLinkIcon, HandshakeIcon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { api } from '../adminApi';
import { safeWebUrl } from '../../../shared/safeUrls';
import { ImageUpload } from '../ImageUpload';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Field, Input, NativeSelect } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { canReplace, useTask } from '../useTask';

type Sponsor = { id: number; name: string; logo: string; url: string | null; tier: 'main' | 'partner' };
const empty: Sponsor = { id: 0, name: '', logo: '', url: '', tier: 'partner' };
const TIER: Record<Sponsor['tier'], string> = { main: 'Principal', partner: 'Colaborador' };

export function Sponsors() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [sponsors, setSponsors] = useState<Sponsor[]>();
  const [item, setItem] = useState<Sponsor>();
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState('all');
  const load = () => run(async () => setSponsors(await api.list<Sponsor>('sponsors', 'order=id.asc')));
  useEffect(() => { void load(); }, []);
  const rows = useMemo(() => (sponsors ?? []).filter(row => (tier === 'all' || row.tier === tier) && (!query || fold(`${row.name} ${row.url ?? ''}`).includes(fold(query)))), [sponsors, query, tier]);

  const change = (next: Partial<Sponsor>) => { setItem(previous => previous && ({ ...previous, ...next })); setDirty(true); };
  const close = () => { setItem(undefined); setDirty(false); setError(''); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!item) return;
    if (!item.name.trim() || !item.logo) { setError('El patrocinador necesita un nombre y un logo.'); return; }
    const row = { name: item.name, logo: item.logo, url: item.url?.trim() || null, tier: item.tier };
    if (await run(() => item.id ? api.update('sponsors', 'id', item.id, row) : api.insert('sponsors', row))) { toast.success(item.id ? 'Patrocinador guardado' : 'Patrocinador añadido'); close(); await load(); }
  };
  const remove = async (row: Sponsor) => {
    if (busy || !await confirmAction({ title: '¿Eliminar este patrocinador?', description: `«${row.name}» desaparecerá de la web al publicar.`, action: 'Eliminar', destructive: true })) return;
    if (await run(() => api.remove('sponsors', 'id', row.id))) { toast.success('Patrocinador eliminado'); await load(); }
  };

  return (
    <>
      <PageHeader title="Patrocinadores" description="Logos que aparecen en la portada y en la página de patrocinadores." actions={<Button onClick={() => { setError(''); setItem({ ...empty }); }}><PlusIcon />Añadir patrocinador</Button>} />
      {!item && <ErrorNotice onRetry={load}>{error}</ErrorNotice>}
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <SearchBox value={query} onChange={setQuery} label="Buscar patrocinador" />
          <NativeSelect className="sm:w-44" aria-label="Filtrar por nivel" value={tier} onChange={e => setTier(e.target.value)}>
            <option value="all">Todos los niveles</option><option value="main">Principal</option><option value="partner">Colaborador</option>
          </NativeSelect>
          <span className="text-sm text-muted-foreground sm:ml-auto">{sponsors ? `${rows.length} de ${sponsors.length}` : ''}</span>
        </div>
        {sponsors && !sponsors.length && <div className="p-4"><EmptyState icon={HandshakeIcon} title="Aún no hay patrocinadores" action={<Button onClick={() => setItem({ ...empty })}><PlusIcon />Añadir el primero</Button>} /></div>}
        {sponsors && sponsors.length > 0 && !rows.length && <p className="p-6 text-center text-sm text-muted-foreground">Ningún patrocinador coincide.</p>}
        {!sponsors && !error && <p className="p-6 text-center text-sm text-muted-foreground">Cargando…</p>}
        {rows.length > 0 && <Table>
          <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="w-24">Logo</TableHead><TableHead>Nombre</TableHead><TableHead className="hidden sm:table-cell">Nivel</TableHead><TableHead className="hidden md:table-cell">Web</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map(row => (
            <TableRow key={row.id}>
              <TableCell><span className="flex h-10 w-20 items-center justify-center rounded bg-white p-1"><img alt={`Logo de ${row.name}`} src={row.logo} loading="lazy" className="max-h-full max-w-full object-contain" /></span></TableCell>
              <TableCell className="font-medium">{row.name}<span className="block sm:hidden"><Badge variant={row.tier === 'main' ? 'warning' : 'muted'}>{TIER[row.tier]}</Badge></span></TableCell>
              <TableCell className="hidden sm:table-cell"><Badge variant={row.tier === 'main' ? 'warning' : 'muted'}>{TIER[row.tier]}</Badge></TableCell>
              <TableCell className="hidden max-w-56 md:table-cell">{safeWebUrl(row.url) ? <a className="inline-flex max-w-full items-center gap-1 truncate text-brand hover:underline" href={safeWebUrl(row.url)} target="_blank" rel="noopener noreferrer"><span className="truncate">{row.url?.replace(/^https?:\/\//, '')}</span><ExternalLinkIcon className="size-3 shrink-0" /></a> : <span className="text-muted-foreground">–</span>}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Button variant="ghost" size="icon" aria-label={`Editar patrocinador ${row.name}`} onClick={() => { setError(''); setItem({ ...row, url: row.url ?? '' }); }}><PencilIcon /></Button>
                <Button variant="ghost" size="icon" className="text-red-700 hover:text-red-700 dark:text-red-400" aria-label={`Eliminar patrocinador ${row.name}`} onClick={() => remove(row)}><Trash2Icon /></Button>
              </TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>}
      </Card>
      <Dialog open={Boolean(item)} onOpenChange={open => { if (!open && canReplace(dirty)) close(); }}>
        <DialogContent>
          <form onSubmit={save} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{item?.id ? 'Editar patrocinador' : 'Nuevo patrocinador'}</DialogTitle>
              <DialogDescription>Los cambios se verán en la web cuando pulses Publicar.</DialogDescription>
            </DialogHeader>
            {item && <fieldset disabled={busy} className="grid gap-4">
              <Field label="Nombre"><Input value={item.name} onChange={e => change({ name: e.target.value })} required /></Field>
              <Field label="Nivel"><NativeSelect value={item.tier} onChange={e => change({ tier: e.target.value as Sponsor['tier'] })}><option value="partner">Colaborador</option><option value="main">Principal</option></NativeSelect></Field>
              <Field label="Web (opcional)"><Input type="url" placeholder="https://…" value={item.url ?? ''} onChange={e => change({ url: e.target.value })} /></Field>
              <ImageUpload label="Logo" bucket="logos" value={item.logo} onChange={url => change({ logo: url })} onBusy={setBusy} />
            </fieldset>}
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => { if (canReplace(dirty)) close(); }}>Cancelar</Button>
              <Button type="submit" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
