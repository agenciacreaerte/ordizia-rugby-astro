// Sube los objetos del volcado al R2 LOCAL (.wrangler/state) con la misma clave <bucket>/<clave> (plan §10).
// Uso: node scripts/upload-media.mjs [carpeta prepared]  (usa objects/ y manifest.json)
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { getPlatformProxy } from 'wrangler';

const root = resolve(import.meta.dirname, '..');
const prepared = resolve(process.argv[2] ?? resolve(root, process.env.ORDIZIA_PREPARED ?? '../Ordizia_Rugby/artifacts/migration/prepared'));
const manifest = JSON.parse(await readFile(resolve(prepared, 'manifest.json'), 'utf8'));
// Mismo directorio que --persist-to .wrangler/state de wrangler dev / d1 execute.
const proxy = await getPlatformProxy({ configPath: resolve(root, 'api/wrangler.jsonc'), persist: { path: resolve(root, '.wrangler/state/v3') } });
try {
  let uploaded = 0;
  for (const object of manifest.objects) {
    const body = await readFile(resolve(prepared, object.localPath));
    const sha256 = createHash('sha256').update(body).digest('hex');
    if (object.status !== 'verified' || sha256 !== object.sha256) throw new Error(`Hash distinto del manifiesto: ${object.localPath}`);
    await proxy.env.MEDIA.put(`${object.bucket}/${object.key}`, body, {
      httpMetadata: { contentType: object.contentType, cacheControl: 'public, max-age=31536000, immutable' },
      sha256,
    });
    uploaded++;
  }
  console.log(JSON.stringify({ uploaded, total: manifest.objects.length }));
} finally { await proxy.dispose(); }
