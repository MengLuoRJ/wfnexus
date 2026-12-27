/* WFNexus service worker: Web Push display, click routing and offline app-shell cache. */
const SHELL_CACHE = 'wfnexus-shell-v1'

async function shellCacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined)
  return response
}

async function shellNavigation(request) {
  const cache = await caches.open(SHELL_CACHE)
  try {
    const response = await fetch(request)
    if (response && response.ok) {
      cache.put('/index.html', response.clone()).catch(() => undefined)
      cache.put(request, response.clone()).catch(() => undefined)
    }
    return response
  } catch (error) {
    const cached =
      (await cache.match('/index.html')) ||
      (await cache.match(request)) ||
      (await cache.match('/'))
    if (cached) return cached
    throw error
  }
}
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    event.respondWith(shellNavigation(request))
    return
  }
  event.respondWith(shellCacheFirst(request))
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
