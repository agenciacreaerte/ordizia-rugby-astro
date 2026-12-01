// Panel tipo CMS (L8): barra lateral agrupada (cajón en el móvil), barra superior con búsqueda, «Cambios sin publicar» y Publicar.
// Enrutado por hash (lib/router.ts). Sin login: el acceso lo controla Cloudflare Access (en local, el modo de desarrollo de access.ts).
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { CircleUserIcon, MenuIcon, MonitorIcon, MoonIcon, SearchIcon, SunIcon } from 'lucide-react';
import './styles.css';
import { api } from './adminApi';
import { canLeave } from './useUnsavedGuard';
import { href, useHashRoute, type Route, type Section } from './lib/router';
import { refreshDashboard, setTheme, useDashboard, useIsDark, useTheme, type Theme } from './lib/store';
import { cn } from './lib/utils';
import { ConfirmHost } from './components/confirm';
import { CommandMenu } from './components/CommandMenu';
import { NAV } from './components/nav';
import { PendingIndicator, PublishButton } from './components/Publish';
import { Button } from './components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './components/ui/sheet';
import { Dashboard } from './sections/Dashboard';
import { News } from './sections/News';
import { Pages } from './sections/Pages';
import { Library } from './sections/Library';
import { Gallery } from './sections/Gallery';
import { Instagram } from './sections/Instagram';
import { Sponsors } from './sections/Sponsors';
import { Config } from './sections/Config';
import { Requests } from './sections/Requests';

const COMPONENTS: Record<Section, React.ComponentType<{ param: string }>> = {
  escritorio: Dashboard, noticias: News, paginas: Pages, biblioteca: Library, galeria: Gallery,
  instagram: Instagram, patrocinadores: Sponsors, solicitudes: Requests, ajustes: Config,
};
const TITLES: Record<Section, string> = Object.fromEntries(NAV.flatMap(group => group.items).map(item => [item.section, item.label])) as Record<Section, string>;

function SidebarNav({ route, onNavigate }: { route: Route; onNavigate?: () => void }) {
  const newRequests = useDashboard().dashboard?.counts.requests_new ?? 0;
  return (
    <nav aria-label="Secciones" className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
      {NAV.map((group, index) => (
        <div key={group.label ?? index}>
          {group.label && <p className="mb-1 px-2 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">{group.label}</p>}
          <ul className="grid gap-0.5">
            {group.items.map(item => {
              const active = route.section === item.section;
              return (
                <li key={item.section}>
                  <a href={href(item.section)} onClick={onNavigate} aria-current={active ? 'page' : undefined}
                    className={cn('flex items-center gap-3 rounded-md px-2 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-white',
                      active && 'bg-primary text-white hover:bg-primary')}>
                    <item.icon className="size-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {item.section === 'solicitudes' && newRequests > 0 && <span className={cn('rounded-full px-1.5 text-xs font-semibold', active ? 'bg-white/20' : 'bg-primary text-white')} aria-label={`${newRequests} nuevas`}>{newRequests}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <a href={href('escritorio')} className="flex items-center gap-2.5 px-5 py-4">
      <img src="/club-mark.svg" alt="" className="size-8 rounded-md" />
      <span className="leading-tight"><span className="block text-sm font-bold text-white">Ordizia Rugby</span><span className="block text-xs text-sidebar-muted">Panel de la web</span></span>
    </a>
  );
}

function ThemeMenu() {
  const theme = useTheme();
  const Icon = theme === 'dark' ? MoonIcon : theme === 'light' ? SunIcon : MonitorIcon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Tema de color"><Icon /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Tema</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={value => setTheme(value as Theme)}>
          <DropdownMenuRadioItem value="light"><SunIcon />Claro</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark"><MoonIcon />Oscuro</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system"><MonitorIcon />Como el sistema</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function App() {
  const route = useHashRoute(canLeave);
  const [email, setEmail] = useState('');
  const [authError, setAuthError] = useState('');
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const dark = useIsDark();

  useEffect(() => {
    api.me().then(me => { setEmail(me.email); void refreshDashboard(); }).catch(error => setAuthError(error.message));
    const onKey = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearch(open => !open); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { document.title = `${TITLES[route.section]} · Panel Ordizia Rugby`; }, [route.section]);

  if (authError) return <main className="mx-auto mt-24 max-w-md p-6 text-center"><h1 className="text-xl font-bold">Panel de Ordizia Rugby</h1><p role="alert" className="mt-3 text-red-700">{authError}</p></main>;
  const Component = COMPONENTS[route.section];
  const footer = <div className="border-t border-sidebar-border px-5 py-3 text-xs text-sidebar-muted"><p className="flex items-center gap-2"><CircleUserIcon className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate" title={email}>{email || 'Cargando…'}</span></p></div>;

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#contenido" className="sr-only z-50 rounded bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Saltar al contenido</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar lg:flex">
        <Brand /><SidebarNav route={route} />{footer}
      </aside>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="border-sidebar-border bg-sidebar text-sidebar-foreground [&>button]:text-white">
          <SheetTitle className="sr-only">Menú</SheetTitle>
          <SheetDescription className="sr-only">Secciones del panel</SheetDescription>
          <Brand /><SidebarNav route={route} onNavigate={() => setMenu(false)} />{footer}
        </SheetContent>
      </Sheet>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur sm:px-5">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}><MenuIcon /></Button>
        <button type="button" onClick={() => setSearch(true)} aria-label="Buscar (Ctrl+K)"
          className="flex h-9 min-w-0 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-accent sm:w-72">
          <SearchIcon className="size-4 shrink-0" /><span className="hidden flex-1 text-left sm:inline">Buscar…</span>
          <kbd className="hidden rounded border bg-muted px-1.5 font-sans text-[11px] sm:inline">Ctrl K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-2">
          <PendingIndicator compact />
          <PublishButton size="sm" />
          <ThemeMenu />
        </div>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8">
        {email && <Component key={route.section} param={route.param} />}
      </main>
      <CommandMenu open={search} onOpenChange={setSearch} />
      <ConfirmHost />
      <Toaster position="top-center" richColors closeButton theme={dark ? 'dark' : 'light'} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
