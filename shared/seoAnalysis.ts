// Análisis SEO y de legibilidad tipo Yoast (plan §5.1, L9), con semáforo verde (good), naranja (ok) o rojo (bad).
// Puro: sin DOM ni red. Lo usan el panel (semáforo del editor) y el Worker admin (avisos SEO del Escritorio).
// SEO: longitud del título y de la descripción; frase clave en el título, la descripción, el primer párrafo y los subtítulos;
// densidad; imágenes sin alt; enlaces internos y externos; longitud del texto.
// Legibilidad: longitud de frases y de párrafos en todos los idiomas; palabras de transición solo en ES.
export type Light = 'good' | 'ok' | 'bad';
export interface Check { id: string; status: Light; text: string }
export interface Assessment { score: Light; checks: Check[] }
export interface Analysis { seo: Assessment; readability: Assessment | null }
export interface AnalysisInput {
  lang: 'es' | 'eu' | 'en';
  title: string;          // <title> que saldrá en la web (el SEO o el de por defecto)
  description: string;    // metadescripción que saldrá en la web
  keyphrase: string;
  html?: string | null;   // cuerpo editable en HTML; null o ausente: la página no tiene texto propio en el panel
  siteUrl?: string;       // para contar como internos los enlaces absolutos a la propia web
}

/** Límites en caracteres (aproximan el ancho en píxeles que usa Google). */
export const TITLE_LENGTH = { min: 30, max: 60, hardMax: 70 } as const;
export const DESCRIPTION_LENGTH = { min: 120, max: 160 } as const;
export const MIN_WORDS = { good: 300, ok: 200 } as const;
const LONG_SENTENCE = 20;
const LONG_PARAGRAPH = { ok: 150, bad: 200 } as const;

const TRANSITIONS_ES = [
  'además', 'asimismo', 'también', 'igualmente', 'del mismo modo', 'por otro lado', 'por otra parte', 'sin embargo', 'no obstante',
  'aunque', 'pero', 'en cambio', 'a pesar de', 'con todo', 'por lo tanto', 'por tanto', 'por eso', 'por ello', 'así que', 'así pues',
  'en consecuencia', 'de modo que', 'de manera que', 'porque', 'ya que', 'puesto que', 'dado que', 'pues', 'en primer lugar',
  'en segundo lugar', 'primero', 'después', 'luego', 'antes', 'entonces', 'mientras', 'tras', 'a continuación', 'finalmente',
  'por último', 'al final', 'en resumen', 'en conclusión', 'en definitiva', 'es decir', 'o sea', 'por ejemplo', 'de hecho',
  'en efecto', 'incluso', 'sobre todo', 'es más', 'en general', 'concretamente', 'en cuanto a', 'respecto a',
];

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
  if (code[0] === '#') { const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)); return Number.isFinite(n) ? String.fromCodePoint(n) : match; }
  return ENTITIES[code.toLowerCase()] ?? match;
});
const plain = (html: string) => decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Palabras normalizadas (sin tildes ni mayúsculas). */
export const tokens = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
export const wordCount = (text: string) => tokens(text).length;

/** La frase clave aparece si están todas sus palabras, en cualquier orden (como Yoast). */
export function includesKeyphrase(text: string, keyphrase: string) {
  const wanted = tokens(keyphrase);
  if (!wanted.length) return false;
  const have = new Set(tokens(text));
  return wanted.every(word => have.has(word));
}
/** Veces que aparece la frase clave exacta (palabras seguidas). */
export function countKeyphrase(text: string, keyphrase: string) {
  const wanted = tokens(keyphrase); const words = tokens(text);
  if (!wanted.length) return 0;
  let count = 0;
  for (let i = 0; i + wanted.length <= words.length; i++) if (wanted.every((word, j) => words[i + j] === word)) { count++; i += wanted.length - 1; }
  return count;
}

const blocks = (html: string, tag: RegExp) => [...html.matchAll(tag)].map(match => plain(match[1])).filter(Boolean);
const sentencesOf = (text: string) => text.split(/[.!?…]+(?=\s|$)|[;:]\s/).map(part => part.trim()).filter(part => wordCount(part) > 0);

const POINTS: Record<Light, number> = { good: 1, ok: 0.5, bad: 0 };
/** Nota global: media de las comprobaciones (verde ≥ 0,75; naranja ≥ 0,5; si no, rojo). */
export function overall(checks: Check[]): Light {
  if (!checks.length) return 'ok';
  const average = checks.reduce((sum, check) => sum + POINTS[check.status], 0) / checks.length;
  return average >= 0.75 ? 'good' : average >= 0.5 ? 'ok' : 'bad';
}
const percent = (n: number) => `${Math.round(n * 10) / 10}`.replace('.', ',');

export function analyze(input: AnalysisInput): Analysis {
  const title = input.title.trim(); const description = input.description.trim(); const keyphrase = input.keyphrase.trim();
  const html = typeof input.html === 'string' ? input.html : null;
  const seo: Check[] = [];
  const add = (list: Check[], id: string, status: Light, text: string) => list.push({ id, status, text });

  // Título y descripción
  const t = title.length;
  if (!t) add(seo, 'title-length', 'bad', 'Falta el título SEO.');
  else if (t < TITLE_LENGTH.min) add(seo, 'title-length', 'ok', `El título es corto (${t} caracteres): aprovecha hasta ${TITLE_LENGTH.max}.`);
  else if (t <= TITLE_LENGTH.max) add(seo, 'title-length', 'good', `El título tiene una longitud adecuada (${t} caracteres).`);
  else if (t <= TITLE_LENGTH.hardMax) add(seo, 'title-length', 'ok', `El título es algo largo (${t} caracteres): Google puede cortarlo.`);
  else add(seo, 'title-length', 'bad', `El título es demasiado largo (${t} caracteres): déjalo en ${TITLE_LENGTH.max} o menos.`);
  const d = description.length;
  if (!d) add(seo, 'description-length', 'bad', 'Falta la metadescripción: Google elegirá un texto de la página.');
  else if (d < DESCRIPTION_LENGTH.min) add(seo, 'description-length', 'ok', `La metadescripción es corta (${d} caracteres): lo ideal es entre ${DESCRIPTION_LENGTH.min} y ${DESCRIPTION_LENGTH.max}.`);
  else if (d <= DESCRIPTION_LENGTH.max) add(seo, 'description-length', 'good', `La metadescripción tiene una longitud adecuada (${d} caracteres).`);
  else add(seo, 'description-length', 'ok', `La metadescripción es larga (${d} caracteres): Google la cortará hacia los ${DESCRIPTION_LENGTH.max}.`);

  // Cuerpo
  const text = html === null ? '' : plain(html);
  const words = wordCount(text);
  const paragraphs = html === null ? [] : blocks(html, /<p\b[^>]*>([\s\S]*?)<\/p>/gi);
  if (html !== null && !paragraphs.length && text) paragraphs.push(text);
  const headings = html === null ? [] : blocks(html, /<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/gi);

  // Frase clave
  if (!keyphrase) add(seo, 'keyphrase', 'bad', 'No has indicado una frase clave: escribe la búsqueda por la que quieres aparecer.');
  else {
    if (tokens(keyphrase).length > 4) add(seo, 'keyphrase-length', 'ok', 'La frase clave es larga: usa 4 palabras o menos.');
    add(seo, 'keyphrase-title', includesKeyphrase(title, keyphrase) ? 'good' : 'bad', includesKeyphrase(title, keyphrase) ? 'La frase clave aparece en el título SEO.' : 'Añade la frase clave al título SEO.');
    add(seo, 'keyphrase-description', includesKeyphrase(description, keyphrase) ? 'good' : 'bad', includesKeyphrase(description, keyphrase) ? 'La frase clave aparece en la metadescripción.' : 'Añade la frase clave a la metadescripción.');
    if (html !== null) {
      const first = paragraphs[0] ?? '';
      add(seo, 'keyphrase-intro', includesKeyphrase(first, keyphrase) ? 'good' : 'bad', includesKeyphrase(first, keyphrase) ? 'La frase clave aparece en el primer párrafo.' : 'Usa la frase clave en el primer párrafo.');
      if (headings.length) {
        const found = headings.some(heading => includesKeyphrase(heading, keyphrase));
        add(seo, 'keyphrase-subheadings', found ? 'good' : 'ok', found ? 'La frase clave aparece en algún subtítulo.' : 'Usa la frase clave en algún subtítulo.');
      }
      const count = countKeyphrase(text, keyphrase);
      const density = words ? count * tokens(keyphrase).length / words * 100 : 0;
      if (!count) add(seo, 'keyphrase-density', 'bad', 'La frase clave no aparece en el texto.');
      else if (density > 3) add(seo, 'keyphrase-density', 'bad', `La frase clave se repite demasiado (${count} veces, ${percent(density)} %): no pases del 3 %.`);
      else if (density < 0.5) add(seo, 'keyphrase-density', 'ok', `La frase clave aparece poco (${count} ${count === 1 ? 'vez' : 'veces'}, ${percent(density)} %): lo ideal es entre el 0,5 y el 3 %.`);
      else add(seo, 'keyphrase-density', 'good', `La frase clave aparece ${count} ${count === 1 ? 'vez' : 'veces'} (${percent(density)} %).`);
    }
  }

  if (html !== null) {
    // Imágenes y enlaces
    const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(match => /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[0]));
    const noAlt = images.filter(alt => !(alt?.[1] ?? alt?.[2] ?? '').trim()).length;
    if (!images.length) add(seo, 'images', 'ok', 'El texto no tiene imágenes.');
    else if (noAlt) add(seo, 'images', 'bad', `${noAlt} de ${images.length} ${images.length === 1 ? 'imagen no tiene' : 'imágenes no tienen'} texto alternativo.`);
    else add(seo, 'images', 'good', 'Todas las imágenes tienen texto alternativo.');
    const site = (input.siteUrl ?? '').replace(/\/+$/, '');
    const links = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"]*)"/gi)].map(match => decode(match[1]).trim());
    const internal = links.filter(link => (link.startsWith('/') && !link.startsWith('//')) || (site && (link === site || link.startsWith(`${site}/`)))).length;
    const external = links.filter(link => /^https?:\/\//i.test(link) && !(site && (link === site || link.startsWith(`${site}/`)))).length;
    add(seo, 'internal-links', internal ? 'good' : 'ok', internal ? `Hay ${internal} ${internal === 1 ? 'enlace' : 'enlaces'} a otras páginas de la web.` : 'Añade algún enlace a otra página de la web.');
    add(seo, 'external-links', external ? 'good' : 'ok', external ? `Hay ${external} ${external === 1 ? 'enlace' : 'enlaces'} a otras webs.` : 'Añade algún enlace a otra web de referencia.');
    // Longitud del texto
    if (words >= MIN_WORDS.good) add(seo, 'text-length', 'good', `El texto tiene ${words} palabras.`);
    else if (words >= MIN_WORDS.ok) add(seo, 'text-length', 'ok', `El texto tiene ${words} palabras: lo recomendable son ${MIN_WORDS.good} o más.`);
    else add(seo, 'text-length', 'bad', `El texto es corto (${words} palabras): escribe al menos ${MIN_WORDS.good}.`);
  }

  // Legibilidad
  let readability: Assessment | null = null;
  if (html !== null && words) {
    const checks: Check[] = [];
    const sentences = paragraphs.flatMap(sentencesOf);
    const long = sentences.filter(sentence => wordCount(sentence) > LONG_SENTENCE).length;
    const longShare = sentences.length ? long / sentences.length * 100 : 0;
    add(checks, 'sentence-length', longShare <= 25 ? 'good' : longShare <= 35 ? 'ok' : 'bad',
      longShare <= 25 ? 'Las frases tienen una longitud cómoda.' : `El ${Math.round(longShare)} % de las frases tiene más de ${LONG_SENTENCE} palabras: acórtalas (máximo recomendable, 25 %).`);
    const longest = Math.max(0, ...paragraphs.map(wordCount));
    add(checks, 'paragraph-length', longest > LONG_PARAGRAPH.bad ? 'bad' : longest > LONG_PARAGRAPH.ok ? 'ok' : 'good',
      longest > LONG_PARAGRAPH.ok ? `Hay párrafos muy largos (hasta ${longest} palabras): divídelos en párrafos de menos de ${LONG_PARAGRAPH.ok}.` : 'Los párrafos tienen una longitud adecuada.');
    if (input.lang === 'es' && sentences.length) {
      const folded = TRANSITIONS_ES.map(word => tokens(word));
      const withTransition = sentences.filter(sentence => { const words = tokens(sentence); return folded.some(phrase => words.some((_, i) => phrase.every((word, j) => words[i + j] === word))); }).length;
      const share = withTransition / sentences.length * 100;
      add(checks, 'transitions', share >= 30 ? 'good' : share >= 20 ? 'ok' : 'bad',
        share >= 30 ? `El ${Math.round(share)} % de las frases usa palabras de transición.` : `Solo el ${Math.round(share)} % de las frases usa palabras de transición («además», «sin embargo», «por eso»…): lo ideal es el 30 % o más.`);
    }
    readability = { score: overall(checks), checks };
  }
  return { seo: { score: overall(seo), checks: seo }, readability };
}
