// Panel por secciones con enrutado por hash (#/noticias), sin librería de router (plan §5).
// Sin login: el acceso lo controla Cloudflare Access (en local, el modo de desarrollo de access.ts).
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { api } from './adminApi';
import { canLeave } from './useUnsavedGuard';
import { Home } from './sections/Home';
import { News } from './sections/News';
import { Pages } from './sections/Pages';
import { Gallery } from './sections/Gallery';
import { Instagram } from './sections/Instagram';
import { Sponsors } from './sections/Sponsors';
import { Config } from './sections/Config';
import { Requests } from './sections/Requests';

const SECTIONS = {
  inicio: { label: 'Inicio', Component: Home },
  solicitudes: { label: 'Solicitudes', Component: Requests },
  noticias: { label: 'Noticias', Component: News },
  paginas: { label: 'Páginas', Component: Pages },
  galeria: { label: 'Galería', Component: Gallery },
  instagram: { label: 'Instagram', Component: Instagram },
  patrocinadores: { label: 'Patrocinadores', Component: Sponsors },
  config: { label: 'Config', Component: Config },
} as const;
type Route = keyof typeof SECTIONS;
const routeFromHash = (): Route => { const key = location.hash.replace(/^#\/?/, ''); return key in SECTIONS ? key as Route : 'inicio'; };

function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [email, setEmail] = useState('');
  const [authError, setAuthError] = useState('');
  const current = useRef(route);

  useEffect(() => {
    api.me().then(me => setEmail(me.email)).catch(error => setAuthError(error.message));
    const onHash = () => {
      const next = routeFromHash();
      if (next === current.current) return;
      if (!canLeave()) { history.replaceState(null, '', `#/${current.current}`); return; }
      current.current = next; setRoute(next); window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (authError) return <main className="center"><h1>Panel de Ordizia Rugby</h1><p role="alert" className="error">{authError}</p></main>;
  const { Component } = SECTIONS[route];
  return (
    <div className="layout">
      <nav aria-label="Secciones">
        <h1>ORE Admin</h1>
        <ul>{(Object.keys(SECTIONS) as Route[]).map(key => <li key={key}><a href={`#/${key}`} aria-current={key === route ? 'page' : undefined}>{SECTIONS[key].label}</a></li>)}</ul>
        <p className="who">{email ? <>Sesión: <strong data-testid="email">{email}</strong></> : 'Cargando…'}</p>
      </nav>
      <main>{email && <Component key={route} />}</main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
