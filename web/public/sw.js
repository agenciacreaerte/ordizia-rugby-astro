// Kill-switch de la PWA antigua (D10, §7 del plan): se mantiene al menos 6 meses en /sw.js.
// Borra las cachés ore-pwa-*, se desregistra y recarga las ventanas que controlaba.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('ore-pwa-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
