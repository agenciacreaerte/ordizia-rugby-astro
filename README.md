# Ordizia Rugby — web estática (Astro) + Workers

Monorepo con npm workspaces: `web` (Astro estático), `api` (Worker `ordizia-api`), `admin` (Worker `ordizia-admin` + panel React) y `shared/`. Plan: `../PLAN_MIGRACION_ASTRO.md`.

## Local (sin cuenta de Cloudflare)

```
npm install
cp admin/.dev.vars.example admin/.dev.vars
npm run db:local        # aplica migrations/ a la D1 local (.wrangler/state)
npm run dev:api         # http://127.0.0.1:8787/api/live
npm run dev:admin       # http://127.0.0.1:8788 (compila el panel y arranca el Worker)
npm run dev:web         # astro dev
npm test                # vitest
npm run build           # typecheck + web/dist + admin/dist
```

Los dos Workers comparten la D1 y el R2 locales (`--persist-to .wrangler/state`). El modo de desarrollo de Access (`ACCESS_DEV_EMAIL`) solo funciona con `ENVIRONMENT=local` y host `localhost`/`127.0.0.1`.

## Web pública estática (L3)

```
npm run dev:api         # en otra terminal
npm run content         # GET /api/export → web/.content/content.json y medios → web/public/media/ (bloquea si no hay noticias)
npm run build -w web    # astro build → web/dist + scripts/check-dist.mjs
```

`check-dist` comprueba que las 13 rutas públicas y cada noticia tienen un solo `<h1>`, canonical sin barra final y JSON-LD válido; también `404.html` (noindex), que `sitemap.xml` está completo, que no hay scripts en línea (la CSP de Plesk es `script-src 'self'`) y que no hay enlaces internos rotos. Los formularios validan en el navegador, pero el envío se conecta en L6. El directo toma la URL del build y el sondeo llega en L7. Capturas comparativas: `docs/capturas-l3/`.

## Idiomas (L4)

El español sigue en la raíz con las URLs actuales; `src/pages/[lang]/` genera `/eu/...` y `/en/...` para las 13 páginas (textos de `shared/translations.ts`, metadatos de `shared/seo.ts` en 3 idiomas). Una noticia solo tiene `/eu/noticias/<id>` o `/en/noticias/<id>` si tiene título y contenido en ese idioma; un campo ES/EN que copia literalmente el euskera no cuenta. En la raíz se mantiene el respaldo es → eu → en, con `<html lang>` e `inLanguage` del idioma real del texto. Cada página lleva canonical propio y `hreflang` (es/eu/en/`x-default` → raíz) solo entre las versiones existentes; el selector de idioma enlaza a la versión equivalente o, si no existe, a la portada de ese idioma (sin JavaScript). `check-dist` valida lang, canonical, hreflang recíproco, que no haya noticias EU/EN sin traducir y el sitemap. Capturas: `docs/capturas-l4/`.

## Importar el contenido de Supabase (local)

```
npm run db:import       # prepara .import/content.sql, aplica migraciones, importa en la D1 local y sube los objetos al R2 local
npm run db:verify       # recuentos, ajustes, 0 URLs antiguas y SHA-256 de cada objeto servido por /media (arranca api si hace falta)
```

Entrada: la carpeta `prepared` del volcado (`content.sql`, `expected-rows.json`, `manifest.json`, `objects/`), por defecto `../Ordizia_Rugby/artifacts/migration/prepared`; se cambia con `ORDIZIA_PREPARED=<carpeta>`. Los datos no se copian al repo (`.import/` está en `.gitignore`).

`scripts/prepare-import.mjs [content.sql] [salida]` reescribe `https://ordizia-api.jbaezfe.workers.dev/media/` a `/media/`, conserva los IDs de las noticias y descarta `profiles`, `operational.sql` y las 4 claves `hero_*` de `app_settings` (no están en `PUBLIC_SETTING_KEYS`, son de la temporada 25-26 y la portada lee la tabla `hero`). `GET /media/<bucket>/<clave>` del Worker `api` sirve R2 con ETag, Range y HEAD.
