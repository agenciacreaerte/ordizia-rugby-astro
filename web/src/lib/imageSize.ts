// L10: ancho y alto reales de una imagen local de web/public (/assets/…, /media/… que copia fetch-content), leyendo la cabecera
// del archivo (PNG, JPEG, WebP, GIF o SVG con width/height). Sirve para og:image:width/height y para width/height de <img>.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Size { width: number; height: number }
const cache = new Map<string, Size | null>();
const PUBLIC = resolve(process.cwd(), 'public');

function parse(data: Buffer): Size | null {
  if (data.length >= 24 && data.readUInt32BE(0) === 0x89504e47) return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data.length >= 10 && data.toString('ascii', 0, 3) === 'GIF') return { width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
  if (data.length >= 30 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = data.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
    if (chunk === 'VP8 ') return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') { const bits = data.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
  }
  if (data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < data.length && data[offset] === 0xff) {
      const marker = data[offset + 1];
      const length = data.readUInt16BE(offset + 2);
      // SOF0–SOF15 salvo DHT (C4), JPG (C8) y DAC (CC): ahí están el alto y el ancho.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: data.readUInt16BE(offset + 7), height: data.readUInt16BE(offset + 5) };
      offset += 2 + length;
    }
  }
  const svg = data.toString('utf8', 0, Math.min(data.length, 2048)).match(/<svg\b[^>]*>/)?.[0];
  if (svg) {
    const width = Number(svg.match(/\swidth="(\d+(?:\.\d+)?)"/)?.[1]); const height = Number(svg.match(/\sheight="(\d+(?:\.\d+)?)"/)?.[1]);
    if (width > 0 && height > 0) return { width, height };
  }
  return null;
}

/** Tamaño de /assets/… o /media/… (ruta del sitio o URL absoluta de ordiziarugby.eus); null si no es local o no se puede leer. */
export function imageSize(url: string | null | undefined): Size | null {
  if (!url) return null;
  let path: string;
  try { const parsed = new URL(url, 'https://ordiziarugby.eus'); if (parsed.hostname !== 'ordiziarugby.eus') return null; path = decodeURIComponent(parsed.pathname); }
  catch { return null; }
  if (!/^\/(assets|media|icons)\//.test(path) || path.includes('..')) return null;
  if (!cache.has(path)) {
    let size: Size | null = null;
    try { size = parse(readFileSync(resolve(PUBLIC, `.${path}`))); } catch { size = null; }
    cache.set(path, size && size.width > 0 && size.height > 0 ? size : null);
  }
  return cache.get(path)!;
}
