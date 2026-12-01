// Adaptado de Ordizia_Rugby/utils/routes.ts: mismas URLs; sin navigateLink (no hay enrutado en cliente) ni ADMIN (sale de la web, plan §9).
export type Page = 'HOME' | 'HISTORY' | 'STADIUM' | 'NEWS' | 'LIVE' | 'PHOTOS' | 'SPONSORS' | 'CONTACT' | 'MEMBERSHIP' | 'PRIVACY' | 'COOKIES' | 'LEGAL' | 'BYLAWS';

export const pagePaths: Record<Page, string> = {
    HOME: '/', HISTORY: '/historia', STADIUM: '/estadio', NEWS: '/noticias',
    LIVE: '/en-directo', PHOTOS: '/fotos', SPONSORS: '/patrocinadores',
    CONTACT: '/contacto', MEMBERSHIP: '/socios',
    PRIVACY: '/privacidad', COOKIES: '/cookies', LEGAL: '/aviso-legal', BYLAWS: '/estatutos',
};

export interface AppRoute { page: Page; newsId?: number; notFound?: boolean }

export const routePath = (route: AppRoute) => route.newsId ? `${pagePaths.NEWS}/${route.newsId}` : pagePaths[route.page];

/** ES en la raíz (URLs actuales); EU y EN con prefijo: /eu, /eu/historia… (plan §8, opción 2). */
export const LANGUAGES = ['es', 'eu', 'en'] as const;
export const localePath = (path: string, lang: (typeof LANGUAGES)[number]) => lang === 'es' ? path : `/${lang}${path === '/' ? '' : path}`;
