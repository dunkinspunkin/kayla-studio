// Service worker for "Kayla's Daily Routine": seamless auto-updates + Web Push notifications.
const SW_VERSION = 'v20261230-moodinfo';
const CACHE_NAME = 'kayla-studio-shell-' + SW_VERSION;
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon.png',
  './avatars/kayla-neutral.webp',
  './avatars/kayla-happy.webp',
  './avatars/kayla-sad.webp',
  './avatars/kayla-proud.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kayla-studio-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  const isStaticAsset = /\.(webmanifest|png|webp|jpg|jpeg|svg|ico)$/i.test(url.pathname);
  if (!isNav && !isStaticAsset) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || (isNav ? caches.match('./index.html') : undefined))),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json() || {};
    } catch (e) {
      data = { body: event.data.text() };
    }
  }
  const title = data.title || "Ate Kayla's Studio";
  const options = {
    body: data.body || '',
    icon: './icon-192.png',
    badge: './favicon.png',
    tag: data.tag || 'kayla-studio',
    data: { url: data.url || './', kind: data.kind || '', itemId: data.itemId || '', title: title, body: data.body || '' },
  };
  event.waitUntil(
    self.registration.showNotification(title, options).then(() =>
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        for (const client of list) {
          try { client.postMessage({ type: 'PUSH_RECEIVED', title, body: options.body, tag: options.tag }); } catch (e) {}
        }
      }),
    ).catch(() => {}),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const nd = event.notification.data || {};
  const target = new URL(nd.url || './', self.registration.scope).href;
  const info = { type: 'NOTIF_CLICK', kind: nd.kind || '', itemId: nd.itemId || '', title: nd.title || event.notification.title || '', body: nd.body || event.notification.body || '' };
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          try { client.postMessage(info); } catch (e) {}
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    }),
  );
});
