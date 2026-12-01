// Enrutado por hash sin librería (plan §5): #/seccion o #/seccion/parametro (p. ej. #/noticias/12, #/biblioteca/logos/a.png).
import { useEffect, useState } from 'react';

export type Section = 'escritorio' | 'noticias' | 'paginas' | 'biblioteca' | 'galeria' | 'instagram' | 'patrocinadores' | 'solicitudes' | 'ajustes';
export const SECTIONS: Section[] = ['escritorio', 'noticias', 'paginas', 'biblioteca', 'galeria', 'instagram', 'patrocinadores', 'solicitudes', 'ajustes'];
const ALIASES: Record<string, Section> = { inicio: 'escritorio', config: 'ajustes' }; // rutas de L5

export type Route = { section: Section; param: string };
export function parseHash(hash = location.hash): Route {
  const [first = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  const section = (SECTIONS as string[]).includes(first) ? first as Section : ALIASES[first] ?? 'escritorio';
  let param = rest.join('/');
  try { param = decodeURIComponent(param); } catch { /* se deja tal cual */ }
  return { section, param };
}
export const href = (section: Section, param?: string | number) => `#/${section}${param !== undefined && param !== '' ? `/${String(param).split('/').map(encodeURIComponent).join('/')}` : ''}`;
export const navigate = (section: Section, param?: string | number) => { location.hash = href(section, param); };

/** Ruta actual; App decide si se puede salir (cambios sin guardar). */
export function useHashRoute(canLeave: () => boolean) {
  const [route, setRoute] = useState<Route>(() => parseHash());
  useEffect(() => {
    let current = location.hash;
    const onHash = () => {
      if (location.hash === current) return;
      if (!canLeave()) { history.replaceState(null, '', current || '#/escritorio'); return; }
      const next = parseHash(); const previous = parseHash(current);
      current = location.hash; setRoute(next);
      if (next.section !== previous.section) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}
