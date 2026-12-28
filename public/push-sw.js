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
  // the number on the app's own icon
  if (data.unread && self.navigator.setAppBadge) self.navigator.setAppBadge(data.unread).catch(() => {})
  const show = () =>
    self.registration.showNotification(data.title || 'Haatmilao', {
      body: data.body || '',
      icon: '/icons/icon-192-v5.png',
      badge: '/icons/badge-96.png', // one colour, for the phone's status bar
      tag: data.tag || undefined,
      renotify: Boolean(data.tag), // the next message of the same chat rings again
      data: { link },
    })
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // that private chat is open in front of the person: they see the message already
      if (link.startsWith('/messages/') && list.some((c) => c.focused && new URL(c.url).pathname === link)) return
      return show()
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
