import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { buildHtaccess } from '../web/scripts/build-htaccess.mjs';

const htaccess: string = buildHtaccess({ apiOrigin: 'https://ordizia-api.ejemplo.workers.dev', adminUrl: 'https://ordizia-admin.ejemplo.workers.dev/' });

describe('build-htaccess', () => {
  it('404 real y archivos existentes servidos tal cual, sin app-shell', () => {
    expect(htaccess).toContain('ErrorDocument 404 /404.html');
    expect(htaccess).toContain('RewriteCond %{REQUEST_FILENAME} -f [OR]\n  RewriteCond %{REQUEST_FILENAME} -d\n  RewriteRule ^ - [END]');
    expect(htaccess).toContain('RewriteRule ^ - [R=404,END]');
    expect(htaccess).not.toMatch(/app-shell|offline\.html|webmanifest/);
  });

  it('CSP con el origen de la API y sin Supabase ni wss:', () => {
    const csp = htaccess.match(/Header always set Content-Security-Policy "([^"]+)"/)![1];
    expect(csp).toContain("connect-src 'self' https://ordizia-api.ejemplo.workers.dev ");
    expect(csp).toContain("script-src 'self' https://www.googletagmanager.com;");
    expect(csp).toContain('frame-src https://www.youtube-nocookie.com');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(htaccess.toLowerCase()).not.toContain('supabase');
    expect(htaccess).not.toContain('wss:');
  });

  it('cachés: sw.js sin caché, HTML con revalidación, _astro y media inmutables', () => {
    expect(htaccess).toMatch(/<Files "sw.js">\s+Header onsuccess unset Cache-Control\s+Header always set Cache-Control "no-cache, no-store, must-revalidate"/);
    expect(htaccess).toMatch(/<FilesMatch "\\\.html\$">\s+Header onsuccess unset Cache-Control\s+Header always set Cache-Control "no-cache, must-revalidate"/);
    expect(htaccess).toMatch(/<If "%\{REQUEST_URI\} =~ m#\^\/\(\?:_astro\|media\)\/#">\s+Header onsuccess unset Cache-Control\s+Header always set Cache-Control "public, max-age=31536000, immutable"/);
  });

  it('redirecciones de §9 y variante de la barra final comentada', () => {
    expect(htaccess).toContain('RewriteRule ^admin/?$ https://ordizia-admin.ejemplo.workers.dev/ [R=302,L]');
    expect(htaccess).toContain('RewriteCond %{QUERY_STRING} (?:^|&)page=admin(?:&|$) [NC]\n  RewriteRule ^$ https://ordizia-admin.ejemplo.workers.dev/ [R=302,L,QSD]');
    expect(htaccess).toContain('RewriteCond %{HTTP_HOST} ^www\\.ordiziarugby\\.eus$ [NC,OR]');
    expect(htaccess).toContain('RewriteCond %{HTTP_HOST} ^(?:www\\.)?ordiziarugby\\.com$ [NC]');
    expect(htaccess).toContain('RewriteRule ^ https://ordiziarugby.eus%{REQUEST_URI} [R=301,L]');
    expect(htaccess).toContain('RewriteRule ^(.*[^/])$ $1/index.html [END]');
    expect(htaccess).toContain('  # DirectorySlash Off\n');
    expect(htaccess).not.toMatch(/^\s*DirectorySlash Off/m);
  });

  it('rechaza orígenes con ruta o comillas', () => {
    expect(() => buildHtaccess({ apiOrigin: 'https://x.dev/api', adminUrl: 'https://a.dev/' })).toThrow();
    expect(() => buildHtaccess({ apiOrigin: 'https://x.dev', adminUrl: 'https://a.dev/"x' })).toThrow();
  });
});
