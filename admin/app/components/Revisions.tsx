// Revisiones (L9): las 20 últimas versiones guardadas de una noticia o página, con fecha y autor; ver una y restaurarla.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { HistoryIcon, Loader2Icon, RotateCcwIcon } from 'lucide-react';
import { api, errorText, type ItemType, type Lang, type Revision } from '../adminApi';
import { sanitizeArticleHtml } from '../../../shared/sanitizeHtml';
import { LANG_LABELS, LanguageTabs } from '../LanguageTabs';
import { cn, formatDate, formatDateTime } from '../lib/utils';
import { confirmAction } from './confirm';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

const html = 'text-sm [&_a]:text-brand [&_a]:underline [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:font-semibold [&_img]:my-2 [&_img]:max-h-48 [&_img]:rounded [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-2';
const FIELD_LABELS: Record<string, string> = {
  heroImage: 'Imagen de cabecera', content: 'Contenido', p1: 'Párrafo 1', p2: 'Párrafo 2', p3: 'Párrafo 3', milestoneTitle: 'Título del hito', milestoneDesc: 'Descripción del hito',
  howToGet: 'Cómo llegar', address: 'Dirección', schedule: 'Horario', phone: 'Teléfono', emailGeneral: 'Email general', emailPress: 'Email de prensa',
  description: 'Descripción', notice: 'Aviso', friendPrice: 'Precio amigo (€)', generalPrice: 'Precio general (€)', youthPrice: 'Precio joven (€)',
  social: 'Redes sociales', contact: 'Contacto', facebook: 'Facebook', twitter: 'Twitter / X', instagram: 'Instagram', email: 'Email',
};
const isLocalized = (value: unknown) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).every(key => ['es', 'eu', 'en'].includes(key));
const Html = ({ value }: { value: string }) => /<[a-z]/i.test(value) ? <div className={html} dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(value) }} /> : <p className="text-sm whitespace-pre-line">{value}</p>;

function PageFields({ data, lang }: { data: Record<string, unknown>; lang: Lang }) {
  return (
    <dl className="grid gap-3">
      {Object.entries(data).map(([key, value]) => {
        const label = FIELD_LABELS[key] ?? key;
        if (isLocalized(value)) { const text = (value as Record<string, string>)[lang] ?? ''; return <div key={key}><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd>{text.trim() ? <Html value={text} /> : <span className="text-sm text-muted-foreground">—</span>}</dd></div>; }
        if (value && typeof value === 'object') return <div key={key} className="rounded-md border p-2"><p className="mb-2 text-xs font-semibold text-muted-foreground">{label}</p><PageFields data={value as Record<string, unknown>} lang={lang} /></div>;
        return <div key={key}><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd className="text-sm break-all">{String(value ?? '') || '—'}</dd></div>;
      })}
    </dl>
  );
}

function NewsVersion({ data, lang }: { data: any; lang: Lang }) {
  return (
    <div className="grid gap-3">
      <div><p className="text-xs text-muted-foreground">{formatDate(data.date)}</p><h3 className="text-lg font-semibold">{data.title?.[lang] || <span className="text-muted-foreground">Sin título en {LANG_LABELS[lang].toLowerCase()}</span>}</h3></div>
      {data.image && <img src={data.image} alt="" className="max-h-40 w-full rounded-md object-cover" />}
      {data.summary?.[lang] && <p className="text-sm text-muted-foreground">{data.summary[lang]}</p>}
      {data.content?.[lang] ? <Html value={data.content[lang]} /> : <p className="text-sm text-muted-foreground">Sin texto en {LANG_LABELS[lang].toLowerCase()}.</p>}
    </div>
  );
}

/** Botón «Revisiones» con su diálogo. dirty: hay cambios sin guardar que se perderán al restaurar. */
export function Revisions({ type, id, dirty, onRestored, initialLang = 'es' }: { type: ItemType; id: string | number; dirty: boolean; onRestored: () => void; initialLang?: Lang }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Revision[]>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(0);
  const [lang, setLang] = useState<Lang>(initialLang);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setError(''); setSelected(0); setLang(initialLang);
    api.revisions(type, id).then(setList).catch(err => setError(errorText(err)));
  }, [open]);
  const current = list?.[selected];
  const restore = async () => {
    if (!current) return;
    const ok = await confirmAction({
      title: '¿Restaurar esta versión?',
      description: <>Se recuperará la versión del {formatDateTime(current.created_at)}{dirty ? ' y se perderán los cambios que no has guardado' : ''}. La versión actual queda en el historial. Se verá en la web cuando pulses Publicar.</>,
      action: 'Restaurar',
    });
    if (!ok) return;
    setBusy(true);
    try { await api.restoreRevision(current.id); toast.success('Versión restaurada'); setOpen(false); onRestored(); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={() => setOpen(true)}><HistoryIcon />Revisiones</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Revisiones</DialogTitle>
            <DialogDescription>Se guardan las 20 últimas versiones. Elige una para verla y restaurarla.</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          {!list && !error && <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>}
          {list && !list.length && <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay versiones guardadas: se crea una cada vez que guardas.</p>}
          {list && list.length > 0 && current && (
            <div className="grid min-h-0 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto md:max-h-[60dvh]" aria-label="Versiones">
                {list.map((revision, index) => (
                  <li key={revision.id}>
                    <button type="button" onClick={() => setSelected(index)} aria-current={index === selected ? 'true' : undefined}
                      className={cn('w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted', index === selected && 'bg-accent text-accent-foreground hover:bg-accent')}>
                      <span className="flex items-center justify-between gap-2 font-medium">{formatDateTime(revision.created_at)}{index === 0 && <Badge variant="success">Actual</Badge>}</span>
                      <span className="block truncate text-xs text-muted-foreground">{revision.author}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-3">
                <LanguageTabs value={lang} onChange={setLang} />
                <div className="min-h-0 overflow-y-auto rounded-lg border p-4 md:max-h-[52dvh]" data-testid="revision-view">
                  {current.type === 'news' ? <NewsVersion data={current.snapshot} lang={lang} /> : <PageFields data={current.snapshot} lang={lang} />}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">Guardada por {current.author}</p>
                  <Button type="button" disabled={busy || selected === 0} onClick={restore}>{busy ? <Loader2Icon className="animate-spin" /> : <RotateCcwIcon />}{selected === 0 ? 'Es la versión actual' : 'Restaurar esta versión'}</Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
