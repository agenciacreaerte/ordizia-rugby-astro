// Copiado de Ordizia_Rugby/utils/sanitizeHtml.ts sin rejectLegacyCloudinaryAssets (L2 comprueba que no queda ninguna URL de Cloudinary).
import sanitizeHtml from 'sanitize-html';
import { safeWebUrl } from './safeUrls';

/** CMS article content is untrusted, including content written by administrators. */
export function sanitizeArticleHtml(html: string): string {
    return sanitizeHtml(html, {
        allowedTags: ['p', 'br', 'strong', 'em', 'blockquote', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
        allowedAttributes: { a: ['href', 'title', 'rel'], img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'], th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan'] },
        allowedSchemes: ['https', 'mailto', 'tel'],
        allowedSchemesByTag: { img: ['https'] },
        allowProtocolRelative: false,
        transformTags: {
            a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
            img: (_tagName, attributes) => ({
                tagName: 'img',
                attribs: { ...attributes, src: safeWebUrl(attributes.src) || '/assets/club-placeholder.svg', alt: attributes.alt || '', loading: 'lazy', decoding: 'async' },
            }),
        },
    });
}
