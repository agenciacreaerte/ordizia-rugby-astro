// .htaccess para Plesk (Apache 2.4), adaptado de Ordizia_Rugby/scripts/build-hosting.mjs. Se ejecuta tras astro build.
// Variables del build: PUBLIC_API_ORIGIN (origen de ordizia-api, para connect-src; el mismo que usan los formularios y el directo)
// y ADMIN_URL (panel ordizia-admin detrás de Access, destino de /admin). Por defecto, los de local; en C1 se fijan los reales.
// Sin regla de app-shell.html (cada noticia publicada tiene su HTML) ni dominios de Supabase o wss: (el directo ya no usa WebSocket).
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const origin = (value, name) => {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.origin !== value.replace(/\/+$/, '')) throw new Error(`${name} debe ser un origen sin ruta: ${value}`);
  return url.origin;
};
const absoluteUrl = (value, name) => {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || /[\s"\\]/.test(value)) throw new Error(`${name} no válida: ${value}`);
  return url.href;
};

export function contentSecurityPolicy(apiOrigin) {
  return [
    "default-src 'self'",
    "script-src 'self' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "media-src 'self' https:",
    `connect-src 'self' ${origin(apiOrigin, 'PUBLIC_API_ORIGIN')} https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`,
    'frame-src https://www.youtube-nocookie.com https://www.instagram.com https://resultadosrugby.isquad.es https://www.google.com https://maps.google.com',
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", 'upgrade-insecure-requests',
  ].join('; ');
}

export function buildHtaccess({ apiOrigin, adminUrl }) {
  const admin = absoluteUrl(adminUrl, 'ADMIN_URL');
  const headers = [
    ['X-Content-Type-Options', 'nosniff'],
    ['X-Frame-Options', 'DENY'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
    ['Content-Security-Policy', contentSecurityPolicy(apiOrigin)],
  ].map(([name, value]) => `  Header onsuccess unset ${name}\n  Header always set ${name} "${value}"`).join('\n');
  return `# Ordizia Rugby: Apache 2.4 / Plesk. Generado por web/scripts/build-htaccess.mjs; no editar a mano.
DirectoryIndex index.html
ErrorDocument 404 /404.html

<IfModule mod_mime.c>
  AddType application/javascript .js
</IfModule>

<IfModule mod_headers.c>
${headers}
  # HTML: siempre se revalida (cada publicación cambia el contenido sin cambiar la URL).
  <FilesMatch "\\.html$">
    Header onsuccess unset Cache-Control
    Header always set Cache-Control "no-cache, must-revalidate"
  </FilesMatch>
  # Kill-switch de la PWA antigua: el navegador debe ver siempre la versión del servidor.
  <Files "sw.js">
    Header onsuccess unset Cache-Control
    Header always set Cache-Control "no-cache, no-store, must-revalidate"
  </Files>
  # Recursos con hash de Astro y medios de R2 (la clave cambia si cambia el archivo): caché larga inmutable.
  <If "%{REQUEST_URI} =~ m#^/(?:_astro|media)/#">
    Header onsuccess unset Cache-Control
    Header always set Cache-Control "public, max-age=31536000, immutable"
  </If>
</IfModule>

<IfModule mod_rewrite.c>
  RewriteEngine On

  # Dominio canónico (§9): www y ordiziarugby.com → https://ordiziarugby.eus, conservando ruta y consulta.
  RewriteCond %{HTTP_HOST} ^www\\.ordiziarugby\\.eus$ [NC,OR]
  RewriteCond %{HTTP_HOST} ^(?:www\\.)?ordiziarugby\\.com$ [NC]
  RewriteRule ^ https://ordiziarugby.eus%{REQUEST_URI} [R=301,L]

  # El panel ya no está en Plesk: /admin y /?page=admin (routes.ts antiguo) → ordizia-admin, detrás de Access.
  RewriteRule ^admin/?$ ${admin} [R=302,L]
  RewriteCond %{QUERY_STRING} (?:^|&)page=admin(?:&|$) [NC]
  RewriteRule ^$ ${admin} [R=302,L,QSD]

  # Barra final. El canonical no lleva barra (/historia) y Astro genera historia/index.html.
  # Por defecto: /historia se reescribe por dentro a historia/index.html. mod_rewrite actúa antes que mod_dir,
  # así que la petición llega a un archivo y DirectorySlash no redirige a /historia/. /historia/ sigue
  # funcionando (directorio existente) y su canonical apunta a /historia. No usa DirectorySlash Off, que
  # devuelve 500 en todo el sitio si Plesk no permite AllowOverride Indexes.
  RewriteCond %{REQUEST_FILENAME}/index.html -f
  RewriteRule ^(.*[^/])$ $1/index.html [END]

  # Variante para F8: activarla solo si \`curl -I https://<host>/historia\` sigue dando 301 a /historia/.
  # Quita la redirección automática a la barra y lleva /historia/ → /historia (301) para que solo exista la canónica.
  # DirectorySlash Off
  # RewriteCond %{REQUEST_FILENAME} -d
  # RewriteCond %{REQUEST_FILENAME}/index.html -f
  # RewriteRule ^(.+)/$ /$1 [R=301,L]

  # Archivos y directorios existentes se sirven tal cual.
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [END]
  # El resto da un 404 real (404.html), no la portada.
  RewriteRule ^ - [R=404,END]
</IfModule>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apiOrigin = process.env.PUBLIC_API_ORIGIN || 'http://127.0.0.1:8787';
  const adminUrl = process.env.ADMIN_URL || 'http://127.0.0.1:8788/';
  const target = fileURLToPath(new URL('../dist/.htaccess', import.meta.url));
  await writeFile(target, buildHtaccess({ apiOrigin, adminUrl }));
  const local = !process.env.PUBLIC_API_ORIGIN || !process.env.ADMIN_URL;
  console.log(`build-htaccess: dist/.htaccess (API ${apiOrigin}, panel ${adminUrl})${local ? ' — orígenes de local; en C1 fija PUBLIC_API_ORIGIN y ADMIN_URL' : ''}.`);
}
