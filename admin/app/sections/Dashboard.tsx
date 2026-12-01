// Escritorio (plan §5.1): cambios sin publicar + Publicar, solicitudes nuevas, últimas noticias y atajos.
// Todas las cifras salen de GET /api/admin/dashboard (consultas directas a D1). L9: borradores y avisos SEO (rojo o sin metadescripción).
import { useEffect } from 'react';
import { ArrowRightIcon, CircleCheckIcon, CircleDotIcon, FileClockIcon, HandshakeIcon, ImagesIcon, InboxIcon, NewspaperIcon, PlusIcon, SearchCheckIcon, UploadIcon } from 'lucide-react';
import { PAGE_CONTENT, PAGE_NAMES } from '../../../shared/contentContract';
import type { Page } from '../../../shared/routes';
import type { SeoWarning } from '../adminApi';
import { LightDot } from '../components/SeoPanel';
import { ErrorNotice, PageHeader } from '../components/common';
import { LastPublication, PublishButton } from '../components/Publish';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { href } from '../lib/router';
import { refreshDashboard, useDashboard } from '../lib/store';
import { formatDate, formatDateTime } from '../lib/utils';

export function Dashboard() {
  const { dashboard, error } = useDashboard();
  useEffect(() => { void refreshDashboard(); }, []);
  const counts = dashboard?.counts;
  const pending = dashboard?.publication.pending;
  const stats = [
    { label: 'Noticias', value: counts?.news, icon: NewspaperIcon, to: href('noticias') },
    { label: 'Archivos en la biblioteca', value: counts?.media, icon: ImagesIcon, to: href('biblioteca') },
    { label: 'Patrocinadores', value: counts?.sponsors, icon: HandshakeIcon, to: href('patrocinadores') },
    { label: 'Solicitudes nuevas', value: counts?.requests_new, icon: InboxIcon, to: href('solicitudes') },
  ];

  return (
    <>
      <PageHeader title="Escritorio" description="Resumen de la web del club y accesos rápidos." />
      <ErrorNotice onRetry={refreshDashboard}>{error}</ErrorNotice>

      <Card className={pending ? 'border-amber-300 dark:border-amber-500/40' : undefined}>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className={`rounded-full p-2.5 ${pending ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>
            {pending ? <CircleDotIcon className="size-5" /> : <CircleCheckIcon className="size-5" />}
          </div>
          <div className="flex-1">
            <p className="font-semibold" data-testid="publication-status">{!dashboard ? 'Cargando…' : pending ? 'Hay cambios sin publicar' : 'La web está al día'}</p>
            <p className="text-sm text-muted-foreground">{pending ? 'Lo que has guardado no aparecerá en la web hasta que pulses Publicar.' : 'La web muestra todo lo guardado en el panel.'}</p>
            <LastPublication />
          </div>
          <PublishButton />
        </CardContent>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(stat => (
          <a key={stat.label} href={stat.to} className="group rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-brand/50">
            <div className="flex items-center justify-between text-muted-foreground"><span className="text-xs font-medium sm:text-sm">{stat.label}</span><stat.icon className="size-4" /></div>
            <p className="mt-2 text-2xl font-bold tabular-nums" data-testid={`count-${stat.label}`}>{stat.value ?? '–'}</p>
          </a>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Últimas noticias</CardTitle>
            <Button variant="link" size="sm" asChild><a href={href('noticias')}>Ver todas<ArrowRightIcon /></a></Button>
          </CardHeader>
          <CardContent>
            {dashboard && !dashboard.latestNews.length && <p className="text-sm text-muted-foreground">Aún no hay noticias.</p>}
            <ul className="divide-y">
              {dashboard?.latestNews.map(item => (
                <li key={item.id}>
                  <a href={href('noticias', item.id)} className="flex items-center gap-3 rounded-md py-2.5 hover:bg-muted/60">
                    {item.image ? <img src={item.image} alt="" className="h-10 w-14 shrink-0 rounded object-cover" loading="lazy" /> : <span className="h-10 w-14 shrink-0 rounded bg-muted" />}
                    <span className="min-w-0 flex-1"><span className="line-clamp-1 text-sm font-medium">{item.title || `Noticia ${item.id}`}</span><span className="text-xs text-muted-foreground">{formatDate(item.date)}</span></span>
                    {item.status === 'draft' && <Badge variant="warning">Borrador</Badge>}
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader><CardTitle>Atajos</CardTitle></CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild><a href={href('noticias', 'nueva')}><PlusIcon />Añadir noticia</a></Button>
              <Button variant="outline" asChild><a href={href('biblioteca', 'subir')}><UploadIcon />Subir imágenes</a></Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Solicitudes nuevas</CardTitle>
              {counts ? <Badge variant={counts.requests_new ? 'default' : 'muted'}>{counts.requests_new}</Badge> : null}
            </CardHeader>
            <CardContent>
              {dashboard && !dashboard.newRequests.length && <p className="text-sm text-muted-foreground" data-testid="new-requests">No hay solicitudes nuevas.</p>}
              <ul className="grid gap-1">
                {dashboard?.newRequests.map(item => (
                  <li key={item.id}><a href={href('solicitudes', item.id)} className="flex items-center justify-between gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-muted/60">
                    <span className="truncate font-medium">{item.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{item.kind === 'membership' ? 'Socio' : 'Contacto'} · {formatDateTime(item.created_at)}</span>
                  </a></li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><FileClockIcon className="size-4 text-muted-foreground" />Borradores</CardTitle>
            {counts ? <Badge variant={counts.drafts ? 'warning' : 'muted'} data-testid="count-drafts">{counts.drafts}</Badge> : null}
          </CardHeader>
          <CardContent>
            {dashboard && !dashboard.drafts.length && <p className="text-sm text-muted-foreground">No hay borradores. Los borradores no salen en la web hasta que los publicas.</p>}
            <ul className="divide-y">
              {dashboard?.drafts.map(item => (
                <li key={item.id}><a href={href('noticias', item.id)} className="flex items-center justify-between gap-2 rounded-md py-2 text-sm hover:bg-muted/60">
                  <span className="truncate font-medium">{item.title || `Noticia ${item.id}`}</span><span className="shrink-0 text-xs text-muted-foreground">{formatDate(item.date)}</span>
                </a></li>
              ))}
            </ul>
            {counts && counts.drafts > (dashboard?.drafts.length ?? 0) && <Button variant="link" size="sm" className="px-0" asChild><a href={href('noticias', 'borradores')}>Ver los {counts.drafts} borradores<ArrowRightIcon /></a></Button>}
            {counts && counts.trash > 0 && <p className="mt-2 text-xs text-muted-foreground"><a className="underline-offset-4 hover:underline" href={href('noticias', 'papelera')}>{counts.trash === 1 ? '1 noticia' : `${counts.trash} noticias`} en la papelera</a> (se borran solas a los 30 días).</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><SearchCheckIcon className="size-4 text-muted-foreground" />Avisos SEO</CardTitle>
            {dashboard ? <Badge variant={dashboard.seoWarningsTotal ? 'default' : 'success'} data-testid="count-seo">{dashboard.seoWarningsTotal}</Badge> : null}
          </CardHeader>
          <CardContent>
            {dashboard && !dashboard.seoWarnings.length && <p className="text-sm text-muted-foreground">Todo en orden: nada en rojo ni sin metadescripción.</p>}
            {dashboard && dashboard.seoWarnings.length > 0 && <CardDescription className="mb-2">Noticias y páginas con el SEO en rojo o sin metadescripción. Ábrelas para ver qué mejorar.</CardDescription>}
            <ul className="divide-y">
              {dashboard?.seoWarnings.map(item => (
                <li key={`${item.type}/${item.id}/${item.lang}`}><a href={warningHref(item)} className="flex items-center gap-2 rounded-md py-2 text-sm hover:bg-muted/60">
                  <LightDot score={item.score} />
                  <span className="min-w-0 flex-1 truncate font-medium">{item.type === 'page' ? PAGE_NAMES[item.id as Page] ?? item.label : item.label}</span>
                  <Badge variant="muted">{item.lang.toUpperCase()}</Badge>
                  <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{item.missingDescription ? 'Sin metadescripción' : 'SEO en rojo'}</span>
                </a></li>
              ))}
            </ul>
            {dashboard && dashboard.seoWarningsTotal > dashboard.seoWarnings.length && <p className="mt-2 text-xs text-muted-foreground">Y {dashboard.seoWarningsTotal - dashboard.seoWarnings.length} más.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const warningHref = (item: SeoWarning) => item.type === 'news' ? href('noticias', item.id) : href('paginas', PAGE_CONTENT[item.id as Page] ?? item.id.toLowerCase());
