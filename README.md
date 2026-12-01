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

## Panel de administración (L5)

```
npm run dev:api         # 8787: /api/export y /media para publish:local
npm run dev:admin       # 8788: panel (modo de desarrollo de Access: ACCESS_DEV_EMAIL en admin/.dev.vars)
npm run publish:local   # fetch-content + build de web (con check-dist) + astro preview
```

SPA React en `admin/app/` con enrutado por hash (`#/noticias`) y una sección por archivo en `sections/`: Inicio, Noticias, Páginas, Galería, Instagram, Patrocinadores y Config. Piezas compartidas: `adminApi.ts`, `ImageUpload.tsx`, `LanguageTabs.tsx`, `useUnsavedGuard.ts`, `useTask.ts` y `RichTextEditor.tsx` (copiado del proyecto actual; solo cambian los imports: iconos SVG en línea de `icons.tsx` en vez de `lucide-react`). Sin login, usuarios, SMTP ni traducción automática. Las versiones de tiptap se fijan a 3.31.3 con `overrides` en el `package.json` raíz.

Worker `admin` (todo pasa por `requireAccess`; los métodos distintos de GET exigen además `Origin` igual al del panel):
- `/api/admin/content/:table`: lectura y escritura con la validación de `checkedRow` y las tablas y campos de `shared/contentContract.ts`. Cada escritura incrementa `content_revision` en el mismo `batch` (un PATCH/DELETE que no encuentra la fila no la incrementa).
- `POST /api/admin/media/:bucket`: firmas MIME, 10 MB imágenes y 50 MB vídeo; devuelve `/media/...` relativa. `GET /media/*` reutiliza `readMedia` de `api`.
- `GET /api/admin/status` y `POST /api/admin/publish`: «Hay cambios sin publicar» si `content_revision` supera la última revisión de `publications`. Con `PUBLISH_MODE=local` (en `wrangler.jsonc`) Publicar solo registra la fila con `target='local'` y muestra `npm run publish:local`. El modo `github` (`workflow_dispatch` de `publish.yml` con `GITHUB_REPO` y `GITHUB_TOKEN`) está escrito pero desactivado hasta C1.

Recorrido verificado (capturas en `docs/capturas-l5/`): noticia nueva con imagen en ES/EU → «cambios sin publicar» → Publicar → `publish:local` → `/noticias/21` y `/eu/noticias/21` en la web local; la imagen servida tiene el mismo SHA-256 que el archivo original. Después se borró la noticia y se restauró la D1 (`db:verify` OK).
