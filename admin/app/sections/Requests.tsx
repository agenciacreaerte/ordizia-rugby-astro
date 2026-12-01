// Solicitudes de contacto y de socios (plan §6). Al listar, el Worker borra las tramitadas hace más de 90 días (D3).
// #/solicitudes: tabla con pestañas Nuevas/Tramitadas y búsqueda. #/solicitudes/<id>: ficha en un panel lateral.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckIcon, InboxIcon, Loader2Icon } from 'lucide-react';
import { api, type FormRequest } from '../adminApi';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { href, navigate } from '../lib/router';
import { formatDateTime } from '../lib/utils';
import { useTask } from '../useTask';

const KIND: Record<string, string> = { contact: 'Contacto', membership: 'Socio' };
const MAIL: Record<string, string> = { pending: 'pendiente', sent: 'enviado', failed: 'falló', disabled: 'desactivado' };
const LABELS: Record<string, string> = {
  name: 'Nombre', surname: 'Apellidos', email: 'Email', subject: 'Asunto', message: 'Mensaje', dni: 'DNI/NIE',
  birthDate: 'Fecha de nacimiento', phone: 'Teléfono', tier: 'Modalidad', price: 'Cuota (EUR)', paymentMethod: 'Pago', iban: 'IBAN', consent: 'Consentimiento',
};
const HIDDEN = new Set(['kind', 'type']);
const show = (key: string, value: unknown) => {
  if (key === 'paymentMethod') return value === 'direct' ? 'Domiciliación' : 'Transferencia';
  if (key === 'consent') return value === true ? 'Aceptado' : 'No';
  return String(value ?? '');
};

export function Requests({ param }: { param: string }) {
  const { busy, error, run } = useTask();
  const [filter, setFilter] = useState<'new' | 'handled'>('new');
  const [rows, setRows] = useState<FormRequest[]>();
  const [counts, setCounts] = useState({ new: 0, handled: 0 });
  const [query, setQuery] = useState('');
  const load = (status = filter) => run(async () => { const result = await api.requests(status); setRows(result.requests); setCounts(result.counts); });
  useEffect(() => { void load(filter); }, [filter]);
  const visible = useMemo(() => (rows ?? []).filter(row => !query || fold(`${row.name} ${row.email} ${KIND[row.kind]}`).includes(fold(query))), [rows, query]);
  const open = param ? rows?.find(row => row.id === param) : undefined;
  // Enlace a una solicitud de la otra pestaña (p. ej. desde la búsqueda): se cambia de pestaña.
  useEffect(() => { if (param && rows && !open && filter === 'new' && counts.handled) setFilter('handled'); }, [param, rows]);

  const markHandled = async (id: string) => {
    if (busy) return;
    if (await run(() => api.handleRequest(id))) { toast.success('Solicitud marcada como tramitada'); navigate('solicitudes'); await load(); }
  };

  return (
    <>
      <PageHeader title="Solicitudes" description="Mensajes de contacto y altas de socios enviados desde la web. Las tramitadas se borran solas 90 días después." />
      <ErrorNotice onRetry={() => load()}>{error}</ErrorNotice>
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={filter} onValueChange={value => setFilter(value as typeof filter)}>
            <TabsList aria-label="Estado"><TabsTrigger value="new">Nuevas ({counts.new})</TabsTrigger><TabsTrigger value="handled">Tramitadas ({counts.handled})</TabsTrigger></TabsList>
          </Tabs>
          <SearchBox value={query} onChange={setQuery} label="Buscar por nombre o email" />
        </div>
        {!rows && !error && <p className="p-6 text-center text-sm text-muted-foreground">Cargando…</p>}
        {rows && !rows.length && <div className="p-4"><EmptyState icon={InboxIcon} title={filter === 'new' ? 'No hay solicitudes nuevas' : 'No hay solicitudes tramitadas'}>{filter === 'new' ? 'Cuando alguien escriba desde la web, aparecerá aquí.' : undefined}</EmptyState></div>}
        {rows && rows.length > 0 && !visible.length && <p className="p-6 text-center text-sm text-muted-foreground">Ninguna solicitud coincide.</p>}
        {visible.length > 0 && <Table>
          <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Tipo</TableHead><TableHead>Nombre</TableHead><TableHead className="hidden md:table-cell">Email</TableHead><TableHead className="hidden sm:table-cell">Recibida</TableHead><TableHead className="hidden lg:table-cell">Aviso por correo</TableHead></TableRow></TableHeader>
          <TableBody>{visible.map(row => (
            <TableRow key={row.id} className="cursor-pointer" onClick={() => navigate('solicitudes', row.id)}>
              <TableCell><Badge variant={row.kind === 'membership' ? 'brand' : 'secondary'}>{KIND[row.kind] ?? row.kind}</Badge></TableCell>
              <TableCell><a href={href('solicitudes', row.id)} className="font-medium hover:underline" onClick={event => event.stopPropagation()}>{row.name}</a><span className="block text-xs text-muted-foreground sm:hidden">{formatDateTime(row.created_at)}</span></TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">{row.email}</TableCell>
              <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDateTime(row.created_at)}</TableCell>
              <TableCell className="hidden lg:table-cell"><span className="text-muted-foreground">{MAIL[row.mail_status] ?? row.mail_status}</span></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>}
      </Card>
      <Sheet open={Boolean(open)} onOpenChange={value => { if (!value) navigate('solicitudes'); }}>
        {open && <SheetContent>
          <SheetHeader>
            <SheetTitle>{open.name}</SheetTitle>
            <SheetDescription>{KIND[open.kind] ?? open.kind} · {formatDateTime(open.created_at)}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {Object.entries(open.data).filter(([key]) => !HIDDEN.has(key) && open.data[key] !== '').map(([key, value]) => (
                <div key={key} className="contents"><dt className="font-medium text-muted-foreground">{LABELS[key] ?? key}</dt><dd className="break-words whitespace-pre-wrap">{show(key, value)}</dd></div>
              ))}
              <dt className="font-medium text-muted-foreground">Referencia</dt><dd><code className="text-xs break-all">{open.id}</code></dd>
              <dt className="font-medium text-muted-foreground">Aviso por correo</dt><dd data-testid="mail-status">{MAIL[open.mail_status] ?? open.mail_status}</dd>
              {open.status === 'handled' && <><dt className="font-medium text-muted-foreground">Tramitada</dt><dd>{open.handled_at ? formatDateTime(open.handled_at) : ''} por {open.handled_by}</dd></>}
            </dl>
          </div>
          {open.status === 'new' && <div className="border-t p-4"><Button className="w-full" disabled={busy} onClick={() => markHandled(open.id)}>{busy ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}Marcar como tramitada</Button></div>}
        </SheetContent>}
      </Sheet>
    </>
  );
}
