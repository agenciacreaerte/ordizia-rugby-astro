import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://ordiziarugby.eus',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'directory' },
  // Scripts siempre como archivo: la CSP de Plesk solo permite script-src 'self' (nada en línea).
  vite: { build: { assetsInlineLimit: 0 } },
});
