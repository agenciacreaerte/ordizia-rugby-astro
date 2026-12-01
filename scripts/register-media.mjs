// Da de alta en la tabla media (biblioteca del panel, L8) los objetos del R2 LOCAL que aún no tienen fila.
// Uso: node scripts/register-media.mjs   (lo ejecuta db:import después de upload-media; se puede repetir sin duplicar)
// Nombre = archivo de la clave; ancho y alto leídos de la cabecera de la imagen (PNG, JPEG, GIF, WebP); vídeos sin medidas.
import { resolve } from 'node:path';
import { getPlatformProxy } from 'wrangler';

const root = resolve(import.meta.dirname, '..');

/** Ancho y alto de la cabecera de una imagen, o null si el formato no se reconoce. */
function imageSize(bytes) {
  const b = bytes; const u16 = i => (b[i] << 8) | b[i + 1]; const u32 = i => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { width: u32(16), height: u32(20) };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: u16(i + 7), height: u16(i + 5) };
      i += 2 + u16(i + 2);
    }
    return null;
  }
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') {
    const chunk = String.fromCharCode(...b.slice(12, 16));
    if (chunk === 'VP8 ') return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
    if (chunk === 'VP8L') { const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
    if (chunk === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  }
  return null;
}

const proxy = await getPlatformProxy({ configPath: resolve(root, 'api/wrangler.jsonc'), persist: { path: resolve(root, '.wrangler/state/v3') } });
try {
  const { DB, MEDIA } = proxy.env;
  const known = new Set((await DB.prepare('SELECT key FROM media').all()).results.map(row => row.key));
  let cursor; let added = 0; let total = 0;
  do {
    const page = await MEDIA.list({ cursor, limit: 1000, include: ['httpMetadata'] });
    for (const object of page.objects) {
      total++;
      if (known.has(object.key)) continue;
      const type = object.httpMetadata?.contentType ?? 'application/octet-stream';
      let size = null;
      if (type.startsWith('image/')) {
        const head = await MEDIA.get(object.key, { range: { offset: 0, length: Math.min(object.size, 256 * 1024) } });
        size = imageSize(new Uint8Array(await head.arrayBuffer()));
      }
      await DB.prepare('INSERT INTO media(key, name, type, size, width, height, created_at, created_by) VALUES(?,?,?,?,?,?,?,?)')
        .bind(object.key, object.key.split('/').pop(), type, object.size, size?.width ?? null, size?.height ?? null, object.uploaded.getTime(), 'importación').run();
      added++;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  console.log(JSON.stringify({ r2: total, added, media: (await DB.prepare('SELECT COUNT(*) AS n FROM media').first()).n }));
} finally { await proxy.dispose(); }
