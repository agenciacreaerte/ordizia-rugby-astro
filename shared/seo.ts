// Adaptado de Ordizia_Rugby/utils/seo.ts + siteSettings.ts (applySiteSettings) + el grafo JSON-LD de entry-server.tsx.
import { type AppRoute, type Page, localePath, routePath } from './routes';
import type { Language } from './localizedText';

export const SITE_URL = 'https://ordiziarugby.eus';
export const SITE_NAME = 'Ordizia Rugby Elkartea';
export const DEFAULT_IMAGE = '/assets/club-logo.png';

type PageText = Record<Page, { title: string; description: string }>;

const es: PageText = {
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

// Traducciones de L4 (EU y EN): pendientes de revisión por el club.
const eu: PageText = {
    HOME: { title: 'Ordizia Rugby Elkartea | Errugbia Goierrin', description: 'Ezagutu Ordizia Rugby Elkartea: klubaren albisteak, historia, Altamira estadioa, argazkiak, bazkideak eta harremanetarako informazioa, Ordizian (Gipuzkoa).' },
    HISTORY: { title: 'Klubaren historia | Ordizia Rugby Elkartea', description: 'Ezagutu Ordizia Rugby Elkartearen historia: Goierriko jatorria, kirol-ibilbidea eta klubaren tituluak.' },
    STADIUM: { title: 'Altamira estadioa | Ordizia Rugby Elkartea', description: 'Ezagutu Ordiziako Altamira estadioa, Ordizia Rugby Elkartearen etxea. Kontsultatu instalazioak, kokapena eta nola iritsi.' },
    NEWS: { title: 'Errugbi albisteak | Ordizia Rugby Elkartea', description: 'Ordizia Rugby Elkartearen gaurkotasuna: Ordiziako (Gipuzkoa) errugbi klubaren albisteak, partiden kronikak eta oharrak.' },
    LIVE: { title: 'Errugbia zuzenean | Ordizia Rugby Elkartea', description: 'Kontsultatu Ordizia Rugby Elkartearen emanaldiak eta jarraitu kluba zuzenean emanaldirik dagoenean.' },
    PHOTOS: { title: 'Klubaren argazkiak | Ordizia Rugby Elkartea', description: 'Arakatu Ordizia Rugby Elkartearen argazki-galeria: klubaren, taldeen eta Altamirako errugbiaren irudiak.' },
    SPONSORS: { title: 'Babesleak | Ordizia Rugby Elkartea', description: 'Ezagutu Ordizia Rugby Elkartearen babesleak eta laguntzaileak, eta jarri harremanetan klubarekin Goierriko errugbia babesteko.' },
    CONTACT: { title: 'Kontaktua | Ordizia Rugby Elkartea', description: 'Jarri harremanetan Ordizia Rugby Elkartearekin. Kontsultatu klubaren harremanetarako informazioa eta Ordiziako Altamira estadioaren kokapena.' },
    MEMBERSHIP: { title: 'Egin zaitez bazkide | Ordizia Rugby Elkartea', description: 'Jakin nola babestu Ordizia Rugby Elkartea bazkide gisa. Kontsultatu laguntzeko moduak eta eskatu informazioa klubari.' },
    PRIVACY: { title: 'Pribatutasuna | Ordizia Rugby Elkartea', description: 'Ordizia Rugby Elkartearen webguneko datu pertsonalen tratamenduari eta erabiltzaileen eskubideei buruzko informazioa.' },
    COOKIES: { title: 'Cookie politika | Ordizia Rugby Elkartea', description: 'Ordizia Rugby Elkartearen webguneak erabiltzen dituen cookieei eta tokiko biltegiratzeari buruzko informazioa.' },
    LEGAL: { title: 'Lege oharra | Ordizia Rugby Elkartea', description: 'Kontsultatu Ordizia Rugby Elkartearen webgunearen lege-informazioa eta erabilera-baldintzak.' },
    BYLAWS: { title: 'Klubaren estatutuak | Ordizia Rugby Elkartea', description: 'Ordizia Rugby Elkartea klubaren estatutuei eta printzipioei buruzko informazioa.' },
};

const en: PageText = {
    HOME: { title: 'Ordizia Rugby Elkartea | Rugby in Goierri', description: 'Discover Ordizia Rugby Elkartea: club news, history, Altamira stadium, photos, membership and contact in Ordizia, Gipuzkoa.' },
    HISTORY: { title: 'Club history | Ordizia Rugby Elkartea', description: "Discover the history of Ordizia Rugby Elkartea: its origins in Goierri, its sporting journey and the club's titles." },
    STADIUM: { title: 'Altamira Stadium | Ordizia Rugby Elkartea', description: 'Discover Altamira Stadium in Ordizia, home of Ordizia Rugby Elkartea. See its facilities, location and how to get there.' },
    NEWS: { title: 'Rugby news | Ordizia Rugby Elkartea', description: 'Latest from Ordizia Rugby Elkartea: news, match reports and announcements from the rugby club of Ordizia, Gipuzkoa.' },
    LIVE: { title: 'Live rugby | Ordizia Rugby Elkartea', description: 'Check Ordizia Rugby Elkartea broadcasts and follow the club live whenever a stream is available.' },
    PHOTOS: { title: 'Club photos | Ordizia Rugby Elkartea', description: 'Browse the Ordizia Rugby Elkartea photo gallery: pictures of the club, its teams and rugby life at Altamira.' },
    SPONSORS: { title: 'Sponsors | Ordizia Rugby Elkartea', description: 'Meet the sponsors and partners of Ordizia Rugby Elkartea and contact the club to support rugby in Goierri.' },
    CONTACT: { title: 'Contact the club | Ordizia Rugby Elkartea', description: "Get in touch with Ordizia Rugby Elkartea. Find the club's contact details and the location of Altamira Stadium in Ordizia." },
    MEMBERSHIP: { title: 'Become a member | Ordizia Rugby Elkartea', description: 'Find out how to support Ordizia Rugby Elkartea as a member. See the membership options and request information from the club.' },
    PRIVACY: { title: 'Privacy | Ordizia Rugby Elkartea', description: 'Information on the processing of personal data and the rights of users of the Ordizia Rugby Elkartea website.' },
    COOKIES: { title: 'Cookie policy | Ordizia Rugby Elkartea', description: 'Information on the cookies and local storage used by the Ordizia Rugby Elkartea website.' },
    LEGAL: { title: 'Legal notice | Ordizia Rugby Elkartea', description: 'Read the legal information and terms of use of the Ordizia Rugby Elkartea website.' },
    BYLAWS: { title: 'Club bylaws | Ordizia Rugby Elkartea', description: 'Information about the bylaws and principles of the Ordizia Rugby Elkartea club.' },
};

export const pageMetadata: Record<Language, PageText> = { es, eu, en };

export interface Metadata { title: string; description: string; canonical?: string; robots: string; image?: string }

export function metadataForRoute(route: AppRoute, lang: Language = 'es'): Metadata {
    const noindex = Boolean(route.notFound);
    return {
        ...(route.notFound ? { title: `Página no encontrada | ${SITE_NAME}`, description: 'La página solicitada no existe. Consulta las secciones de Ordizia Rugby Elkartea.' } : pageMetadata[lang][route.page]),
        canonical: noindex ? undefined : `${SITE_URL}${localePath(routePath(route), lang)}`,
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

/** Datos SEO de una noticia o página fija en un idioma (tabla seo, L9). Vacío = valor por defecto. */
export interface SeoFields { title: string; description: string; keyphrase: string; image: string | null; noindex: boolean }
export const ROBOTS_NOINDEX = 'noindex';

/** Título y descripción por defecto de una noticia (los que salen en la web si no hay datos SEO). */
export function newsDefaultMetadata(headline: string, summary: string, lang: Language, siteTitle = '') {
    return {
        title: `${headline || 'Noticia de Ordizia Rugby'} | ${siteTitle || SITE_NAME}`,
        description: (summary || pageMetadata[lang].NEWS.description).replace(/<[^>]*>/g, '').slice(0, 300),
    };
}

/** Aplica los datos SEO guardados sobre los de por defecto: título, descripción, imagen para redes y noindex. */
export function withSeo(metadata: Metadata, seo?: Partial<SeoFields> | null): Metadata {
    if (!seo) return metadata;
    const result = { ...metadata, title: seo.title?.trim() || metadata.title, description: seo.description?.trim() || metadata.description };
    if (seo.image?.trim()) result.image = seo.image.trim();
    if (seo.noindex) result.robots = ROBOTS_NOINDEX;
    return result;
}

export interface Article { headline: string; datePublished?: string; dateModified?: string }

/** Grafo de entry-server.tsx: club + página (WebPage o NewsArticle). L10: logo del club, WebSite en la portada (nombre del sitio)
 *  y, en las noticias, autor (el club, como «Prensa Ordizia» en la ficha) y dateModified (última revisión). */
export function structuredData(metadata: Metadata, image: string, article?: Article, inLanguage = 'es', website = false) {
    if (metadata.robots.includes('noindex')) return undefined;
    const club = { '@id': `${SITE_URL}/#club` };
    const articleFields = article ? {
        headline: article.headline,
        ...(article.datePublished ? { datePublished: article.datePublished } : {}),
        ...(article.dateModified ? { dateModified: article.dateModified } : {}),
        author: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` },
    } : {};
    return {
        '@context': 'https://schema.org', '@graph': [
            { '@type': 'SportsOrganization', '@id': `${SITE_URL}/#club`, name: SITE_NAME, url: `${SITE_URL}/`, logo: `${SITE_URL}${DEFAULT_IMAGE}` },
            ...(website ? [{ '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: SITE_NAME, url: `${SITE_URL}/`, inLanguage: ['es', 'eu', 'en'], publisher: club }] : []),
            { '@type': article ? 'NewsArticle' : 'WebPage', '@id': metadata.canonical, url: metadata.canonical, name: metadata.title, ...articleFields, description: metadata.description, inLanguage, image, publisher: club },
        ],
    };
}
