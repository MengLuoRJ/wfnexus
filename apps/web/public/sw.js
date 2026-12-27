/* WFNexus service worker: Web Push display and click routing. */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {}
  if (event.data) {
    try {
      payload = event.data.json()
    } catch {
      payload = { title: 'WFNexus', body: event.data.text() }
    }
  }
  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'WFNexus'
  const body = typeof payload.body === 'string' ? payload.body : ''
  const notificationId = typeof payload.notificationId === 'string' ? payload.notificationId : undefined
  const link = typeof payload.link === 'string' ? payload.link : null
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: notificationId || undefined,
      data: { link, notificationId },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const link = typeof data.link === 'string' ? data.link : '/notifications'
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus()
          client.postMessage({ type: 'notification-click', link, notificationId: data.notificationId })
          return
        }
      }
      if (self.clients.openWindow) {
        const target = link.startsWith('/') && !link.startsWith('//') ? link : '/notifications'
        await self.clients.openWindow(target)
      }
    })(),
  )
})

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clientList) {
        client.postMessage({ type: 'push-subscription-change' })
      }
    })(),
  )
})
