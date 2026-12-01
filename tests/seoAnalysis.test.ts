import { describe, expect, it } from 'vitest';
import { analyze, countKeyphrase, includesKeyphrase, overall, type Check } from '../shared/seoAnalysis';

const SITE = 'https://ordiziarugby.eus';
const status = (checks: Check[], id: string) => checks.find(check => check.id === id)?.status;
// Frases cortas con palabras de transición; la frase clave «rugby Ordizia» aparece en el primer párrafo y en un subtítulo.
const sentence = (i: number) => [
  'Además, el equipo entrena cada martes y jueves en Altamira.',
  'Por eso, la cantera crece temporada tras temporada.',
  'El club organiza torneos para todas las edades.',
  'Sin embargo, todavía faltan voluntarios para los partidos.',
][i % 4];
const paragraph = (from: number, n = 8) => `<p>${Array.from({ length: n }, (_, i) => sentence(from + i)).join(' ')}</p>`;
const goodHtml = [
  '<p>El rugby Ordizia vuelve a Altamira con ilusión. Además, la afición llena la grada cada domingo.</p>',
  paragraph(0), '<h2>La cantera del rugby Ordizia</h2>', paragraph(1),
  '<p><img src="/media/news-images/a.jpg" alt="Jugadores en Altamira"> Consulta el <a href="/noticias">archivo de noticias</a> y la <a href="https://www.ferugby.es/">federación</a>.</p>',
  paragraph(2), paragraph(3), '<p>Por último, el rugby Ordizia agradece el apoyo de los socios.</p>', paragraph(0),
].join('');

describe('frase clave', () => {
  it('se encuentra sin tildes ni mayúsculas y en cualquier orden', () => {
    expect(includesKeyphrase('El Rugby de ORDIZIA gana', 'ordizia rugby')).toBe(true);
    expect(includesKeyphrase('Rugby en Beasain', 'rugby ordizia')).toBe(false);
    expect(includesKeyphrase('Estadio de Altamira', 'estádio')).toBe(true);
  });
  it('cuenta solo la frase exacta', () => {
    expect(countKeyphrase('Rugby Ordizia, rugby Beasain, Ordizia rugby ordizia', 'rugby ordizia')).toBe(2);
    expect(countKeyphrase('lo que sea', '')).toBe(0);
  });
});

describe('semáforo SEO', () => {
  it('verde: todo en orden', () => {
    const result = analyze({
      lang: 'es', siteUrl: SITE, keyphrase: 'rugby Ordizia',
      title: 'Rugby Ordizia: la cantera crece en Altamira', // 43
      description: 'El rugby Ordizia vuelve a Altamira con su cantera: entrenamientos, torneos para todas las edades y la llamada a nuevos voluntarios del club.',
      html: goodHtml,
    });
    expect(result.seo.checks.filter(check => check.status !== 'good')).toEqual([]);
    expect(result.seo.score).toBe('good');
    expect(result.readability?.score).toBe('good');
    expect(status(result.readability!.checks, 'transitions')).toBe('good');
  });

  it('naranja: título largo, descripción corta y sin la frase clave en la descripción', () => {
    const result = analyze({
      lang: 'es', keyphrase: 'estadio Altamira',
      title: 'Estadio de Altamira: instalaciones, ubicación y cómo llegar al campo', // 68
      description: 'Conoce el campo del club, sus instalaciones y cómo llegar desde Ordizia.',
    });
    expect(status(result.seo.checks, 'title-length')).toBe('ok');
    expect(status(result.seo.checks, 'description-length')).toBe('ok');
    expect(status(result.seo.checks, 'keyphrase-title')).toBe('good');
    expect(status(result.seo.checks, 'keyphrase-description')).toBe('bad');
    expect(result.seo.score).toBe('ok');
    expect(result.readability).toBeNull(); // página sin texto editable: sin legibilidad
  });

  it('rojo: sin título, sin descripción, sin frase clave y texto corto', () => {
    const result = analyze({ lang: 'eu', title: '', description: '', keyphrase: '', html: '<p>Kaixo denoi.</p>' });
    expect(status(result.seo.checks, 'title-length')).toBe('bad');
    expect(status(result.seo.checks, 'description-length')).toBe('bad');
    expect(status(result.seo.checks, 'keyphrase')).toBe('bad');
    expect(status(result.seo.checks, 'text-length')).toBe('bad');
    expect(result.seo.score).toBe('bad');
  });

  it('rojo en densidad cuando la frase clave se repite demasiado, y en imágenes sin alt', () => {
    const html = `<p>${'rugby ordizia '.repeat(20)}</p><img src="/a.jpg"><img src="/b.jpg" alt="  ">`;
    const result = analyze({ lang: 'en', title: 'Rugby Ordizia', description: 'Rugby Ordizia', keyphrase: 'rugby ordizia', html });
    expect(status(result.seo.checks, 'keyphrase-density')).toBe('bad');
    expect(result.seo.checks.find(check => check.id === 'images')).toMatchObject({ status: 'bad', text: '2 de 2 imágenes no tienen texto alternativo.' });
  });

  it('cuenta los enlaces absolutos a la propia web como internos', () => {
    const result = analyze({ lang: 'es', title: 'x', description: 'y', keyphrase: '', siteUrl: SITE, html: `<p><a href="${SITE}/historia">Historia</a></p>` });
    expect(status(result.seo.checks, 'internal-links')).toBe('good');
    expect(status(result.seo.checks, 'external-links')).toBe('ok');
  });
});

describe('legibilidad', () => {
  const long = 'El club de rugby de Ordizia celebra este fin de semana una jornada de puertas abiertas en el estadio de Altamira para todas las familias de Goierri';
  it('rojo con frases y párrafos demasiado largos y sin palabras de transición (ES)', () => {
    const result = analyze({ lang: 'es', title: 't', description: 'd', keyphrase: '', html: `<p>${Array(9).fill(long).join('. ')}.</p>` });
    expect(status(result.readability!.checks, 'sentence-length')).toBe('bad');
    expect(status(result.readability!.checks, 'paragraph-length')).toBe('bad');
    expect(status(result.readability!.checks, 'transitions')).toBe('bad');
    expect(result.readability!.score).toBe('bad');
  });
  it('en EU y EN solo hace las comprobaciones genéricas', () => {
    const result = analyze({ lang: 'en', title: 't', description: 'd', keyphrase: '', html: '<p>Short sentence. Another one.</p>' });
    expect(result.readability!.checks.map(check => check.id)).toEqual(['sentence-length', 'paragraph-length']);
    expect(result.readability!.score).toBe('good');
  });
});

describe('nota global', () => {
  it('es la media de las comprobaciones', () => {
    const make = (...states: Check['status'][]) => states.map((status, i) => ({ id: String(i), status, text: '' }));
    expect(overall(make('good', 'good', 'good', 'ok'))).toBe('good');
    expect(overall(make('good', 'bad'))).toBe('ok');
    expect(overall(make('ok', 'bad', 'bad'))).toBe('bad');
  });
});
