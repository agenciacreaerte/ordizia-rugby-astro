// Copiado de Ordizia_Rugby/utils/localizedText.ts (Language definido aquí en vez de types.ts).
export type Language = 'es' | 'eu' | 'en';

/** Read CMS translations without rewriting the language of the stored content. */
export function localizedText(value: unknown, language: Language): string {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
    const translations = value as Record<string, unknown>;
    for (const key of [language, 'es', 'eu', 'en']) {
        const text = translations[key];
        if (typeof text === 'string' && text.trim()) return text;
    }
    return '';
}
