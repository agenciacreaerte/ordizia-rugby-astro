// Adaptado de Ordizia_Rugby/utils/seo.ts + siteSettings.ts (applySiteSettings) + el grafo JSON-LD de entry-server.tsx.
import { type AppRoute, type Page, routePath } from './routes';

export const SITE_URL = 'https://ordiziarugby.eus';
export const SITE_NAME = 'Ordizia Rugby Elkartea';
export const DEFAULT_IMAGE = '/assets/club-logo.png';

export const pageMetadata: Record<Page, { title: string; description: string }> = {
    HOME: { title: 'Ordizia Rugby Elkartea | Rugby en Goierri', description: 'Conoce Ordizia Rugby Elkartea: noticias del club, historia, estadio de Altamira, fotografías, socios y contacto en Ordizia, Gipuzkoa.' },
    HISTORY: { title: 'Historia del club | Ordizia Rugby Elkartea', description: 'Descubre la historia de Ordizia Rugby Elkartea, sus orígenes en Goierri, su trayectoria deportiva y los títulos del club.' },
    STADIUM: { title: 'Estadio de Altamira | Ordizia Rugby Elkartea', description: 'Conoce el estadio de Altamira en Ordizia, la casa de Ordizia Rugby Elkartea. Consulta sus instalaciones, ubicación y cómo llegar.' },
    NEWS: { title: 'Noticias de rugby | Ordizia Rugby Elkartea', description: 'Actualidad de Ordizia Rugby Elkartea: noticias, crónicas de partidos y comunicados del club de rugby de Ordizia, Gipuzkoa.' },
    LIVE: { title: 'Rugby en directo | Ordizia Rugby Elkartea', description: 'Consulta las emisiones de Ordizia Rugby Elkartea y sigue al club en directo cuando haya una retransmisión disponible.' },
    PHOTOS: { title: 'Fotos del club | Ordizia Rugby Elkartea', description: 'Explora la galería de fotografías de Ordizia Rugby Elkartea: imágenes del club, sus equipos y la vida del rugby en Altamira.' },
    SPONSORS: { title: 'Patrocinadores | Ordizia Rugby Elkartea', description: 'Conoce a los patrocinadores y colaboradores de Ordizia Rugby Elkartea y contacta con el club para apoyar el rugby en Goierri.' },
    CONTACT: { title: 'Contacto del club | Ordizia Rugby Elkartea', description: 'Contacta con Ordizia Rugby Elkartea. Consulta la información de contacto del club y la ubicación del estadio de Altamira en Ordizia.' },
    MEMBERSHIP: { title: 'Hazte socio | Ordizia Rugby Elkartea', description: 'Descubre cómo apoyar a Ordizia Rugby Elkartea como socio. Consulta las modalidades de colaboración y solicita información al club.' },
    PRIVACY: { title: 'Privacidad | Ordizia Rugby Elkartea', description: 'Información sobre el tratamiento de datos personales y los derechos de las personas usuarias de la web de Ordizia Rugby Elkartea.' },
    COOKIES: { title: 'Política de cookies | Ordizia Rugby Elkartea', description: 'Información sobre cookies y almacenamiento local utilizados por la web de Ordizia Rugby Elkartea.' },
    LEGAL: { title: 'Aviso legal | Ordizia Rugby Elkartea', description: 'Consulta la información legal y las condiciones de uso de la web de Ordizia Rugby Elkartea.' },
    BYLAWS: { title: 'Estatutos del club | Ordizia Rugby Elkartea', description: 'Información sobre los estatutos y los principios del club Ordizia Rugby Elkartea.' },
};

export interface Metadata { title: string; description: string; canonical?: string; robots: string }

export function metadataForRoute(route: AppRoute): Metadata {
    const noindex = Boolean(route.notFound);
    return {
        ...(route.notFound ? { title: `Página no encontrada | ${SITE_NAME}`, description: 'La página solicitada no existe. Consulta las secciones de Ordizia Rugby Elkartea.' } : pageMetadata[route.page]),
        canonical: noindex ? undefined : `${SITE_URL}${routePath(route)}`,
        robots: noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large',
    };
}

export interface SiteSettings { site_title_default: string; site_description_default: string; google_analytics_id: string }

export function applySiteSettings<T extends { title: string; description: string }>(metadata: T, page: Page, settings: SiteSettings): T {
    const title = settings.site_title_default.trim();
    const description = settings.site_description_default.trim();
    return {
        ...metadata,
        title: page === 'HOME' ? title || metadata.title : title ? metadata.title.replace(SITE_NAME, () => title) : metadata.title,
        description: page === 'HOME' ? description || metadata.description : metadata.description,
    };
}

export interface Article { headline: string; datePublished?: string }

/** Grafo de entry-server.tsx: club + página (WebPage o NewsArticle). */
export function structuredData(metadata: Metadata, image: string, article?: Article, inLanguage = 'es') {
    if (metadata.robots.includes('noindex')) return undefined;
    return {
        '@context': 'https://schema.org', '@graph': [
            { '@type': 'SportsOrganization', '@id': `${SITE_URL}/#club`, name: SITE_NAME, url: `${SITE_URL}/` },
            { '@type': article ? 'NewsArticle' : 'WebPage', '@id': metadata.canonical, url: metadata.canonical, name: metadata.title, ...(article ? { headline: article.headline, ...(article.datePublished ? { datePublished: article.datePublished } : {}) } : {}), description: metadata.description, inLanguage, image, publisher: { '@id': `${SITE_URL}/#club` } },
        ],
    };
}
