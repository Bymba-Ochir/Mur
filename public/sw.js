// public/sw.js
// Push мэдэгдэл (Nearby Alert) хүлээн авах, харуулах service worker

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'МӨР', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'МӨР — шинэ мэдэгдэл';
  const options = {
    body: data.body || 'Танай дүүрэгт шинэ алдсан/олдсон амьтан бүртгэгдлээ.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    ...(typeof data.tag === 'string' ? { tag: data.tag, renotify: false } : {}),
    data: { url: data.url || '/listings' },
  };

  event.waitUntil((async () => {
    // Someone already reading this chat does not need an alert about it. Browsers
    // still require every push to show one, so show it silently and close it.
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const reading = typeof data.tag === 'string' && data.tag.startsWith('message:')
      && windows.some((client) => client.focused && new URL(client.url).pathname === data.url);
    await self.registration.showNotification(title, reading ? { ...options, silent: true } : options);
    if (reading) for (const shown of await self.registration.getNotifications({ tag: data.tag })) shown.close();
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/listings';
  event.waitUntil(clients.openWindow(url));
});
