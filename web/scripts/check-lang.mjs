// L10: comprueba que en web/dist/eu y web/dist/en no queda texto en español (uso: node scripts/check-lang.mjs [--report]).
// Mira el texto visible, los atributos que se leen o se oyen (alt, aria-label, title, placeholder, data-title, data-sending, data-idle)
// y los metadatos (<title>, description, og:*, twitter:*). Dos pruebas:
// 1. Marcas del español: palabras funcionales que no existen en euskera ni en inglés (el, la, los, que, para, con…), letras
//    acentuadas, ñ, ¿ ¡ y la terminación -ción/-ciones.
// 2. Frases idénticas a las de la versión ES (raíz) de la misma página, de 4 palabras o más: texto sin traducir.
// Excepciones: nombres propios y frases de ALLOW (equipos, lugares, organismos, personas y el lema del club), en cualquier idioma y
// también con sufijos del euskera (Fernándezen, Las Terrazasen…). En la prueba 2 solo cuentan las palabras de 3 letras o más
// (las cifras y códigos como el IBAN o los marcadores no son texto sin traducir).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(import.meta.dirname, '..', 'dist');
const report = process.argv.includes('--report');

/** Nombres propios y textos que se quedan igual en los tres idiomas (se quitan antes de buscar marcas del español). */
export const ALLOW = [
  // Club, lugares e instituciones
  'Ordizia Rugby Elkartea', 'Ordizia Rugby', 'AMPO Ordizia', 'Altamira Estadioa', 'Altamira', 'Goierri', 'Gipuzkoa', 'Barrio Altamira', 'Majori',
  'Bakarrik gutxi, elkarrekin dena', // lema del club, en euskera en los tres idiomas
  'División de Honor', 'Copa del Rey', 'Liga Iberdrola', 'Federación Española de Rugby', 'Federación Vasca de Rugby',
  // Rivales y competiciones (nombres oficiales)
  'El Salvador', 'Complutense Cisneros', 'Silicius Alcobendas', 'Alcobendas', 'Sanitas Alcobendas', 'Universidad de Valladolid',
  'Teixonera', 'Teixoneran', 'VRAC', 'VRACi', 'Getxo', 'Hernani', 'Burgos', 'Sevilla', 'La Vila', 'Les Abelles',
  'Real Ciencias', 'Ciencias', 'Aparejadores', 'UBU Colina Clinic', 'Colina Clinic', 'Recoletas', 'Pozuelo', 'Cisneros',
  'Club Rugby El Salvador', 'CR El Salvador', 'Barça Rugbi', 'Gernika', 'Bizkaia', 'Sant Cugat', 'Valencia', 'Madrid', 'Valladolid',
  'Inversus Liceo Francés', 'Liceo Francés', 'La Única Rugby Taldea', 'La Única', 'La Teixonera', 'Las Terrazas', 'Unió Esportiva Santboiana',
  'Cajasol Real Ciencias', 'VRAC Quesos Entrepinares', 'Quesos Entrepinares', 'CRC Pozuelo',
  // Personas citadas en las noticias
  'Simone Ragusi', 'José', 'Iñaki', 'Ibón', 'Ander', 'Peña', 'Muñoz', 'Martín', 'Ramón', 'Nicolás', 'Jesús', 'Joaquín',
  'Gutiérrez', 'Nuñez', 'Núñez', 'Araña', 'Adrián', 'Fernández', 'Fluxá', 'Beñat', 'López', 'Ibáñez',
  // Marcas y patrocinadores
  'Macron', 'Biarritz Olympique', 'Biarritz', 'Instagram', 'Facebook', 'Twitter', 'LinkedIn', 'YouTube', 'la rubia',
];
const MARKERS = new Set(('el la los las del al lo le les se su sus que para con por una unos unas este esta estos estas ese esa esos esas ' +
  'nuestro nuestra nuestros nuestras pero como cuando donde también todavía aquí sobre entre desde hasta hay ha han está están fue ya muy ' +
  'y de mi tu').split(' '));
const SPANISH_CHARS = /[áéíóúñ¿¡]|ción\b|ciones\b/i;

const unescape = value => value.replace(/&(nbsp|amp|lt|gt|quot|#39|#x27|#(\d+));/g, (_, code, number) => number ? String.fromCodePoint(Number(number)) : ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[code]);
const ATTRIBUTES = /\s(?:alt|aria-label|title|placeholder|data-title|data-sending|data-idle)="([^"]*)"/g;
const META = /<meta (?:name|property)="(?:description|og:[a-z:_]+|twitter:[a-z:]+)" content="([^"]*)"/g;

/** Fragmentos de texto legibles de un HTML: nodos de texto, atributos y metadatos. Sin scripts, estilos, SVG ni JSON-LD. */
export function segments(html) {
  const out = [];
  const head = html.match(/<title>([^<]*)<\/title>/); if (head) out.push(head[1]);
  for (const match of html.matchAll(META)) if (!/^https?:\/\//.test(match[1]) && !/^[a-z]{2}_[A-Z]{2}$/.test(match[1]) && !/^(website|article|summary_large_image)$/.test(match[1])) out.push(match[1]);
  const body = html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ');
  for (const match of body.matchAll(ATTRIBUTES)) out.push(match[1]);
  for (const piece of body.replace(/<[^>]+>/g, '\n').split('\n')) out.push(piece);
  return out.map(text => unescape(text).replace(/\s+/g, ' ').trim()).filter(text => /\p{L}/u.test(text));
}

const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const allowRe = new RegExp(`(?<![\\p{L}])(?:${[...ALLOW].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})`, 'giu'); // sin límite final: admite sufijos
const words = text => text.replace(allowRe, ' ').replace(/\S+@\S+|https?:\/\/\S+|(?:^|\s)\/\S+/g, ' ').match(/\p{L}{3,}/gu) ?? [];
/** Palabras que delatan español en un fragmento, sin contar los nombres propios permitidos. */
export function spanishMarks(text) {
  const clean = text.replace(allowRe, ' ').replace(/\S+@\S+|https?:\/\/\S+/g, ' ');
  const words = clean.match(/[\p{L}]+/gu) ?? [];
  return [...new Set(words.filter(word => MARKERS.has(word.toLowerCase()) || SPANISH_CHARS.test(word)))];
}

const htmlFiles = dir => existsSync(dir) ? readdirSync(dir).flatMap(name => { const full = join(dir, name); return statSync(full).isDirectory() ? htmlFiles(full) : name.endsWith('.html') ? [full] : []; }) : [];
const rootTwin = (file, lang) => { const twin = file.replace(join(dist, lang), dist); return existsSync(twin) ? twin : null; };

function main() {
const findings = [];
for (const lang of ['eu', 'en']) {
  for (const file of htmlFiles(join(dist, lang))) {
    const own = segments(readFileSync(file, 'utf8'));
    const twin = rootTwin(file, lang);
    const spanish = new Set(twin ? segments(readFileSync(twin, 'utf8')).filter(text => words(text).length >= 4) : []);
    const page = `/${relative(dist, file).replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '')}`;
    for (const text of new Set(own)) {
      const marks = spanishMarks(text);
      if (marks.length || spanish.has(text)) findings.push({ page, text: text.length > 140 ? `${text.slice(0, 140)}…` : text, why: marks.length ? marks.join(', ') : 'igual que en ES' });
    }
  }
}

if (findings.length) {
  const byText = new Map();
  for (const item of findings) { const key = `${item.text}\u0000${item.why}`; byText.set(key, [...(byText.get(key) ?? []), item.page]); }
  const lines = [...byText].map(([key, pages]) => { const [text, why] = key.split('\u0000'); return `«${text}» [${why}] en ${pages.length} página(s): ${pages.slice(0, 3).join(' ')}${pages.length > 3 ? '…' : ''}`; });
  console[report ? 'log' : 'error'](`check-lang: ${byText.size} textos con español en /eu o /en\n- ${lines.join('\n- ')}`);
  if (!report) process.exit(1);
} else console.log(`check-lang OK: ${['eu', 'en'].map(lang => `/${lang} ${htmlFiles(join(dist, lang)).length} HTML`).join(', ')} sin texto en español (salvo nombres propios de la lista blanca).`);
}

// Solo al ejecutarlo (node scripts/check-lang.mjs); los tests importan segments y spanishMarks.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
