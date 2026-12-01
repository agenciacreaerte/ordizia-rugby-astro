# Traducciones pendientes de revisión por el club

Todo lo de esta lista se tradujo automáticamente (fases L4 y L10) y **nadie del club lo ha revisado todavía**. El euskera se escribió en batua; los nombres propios (personas, equipos, lugares, el lema «Bakarrik gutxi, elkarrekin dena») no se traducen.

Cómo corregir:

- **Contenido de D1** (noticias, portada, ajustes): desde el panel, como cualquier otro cambio. Las noticias guardan una revisión con el autor `traduccion-automatica@local`, así que se puede volver a la versión anterior desde «Revisiones». Las traducciones también están en `scripts/translations-l10.mjs`, y `node scripts/apply-translations.mjs` las vuelve a aplicar (por ejemplo, en la D1 remota después de importar en C1).
- **Textos fijos de la web**: en el código, en los archivos que se indican abajo (llamadas `l10n(lang, es, eu, en)` u objetos `copy` por idioma).

## 1. Contenido de D1 (L10)

### Noticias

| Id | Qué se tradujo | Desde |
|---|---|---|
| 7 | Título ES («HAZTE SOCIO 2025/26»; antes estaba el del euskera, «EGIN BAZKIDE») | euskera |
| 8 | Título, resumen y contenido en ES y EN | euskera |
| 9 | Título, resumen y contenido en ES y EN | euskera |
| 10 | Título, resumen y contenido en ES y EN | euskera |
| 11 | Título, resumen y contenido en ES y EN | euskera |
| 12 | Título, resumen y contenido en ES y EN | euskera |
| 13 | Título y contenido en ES y EN (no tiene resumen en ningún idioma) | euskera |
| 14 | Título, resumen y contenido en ES y EN | euskera |
| 15 | Título, resumen y contenido en ES y EN | euskera |
| 16 | Título, resumen y contenido en ES y EN | euskera |
| 18 | Título, resumen y contenido en ES y EN (antes eran copia literal del euskera) | euskera |
| 20 | Título, resumen y contenido en EN | español |

Puntos a revisar:

- 9: «Teixoneran» se tradujo como «en La Teixonera» (campo del Barça Rugby).
- 10: el euskera dice «Union Esportiva Santboiana»; en ES y EN se escribió el nombre oficial, «Unió Esportiva Santboiana».
- 15: «Ongi etorri Ordizira» (errata) se tradujo como «bienvenido a Ordizia»; «Frantzisko» se dejó como «Francisco».
- 16: «Barrena Jauregiko Areto Nagusia» se tradujo como «Salón Principal del Palacio Barrena» / «Main Hall of the Barrena Palace».
- 13: sigue sin resumen en ningún idioma, así que la web usa la descripción general de Noticias.
- Las 7 primeras noticias (1–7) ya tenían ES y EN. No se han tocado, salvo el título ES de la 7.

### Portada (tabla `hero`)

El ES y el EN eran una copia del euskera.

| Campo | ES | EN |
|---|---|---|
| Temporada | Temporada 26-27 | 26-27 Season |
| Título | Solos somos pocos, / juntos lo somos todo | Alone we are few, / together we are everything |
| Descripción | Más de cinco décadas cultivando historia, compromiso y pasión por el rugby. Sumérgete en un mar rojo y azul. Te esperamos en Altamira. Ordizia Rugby Elkartea. El orgullo de Goierri. | More than five decades of history, commitment and passion for rugby. Dive into a sea of red and blue. We're waiting for you at Altamira. Ordizia Rugby Elkartea. The pride of Goierri. |

El título traduce el lema del club. Si se prefiere dejar el lema en euskera también en ES y EN, basta con poner el texto en euskera en el panel.

### Ajustes

- `site_description_default` (descripción de la portada en la raíz, ES): estaba en euskera. Ahora dice «Promoviendo los valores del rugby desde 1973. Pasión, respeto, integridad y trabajo en equipo en el corazón de Goierri.», el mismo texto que la descripción ES del pie. `npm run db:verify` acepta el valor del volcado o esta traducción.

### Sin cambios

- `pages_content`: historia, estadio y pie ya tenían los tres idiomas. Los campos vacíos (contacto, socios, `milestone*`, `howToGet`) usan los textos de `shared/translations.ts`.
- La galería no tiene categorías ni fotos, y la biblioteca no tiene ningún alt guardado.

## 2. Textos fijos de la web (código, L10)

Traducciones EU y EN:

| Archivo | Textos |
|---|---|
| `web/src/components/legal/Privacy.astro` | Política de privacidad completa (apartados 1–6) |
| `web/src/components/legal/LegalNotice.astro` | Aviso legal completo (apartados 1–4) |
| `web/src/components/legal/Cookies.astro` | Política de cookies completa y el botón «Cambiar preferencias de analítica» |
| `web/src/components/legal/Bylaws.astro` | Párrafo de los estatutos vigentes y «Descarga no disponible» |
| `web/src/components/Membership.astro` | Otras formas de alta (CaixaBank, WhatsApp, Bar Altamira, días de partido), documentación necesaria y confirmación de pago |
| `web/src/components/Header.astro` | aria-label: «Ordizia Rugby, inicio», «Navegación principal», «Navegación móvil», «Abrir/Cerrar menú» |
| `web/src/layouts/BaseLayout.astro` | «Saltar al contenido» y el alt de la imagen para redes (logotipo) |
| `web/src/components/LeagueWidget.astro` | Pestañas «Clasificación» y «Resultados», títulos del iframe, «Cargando datos…», aviso sin tabla y enlace a la federación |
| `web/src/components/InstagramFeed.astro` | «Síguenos en», «Ver publicación en Instagram», título del iframe y mensaje sin publicaciones |
| `web/src/components/VideoBanner.astro` | aria-label, alt y etiqueta del vídeo promocional |
| `web/src/components/Stadium.astro` | Alt de la foto, título del mapa, «Barrio Altamira», «Sint.» (EN «Synthetic») y «Tribuna + Pista» |
| `web/src/components/History.astro` | Alt de la foto e «Internacional» |
| `web/src/components/Contact.astro` | «Teléfono» |
| `web/src/components/Photos.astro` | «Ampliar…», «Esta categoría no tiene fotos todavía», «Foto ampliada» y «Cerrar foto» |
| `web/src/components/Footer.astro` | «Red social del club» y «Teléfono pendiente de confirmar» |
| `web/src/components/Sponsors.astro` | «No hay patrocinadores visibles actualmente» |
| `web/src/components/Hero.astro` | «RIVAL» (cuando no hay rival en los ajustes) |
| `web/src/components/Analytics.astro` | Aviso de Google Analytics (hoy no se muestra, porque no hay ID) |
| `web/src/pages/404.astro` | Línea en euskera y otra en inglés con enlace a su portada (la 404 es única para toda la web) |

Los textos legales (privacidad, aviso legal y cookies) conviene que los revise quien lleve la parte legal del club. Además, el apartado 6 de privacidad ya estaba pendiente de revisión desde L6.

## 3. Traducciones anteriores todavía sin revisar (L4)

- **`shared/seo.ts`**: título y descripción de las 13 páginas en EU y EN (`<title>`, meta descripción, og:title/og:description). Se usan en todas las páginas de `/eu` y `/en` que no tienen SEO propio en el panel.
- **`shared/translations.ts`**: menús, botones y textos de las secciones en EU y EN.
- **`shared/formMessages.ts`**: mensajes de los formularios en EU y EN.
- **Textos `l10n()` de L4** en `NewsList`, `NewsDetail`, `Photos`, `Hero`, `LiveMatch` y el título de Patrocinadores.
