// Push notifications for the installed app and the browser (loaded into the service worker).
// The push Edge Function sends { title, body, link }; tapping the notification opens that page.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = { title: 'Haatmilao', body: event.data ? event.data.text() : '' }
  }
  const link = typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/notifications'
  event.waitUntil(
    self.registration.showNotification(data.title || 'Haatmilao', {
      body: data.body || '',
      icon: '/icons/icon-192-v3.png',
      badge: '/icons/icon-192-v3.png',
      tag: data.tag || undefined,
      data: { link },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(link)
          return c.focus()
        }
      }
      return self.clients.openWindow(link)
    }),
  )
})
