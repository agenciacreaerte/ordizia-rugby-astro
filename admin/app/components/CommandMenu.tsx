// Búsqueda global (Ctrl+K): secciones del panel y, desde 2 letras, noticias (cualquier idioma), páginas, archivos y solicitudes.
import { useEffect, useRef, useState } from 'react';
import { FileTextIcon, FilmIcon, ImageIcon, InboxIcon, NewspaperIcon } from 'lucide-react';
import { api, type SearchResults } from '../adminApi';
import { navigate, type Section } from '../lib/router';
import { formatDate } from '../lib/utils';
import { fold } from './common';
import { NAV } from './nav';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './ui/command';

const EMPTY: SearchResults = { news: [], pages: [], media: [], requests: [] };

export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController>(undefined);

  useEffect(() => { if (!open) { setQuery(''); setResults(EMPTY); setError(''); } }, [open]);
  useEffect(() => {
    const q = query.trim();
    controller.current?.abort();
    if (q.length < 2) { setResults(EMPTY); setLoading(false); return; }
    const current = new AbortController(); controller.current = current;
    setLoading(true);
    const timer = setTimeout(() => {
      api.search(q, current.signal).then(data => { setResults(data); setError(''); })
        .catch(err => { if (!current.signal.aborted) setError(err instanceof Error ? err.message : 'Error'); })
        .finally(() => { if (!current.signal.aborted) setLoading(false); });
    }, 200);
    return () => { clearTimeout(timer); current.abort(); };
  }, [query]);

  const go = (section: Section, param?: string | number) => { onOpenChange(false); navigate(section, param); };
  const sections = NAV.flatMap(group => group.items).filter(item => !query.trim() || fold(item.label).includes(fold(query.trim())));
  // Título en el idioma que coincide con la búsqueda (p. ej. el de euskera).
  const titleFor = (item: SearchResults['news'][number]) => Object.values(item.titles ?? {}).find(text => text && fold(text).includes(fold(query.trim()))) || item.title || `Noticia ${item.id}`;
  const total = results.news.length + results.pages.length + results.media.length + results.requests.length + sections.length;

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false} label="Buscar en el panel">
      <CommandInput value={query} onValueChange={setQuery} placeholder="Buscar noticias, páginas, archivos o solicitudes…" />
      <CommandList>
        {!total && !loading && <CommandEmpty>{error || (query.trim().length < 2 ? 'Escribe al menos 2 letras.' : 'Sin resultados.')}</CommandEmpty>}
        {loading && !total && <div className="py-6 text-center text-sm text-muted-foreground">Buscando…</div>}
        {results.news.length > 0 && <CommandGroup heading="Noticias">
          {results.news.map(item => <CommandItem key={`n${item.id}`} value={`noticia-${item.id}`} onSelect={() => go('noticias', item.id)}>
            <NewspaperIcon /><span className="flex-1 truncate">{titleFor(item)}</span><span className="text-xs text-muted-foreground">{item.trashed ? 'En la papelera · ' : item.status === 'draft' ? 'Borrador · ' : ''}{formatDate(item.date)}</span>
          </CommandItem>)}
        </CommandGroup>}
        {results.pages.length > 0 && <CommandGroup heading="Páginas">
          {results.pages.map(item => <CommandItem key={`p${item.slug}`} value={`pagina-${item.slug}`} onSelect={() => go('paginas', item.slug)}><FileTextIcon />{item.label}</CommandItem>)}
        </CommandGroup>}
        {results.media.length > 0 && <CommandGroup heading="Archivos">
          {results.media.map(item => <CommandItem key={`m${item.key}`} value={`archivo-${item.key}`} onSelect={() => go('biblioteca', item.key)}>
            {item.type.startsWith('video/') ? <FilmIcon /> : <ImageIcon />}<span className="truncate">{item.name}</span>
          </CommandItem>)}
        </CommandGroup>}
        {results.requests.length > 0 && <CommandGroup heading="Solicitudes">
          {results.requests.map(item => <CommandItem key={`r${item.id}`} value={`solicitud-${item.id}`} onSelect={() => go('solicitudes', item.id)}>
            <InboxIcon /><span className="flex-1 truncate">{item.name}</span><span className="text-xs text-muted-foreground">{item.kind === 'membership' ? 'Socio' : 'Contacto'} · {item.status === 'new' ? 'nueva' : 'tramitada'}</span>
          </CommandItem>)}
        </CommandGroup>}
        {sections.length > 0 && <CommandGroup heading="Ir a">
          {sections.map(item => <CommandItem key={item.section} value={`ir-${item.section}`} onSelect={() => go(item.section)}><item.icon />{item.label}</CommandItem>)}
        </CommandGroup>}
      </CommandList>
    </CommandDialog>
  );
}
