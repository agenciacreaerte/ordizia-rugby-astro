# Ordizia Rugby — web estática (Astro) + Workers

Monorepo con npm workspaces: `web` (Astro estático), `api` (Worker `ordizia-api`), `admin` (Worker `ordizia-admin` + panel React) y `shared/`. Plan: `../PLAN_MIGRACION_ASTRO.md`.

## Local (sin cuenta de Cloudflare)

```
npm install
cp admin/.dev.vars.example admin/.dev.vars
cp api/.dev.vars.example api/.dev.vars   # pon un FORM_HMAC_SECRET aleatorio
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

`check-dist` comprueba que las 13 rutas públicas y cada noticia tienen un solo `<h1>`, canonical sin barra final y JSON-LD válido; también `404.html` (noindex), que `sitemap.xml` está completo, que no hay scripts en línea (la CSP de Plesk es `script-src 'self'`) y que no hay enlaces internos rotos. El directo parte de la URL del build y la actualiza por sondeo (L7). Capturas comparativas: `docs/capturas-l3/`.

## Idiomas (L4)

El español sigue en la raíz con las URLs actuales; `src/pages/[lang]/` genera `/eu/...` y `/en/...` para las 13 páginas (textos de `shared/translations.ts`, metadatos de `shared/seo.ts` en 3 idiomas). Una noticia solo tiene `/eu/noticias/<id>` o `/en/noticias/<id>` si tiene título y contenido en ese idioma; un campo ES/EN que copia literalmente el euskera no cuenta. En la raíz se mantiene el respaldo es → eu → en, con `<html lang>` e `inLanguage` del idioma real del texto. Cada página lleva canonical propio y `hreflang` (es/eu/en/`x-default` → raíz) solo entre las versiones existentes; el selector de idioma enlaza a la versión equivalente o, si no existe, a la portada de ese idioma (sin JavaScript). `check-dist` valida lang, canonical, hreflang recíproco, que no haya noticias EU/EN sin traducir y el sitemap. Capturas: `docs/capturas-l4/`.

## Importar el contenido de Supabase (local)

```
npm run db:import       # prepara .import/content.sql, aplica migraciones, importa en la D1 local, sube los objetos al R2 local y los da de alta en media
npm run db:verify       # recuentos, ajustes, 0 URLs antiguas, una fila de media por objeto y SHA-256 de cada objeto servido por /media (arranca api si hace falta)
```

Entrada: la carpeta `prepared` del volcado (`content.sql`, `expected-rows.json`, `manifest.json`, `objects/`), por defecto `../Ordizia_Rugby/artifacts/migration/prepared`; se cambia con `ORDIZIA_PREPARED=<carpeta>`. Los datos no se copian al repo (`.import/` está en `.gitignore`).

`scripts/prepare-import.mjs [content.sql] [salida]` reescribe `https://ordizia-api.jbaezfe.workers.dev/media/` a `/media/`, conserva los IDs de las noticias y descarta `profiles`, `operational.sql` y las 4 claves `hero_*` de `app_settings` (no están en `PUBLIC_SETTING_KEYS`, son de la temporada 25-26 y la portada lee la tabla `hero`). `GET /media/<bucket>/<clave>` del Worker `api` sirve R2 con ETag, Range y HEAD.

## Panel de administración (L5)

```
npm run dev:api         # 8787: /api/export y /media para publish:local
npm run dev:admin       # 8788: panel (modo de desarrollo de Access: ACCESS_DEV_EMAIL en admin/.dev.vars)
npm run publish:local   # fetch-content + build de web (con check-dist) + astro preview
```

SPA React en `admin/app/` con enrutado por hash (`#/noticias`) y una sección por archivo en `sections/` (interfaz rehecha en L8, ver abajo). Piezas compartidas: `adminApi.ts`, `ImageUpload.tsx`, `LanguageTabs.tsx`, `useUnsavedGuard.ts`, `useTask.ts` y `RichTextEditor.tsx` (copiado del proyecto actual con iconos de `lucide-react` y colores del tema del panel). Sin login, usuarios, SMTP ni traducción automática. Las versiones de tiptap se fijan a 3.31.3 con `overrides` en el `package.json` raíz.

Worker `admin` (todo pasa por `requireAccess`; los métodos distintos de GET exigen además `Origin` igual al del panel):
- `/api/admin/content/:table`: lectura y escritura con la validación de `checkedRow` y las tablas y campos de `shared/contentContract.ts`. Cada escritura incrementa `content_revision` en el mismo `batch` (un PATCH/DELETE que no encuentra la fila no la incrementa).
- `POST /api/admin/media/:bucket`: firmas MIME, 10 MB imágenes y 50 MB vídeo; devuelve `/media/...` relativa. `GET /media/*` reutiliza `readMedia` de `api`.
- `GET /api/admin/status` y `POST /api/admin/publish`: «Hay cambios sin publicar» si `content_revision` supera la última revisión de `publications`. Con `PUBLISH_MODE=local` (en `wrangler.jsonc`) Publicar solo registra la fila con `target='local'` y muestra `npm run publish:local`. El modo `github` (`workflow_dispatch` de `publish.yml` con `GITHUB_REPO` y `GITHUB_TOKEN`) está escrito pero desactivado hasta C1.

Recorrido verificado (capturas en `docs/capturas-l5/`): noticia nueva con imagen en ES/EU → «cambios sin publicar» → Publicar → `publish:local` → `/noticias/21` y `/eu/noticias/21` en la web local; la imagen servida tiene el mismo SHA-256 que el archivo original. Después se borró la noticia y se restauró la D1 (`db:verify` OK).

## Formularios y «Solicitudes» (L6)

- `POST /api/forms` (`api/src/forms.ts`): validación con `shared/formValidation.js`, honeypot `website`, `requestId` UUID y límites del trigger `reserve_form` (5 por IP, 3 por email y 100 globales por hora). La reserva y la fila de `form_requests` van en el mismo `batch`: si salta un límite no se guarda nada, y lo aceptado queda guardado **antes** del correo. Se responde `{received:true, reference}` en cuanto se guarda; el aviso va después con `waitUntil`. La cuota de socio se lee de `pages_content.membership`.
- CORS solo para `APP_ORIGINS` (`api/wrangler.jsonc`; en C1 se quitan los de localhost). Otro origen o sin `Origin` → 403.
- Correo (D2, D2b, D5): `mail.ts` y `smtpTransport.ts` portados; configuración en secretos (`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CONTACT_TO`, `MEMBERSHIP_TO`; `SMTP_PORT` en vars). El aviso solo lleva tipo, nombre, referencia y «ver panel» (sin DNI, IBAN, fecha de nacimiento, teléfono ni email; sin `replyTo`). Con `MAIL_ENABLED=false` (local) → `mail_status='disabled'`; si no, `sent` o `failed`.
- Web: `web/src/scripts/publicForm.ts` envía a `PUBLIC_API_ORIGIN` (variable del build; por defecto `http://127.0.0.1:8787`), con `requestId` estable al reintentar, bloqueo de doble clic y datos conservados si falla. **CSP**: el `.htaccess` generado en L7 incluye `PUBLIC_API_ORIGIN` en `connect-src`.
- Panel: sección «Solicitudes» (nuevas/tramitadas, detalle, «Marcar como tramitada» con el email de Access) e Inicio con el número de nuevas. `GET /api/admin/requests` borra antes las tramitadas hace más de 90 días (D3); `PATCH /api/admin/requests/:id`.
- Privacidad: apartado 6 nuevo, **pendiente de revisión por el club**.

Recorrido verificado (capturas en `docs/capturas-l6/`): contacto desde la web local y socio por `curl` a la misma API → ambas en «Solicitudes» con `mail_status='disabled'` → socio marcada como tramitada. Después se borraron y `db:verify` dio OK.

## Directo, kill-switch y `.htaccess` (L7)

- **Directo por sondeo (D11)**: `web/src/scripts/livePoll.ts` (lógica pura) y el `<script>` de `components/LiveMatch.astro` consultan `GET {PUBLIC_API_ORIGIN}/api/live` cada 60 s, solo con la pestaña visible, al volver a ella y al recuperar la conexión. Si cambia una URL se actualizan el iframe, el estado «en el aire»/OFFLINE y el enlace externo; si la API falla, se conserva lo que había. `/api/live` responde `no-store` y CORS solo para `APP_ORIGINS`. Cambiar el directo en el panel no exige publicar.
- **Kill-switch (D10)**: `web/public/sw.js` borra las cachés `ore-pwa-*`, se desregistra y recarga las ventanas. Se mantiene al menos 6 meses. `check-dist` exige `sw.js` y `.htaccess` y que no haya `manifest.webmanifest`, `offline.html` ni `app-shell.html`.
- **`.htaccess`**: `web/scripts/build-htaccess.mjs` se ejecuta en `npm run build -w web` y escribe `web/dist/.htaccess`. Variables: `PUBLIC_API_ORIGIN` (CSP `connect-src`) y `ADMIN_URL` (destino 302 de `/admin` y `/?page=admin`); por defecto, los de local (en C1 se fijan los reales). Incluye 404 real, cabeceras de seguridad, cachés (`sw.js` sin caché, HTML con revalidación, `/_astro` y `/media` inmutables), dominio canónico (301) y la barra final: por defecto, reescritura interna de `/ruta` a `ruta/index.html`; la variante con `DirectorySlash Off` queda comentada para decidir en F8 con `curl -I`.

Verificado (capturas y salida en `docs/capturas-l7/`): con el panel y `/en-directo` abiertos, el cambio de URL en Config llegó a la página en ~30 s sin publicar. El kill-switch se probó en Chrome headless local (CDP, perfil temporal): el `sw.js` antiguo registrado con cachés `ore-pwa-*`, después el kill-switch y recarga → `getRegistrations()` = `[]` y sin cachés. El navegador integrado de la app no permite registrar service workers.

## Panel tipo CMS (L8)

- **Interfaz**: Tailwind 4 (`@tailwindcss/vite`, solo en `admin`; `web` sigue con Tailwind 3) y componentes de shadcn/ui copiados en `admin/app/components/ui/` (Radix Dialog, AlertDialog, Tabs, DropdownMenu y Slot; `cmdk`, `sonner`, `lucide-react`). Barra lateral agrupada (cajón en el móvil), barra superior con búsqueda, «Cambios sin publicar» y **Publicar**, tema claro/oscuro/sistema. Rutas: `#/escritorio`, `#/noticias[/<id>|/nueva]`, `#/paginas[/<slug>]`, `#/biblioteca[/<clave>]`, `#/galeria`, `#/instagram`, `#/patrocinadores`, `#/solicitudes[/<id>]` y `#/ajustes` (`#/inicio` y `#/config` siguen valiendo). Los diálogos atrapan el foco, se cierran con Esc y devuelven el foco al botón que los abrió.
- **Escritorio**: `GET /api/admin/dashboard` (recuentos directos de D1, últimas noticias, solicitudes nuevas y estado de publicación). Borradores y avisos SEO quedan para L9.
- **Búsqueda (Ctrl+K)**: `GET /api/admin/search?q=` sin mayúsculas ni tildes, desde 2 letras: noticias (título y resumen en ES/EU/EN), páginas, archivos (nombre y alt) y solicitudes (nombre y email).
- **Biblioteca**: tabla `media` (`migrations/0002_media.sql`: clave de R2, nombre, tipo, tamaño, ancho, alto, alt ES/EU/EN, fecha y autor). `scripts/register-media.mjs` da de alta lo que hay en el R2 local (idempotente; lo llama `db:import`) y cada subida del panel crea su fila. `GET /api/admin/media` incluye «Usado en» (busca `/media/<clave>` en noticias, páginas, patrocinadores, galería y ajustes); `PATCH|DELETE /api/admin/media/item?key=` guarda el alt o borra (409 `in_use` si se usa). `ImageUpload` es «Elegir de la biblioteca o subir».
- **Export**: `mediaAlt` con el alt por URL; la imagen destacada de las noticias usa el alt del idioma de la página y, si falta, el título (como antes).

Verificado (capturas a 1440 y 390 px, claro y oscuro, en `docs/capturas-l8/`): la búsqueda encuentra una noticia por su título en EU; la biblioteca muestra 90/90, guarda el alt (solo con teclado) y su «Usado en» coincide con el contenido (47 en uso, 0 diferencias); un archivo en uso no se puede borrar (409); las cifras del escritorio coinciden con D1; con un alt de prueba `web/dist` solo cambió ese alt en 6 HTML y, tras borrarlo, quedó idéntico al de antes. Los datos de prueba se borraron (`db:verify` OK).

## L10: web completa en ES/EU/EN y SEO técnico

- **Traducciones**: los textos fijos de los componentes (legales, Socios, accesibilidad, widgets) están en `l10n()` u objetos `copy` por idioma. Las noticias, la portada y `site_description_default` se tradujeron en la D1 local con `node scripts/apply-translations.mjs`, que usa la API del panel en un `wrangler dev` temporal (puerto 8790) con el autor `traduccion-automatica@local`, así que cada noticia guarda su revisión. El script es idempotente; los textos están en `scripts/translations-l10.mjs`. Todo queda pendiente de revisión: `docs/TRADUCCIONES_PENDIENTES_REVISION.md`.
- **`check-lang`** (`web/scripts/check-lang.mjs`, también en `npm run build -w web`) falla si queda texto en español en `/eu` o `/en`: palabras funcionales, acentos o -ción y frases de 4 palabras o más idénticas a la versión ES. Los nombres propios van en una lista blanca.
- **SEO y Open Graph**: `og:type` (`article` en las noticias, con `article:published_time` y `article:modified_time`), `og:locale` y `og:locale:alternate`, `og:image` absoluta con ancho y alto reales (`web/src/lib/imageSize.ts`) y alt, Twitter `summary_large_image` con alt, favicon PNG 192 px, JSON-LD con el logo del club, `WebSite` en la portada y `NewsArticle` con autor y `dateModified`. En el sitemap, `<lastmod>` solo cuando hay una fecha real: la última revisión o el alta de cada noticia (nueva clave `updated` de `/api/export`). Todas las `<img>` llevan alt, width y height. `check-dist` lo comprueba todo.
- **Recuentos**: con las traducciones hay 18 noticias en cada idioma. `check-dist` calcula las páginas esperadas desde `content.json`, así que no tiene cifras fijas. `db:verify` no cuenta traducciones; solo acepta el ajuste traducido.
- `<head>` de ejemplo y capturas: `docs/capturas-l10/`.

## Cloudflare y GitHub (C1)

Cuenta de Cloudflare `8629931aebc38a0401b54b6ced6b493f` (subdominio `agenciacreaerte.workers.dev`) y repo público `agenciacreaerte/ordizia-rugby-astro`. En `api/` y `admin/wrangler.jsonc` la raíz es la configuración de local y de los tests; lo desplegado es `env.production`.

| Recurso | Detalle |
|---|---|
| D1 `ordizia` | jurisdicción UE, `5543313a-d09d-47e2-b0e4-4b86b0d23afd` |
| R2 `ordizia-media` | jurisdicción UE; los 90 objetos del volcado |
| `ordizia-api` | público: `/api/forms`, `/api/live`, `/api/export`, `/media`. Secreto `FORM_HMAC_SECRET`. Correo desactivado (`MAIL_ENABLED=false`) |
| `ordizia-admin` | panel, detrás de Access (`ACCESS_AUD` en `wrangler.jsonc`). Secreto `GITHUB_TOKEN` (fine-grained, `Actions: Read and write` solo en este repo) |
| `ordizia-preview` | `web/dist` como static assets, detrás de Access; lo despliega `publish.yml` |
| Access | equipo `ordizia-rugby.cloudflareaccess.com`, plan Free (50 usuarios); política reutilizable «Ordizia - editores autorizados» (Allow por correo), login con One-time PIN |
| GitHub | `ci.yml` (tests, typecheck y build del panel) y `publish.yml` (workflow_dispatch); secreto `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) |

```
npx wrangler deploy -c api/wrangler.jsonc --env production
npm run build -w admin && npx wrangler deploy -c admin/wrangler.jsonc --env production
npx wrangler d1 migrations apply ordizia --remote --env production -c api/wrangler.jsonc
ORDIZIA_REMOTE=https://ordizia-api.agenciacreaerte.workers.dev node scripts/verify-import.mjs   # recuentos y SHA-256 en remoto
```

- La importación remota se hizo con los datos de la D1 local ya verificada (L2–L10), exportados con `wrangler d1 export --no-schema` (tablas de contenido, `media` y `revisions`) sobre las migraciones aplicadas en remoto. Los medios, con `ORDIZIA_REMOTE=1 node scripts/upload-media.mjs`.
- `publish.yml` excluye de la vista previa los archivos de más de 25 MiB (límite por archivo de static assets): hoy, solo un vídeo de 42 MB de la biblioteca que no usa ninguna página. A Plesk irá completo.
- Si Publicar da 502, `npx wrangler tail ordizia-admin` muestra el estado que devolvió GitHub (401: token inválido; 403: falta el permiso o el repo).
- La subida a Plesk (`PLESK_TARGET`, FTPS) no existe todavía: es F8/F9.
