// Oriri's service worker: the morning reminder (DEC-038). It is registered only when a Member turns
// reminders on. It caches nothing and has no fetch handler, so the site always loads fresh.
//
// It replaces a clean-up worker. An older version of oriri.me installed a caching worker at this same
// path; browsers that still have it fetch this file, and on activate every old cache is deleted. Only
// if there were old caches are open tabs reloaded, so they show the current site.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.clients.claim();
      if (keys.length > 0) {
        const tabs = await self.clients.matchAll({ type: 'window' });
        tabs.forEach((tab) => tab.navigate(tab.url));
      }
    })(),
  );
});

// Only a path on this site may be opened from a notification.
const safePath = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') ? u : '/plan');

self.addEventListener('push', (event) => {
  let m = {};
  try {
    m = event.data ? event.data.json() : {};
  } catch (e) {
    m = {};
  }
  const title = typeof m.title === 'string' && m.title ? m.title : 'Oriri';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof m.body === 'string' ? m.body : '',
      icon: '/icon-512.png',
      tag: 'oriri-morning',
      data: { url: safePath(m.url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = safePath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tab = tabs.find((t) => new URL(t.url).origin === self.location.origin);
      if (tab) {
        await tab.focus();
        return tab.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
