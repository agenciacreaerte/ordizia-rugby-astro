// L10: detector de texto en español de web/scripts/check-lang.mjs (lo usa el build en /eu y /en).
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { segments, spanishMarks } from '../web/scripts/check-lang.mjs';

describe('check-lang', () => {
  it('detecta frases en español', () => {
    expect(spanishMarks('Esta categoría no tiene fotos todavía.')).toEqual(expect.arrayContaining(['Esta', 'categoría', 'todavía']));
    expect(spanishMarks('Saltar al contenido')).toEqual(['al']);
    expect(spanishMarks('Navegación principal')).toEqual(['Navegación']);
  });
  it('no marca el euskera ni el inglés', () => {
    expect(spanishMarks('Kategoria honek ez du argazkirik oraindik.')).toEqual([]);
    expect(spanishMarks('This category has no photos yet.')).toEqual([]);
  });
  it('admite los nombres propios de la lista blanca, también con sufijos del euskera', () => {
    expect(spanishMarks('AMPO Ordiziak garaipen epikoa lortu du El Salvadorren aurka')).toEqual([]);
    expect(spanishMarks('Adrián Fernándezen berdinketa, Las Terrazasen')).toEqual([]);
    expect(spanishMarks('Copa del Rey')).toEqual([]);
  });
  it('lee el texto visible, los atributos y los metadatos, sin scripts ni JSON-LD', () => {
    const html = '<html><head><title>Titulua</title><meta name="description" content="Deskribapena"><script type="application/ld+json">{"a":"el texto"}</script></head>'
      + '<body><img src="/a.jpg" alt="Ampliar foto"><p>Kaixo <strong>mundua</strong></p><script>const x = "para";</script></body></html>';
    expect(segments(html)).toEqual(['Titulua', 'Deskribapena', 'Ampliar foto', 'Kaixo', 'mundua']);
  });
});
