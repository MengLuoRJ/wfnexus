import {
  deleteNotificationDevice,
  fetchNotificationConfig,
  registerNotificationDevice,
} from '@/api/notifications'

const DEVICE_ID_KEY = 'wfnexus.webPushDeviceId'
const DEVICE_KEY_STORAGE = 'wfnexus.webDeviceKey'

export interface WebPushStatus {
  supported: boolean
  secureContext: boolean
  permission: NotificationPermission
  subscribed: boolean
  deviceId: string | null
  vapidEnabled: boolean
}

export interface BrowserDeviceInfo {
  browserName: string
  browserVersion: string
  osName: string
  osVersion: string
}

export interface EnableBrowserResult {
  permission: NotificationPermission
  pushSubscribed: boolean
  deviceId: string | null
  channel: 'web' | 'webpush' | null
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const output = new Uint8Array(new ArrayBuffer(rawData.length))
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function browserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof Notification !== 'undefined'
}

function pushSupported(): boolean {
  return (
    browserNotificationSupported() &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    window.isSecureContext
  )
}

export function currentTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
  } catch {
    return 'Asia/Shanghai'
  }
}

export function getOrCreateWebDeviceKey(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY_STORAGE)
    if (existing) return existing
    const key =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(DEVICE_KEY_STORAGE, key)
    return key
  } catch {
    return `web-${Date.now().toString(36)}`
  }
}

export function detectBrowserDeviceInfo(): BrowserDeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  let browserName = 'Browser'
  let browserVersion = ''
  if (/Edg\/([\d.]+)/.test(ua)) {
    browserName = 'Edge'
    browserVersion = /Edg\/([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/OPR\/([\d.]+)/.test(ua)) {
    browserName = 'Opera'
    browserVersion = /OPR\/([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/Chrome\/([\d.]+)/.test(ua)) {
    browserName = 'Chrome'
    browserVersion = /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/Firefox\/([\d.]+)/.test(ua)) {
    browserName = 'Firefox'
    browserVersion = /Firefox\/([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/Version\/([\d.]+).*Safari\//.test(ua)) {
    browserName = 'Safari'
    browserVersion = /Version\/([\d.]+)/.exec(ua)?.[1] ?? ''
  }
  let osName = 'Unknown OS'
  let osVersion = ''
  if (/Android\s+([\d.]+)/.test(ua)) {
    osName = 'Android'
    osVersion = /Android\s+([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/(iPhone|iPad|iPod)/.test(ua)) {
    osName = 'iOS'
    osVersion = /OS\s+([\d_]+)/.exec(ua)?.[1]?.replace(/_/g, '.') ?? ''
  } else if (/Windows NT 10\.0/.test(ua)) {
    osName = 'Windows'
    osVersion = '10/11'
  } else if (/Windows NT ([\d.]+)/.test(ua)) {
    osName = 'Windows'
    osVersion = /Windows NT ([\d.]+)/.exec(ua)?.[1] ?? ''
  } else if (/Mac OS X ([\d_]+)/.test(ua)) {
    osName = 'macOS'
    osVersion = /Mac OS X ([\d_]+)/.exec(ua)?.[1]?.replace(/_/g, '.') ?? ''
  } else if (/CrOS/.test(ua)) {
    osName = 'ChromeOS'
  } else if (/Linux/.test(ua)) {
    osName = 'Linux'
  }
  return { browserName, browserVersion, osName, osVersion }
}

export function formatBrowserDeviceName(info: BrowserDeviceInfo): string {
  const majorVersion = info.browserVersion.split('.')[0] ?? ''
  const browser = [info.browserName, majorVersion].filter(Boolean).join(' ')
  const os = info.osName === 'Unknown OS' ? '' : info.osName
  return [os, browser].filter(Boolean).join(' ') || '浏览器'
}

export function getStoredWebPushDeviceId(): string | null {
  try {
    return localStorage.getItem(DEVICE_ID_KEY)
  } catch {
    return null
  }
}

function setStoredWebPushDeviceId(id: string | null): void {
  try {
    if (id) localStorage.setItem(DEVICE_ID_KEY, id)
    else localStorage.removeItem(DEVICE_ID_KEY)
  } catch {
    // Storage can be unavailable; the device still works until the page reloads.
  }
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    return await navigator.serviceWorker.ready
  } catch {
    return null
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  try {
    const registration = await getServiceWorkerRegistration()
    if (!registration) return null
    return await registration.pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function getWebPushStatus(): Promise<WebPushStatus> {
  const permission = browserNotificationSupported() ? Notification.permission : 'denied'
  const supported = pushSupported()
  const subscription = supported ? await getExistingPushSubscription() : null
  let vapidEnabled = false
  try {
    const config = await fetchNotificationConfig()
    vapidEnabled = config.webPush.enabled
  } catch {
    vapidEnabled = false
  }
  return {
    supported,
    secureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
    permission,
    subscribed: Boolean(subscription),
    deviceId: getStoredWebPushDeviceId(),
    vapidEnabled,
  }
}

export async function enableBrowserNotifications(options: {
  locale: 'zh-CN' | 'en-US'
}): Promise<EnableBrowserResult> {
  if (!browserNotificationSupported()) {
    return { permission: 'denied', pushSubscribed: false, deviceId: null, channel: null }
  }
  let permission = Notification.permission
  if (permission === 'default') {
    permission = await Notification.requestPermission()
  }
  if (permission !== 'granted') {
    return { permission, pushSubscribed: false, deviceId: null, channel: null }
  }

  const deviceKey = getOrCreateWebDeviceKey()
  const info = detectBrowserDeviceInfo()
  const deviceName = formatBrowserDeviceName(info)
  let channel: 'web' | 'webpush' = 'web'
  let token = `web:${deviceKey}`
  let keys: Record<string, unknown> | undefined
  let pushSubscribed = false

  if (pushSupported()) {
    let vapidPublicKey: string | null = null
    try {
      const config = await fetchNotificationConfig()
      if (config.webPush.enabled) vapidPublicKey = config.webPush.publicKey
    } catch {
      vapidPublicKey = null
    }
    if (vapidPublicKey) {
      const registration = await getServiceWorkerRegistration()
      if (registration) {
        let subscription = await registration.pushManager.getSubscription()
        if (!subscription) {
          try {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
            })
          } catch {
            subscription = null
          }
        }
        if (subscription) {
          const endpoint = subscription.endpoint
          const p256dh = arrayBufferToBase64Url(subscription.getKey('p256dh'))
          const auth = arrayBufferToBase64Url(subscription.getKey('auth'))
          if (p256dh && auth) {
            channel = 'webpush'
            token = endpoint
            keys = { endpoint, p256dh, auth }
            pushSubscribed = true
          }
        }
      }
    }
  }

  try {
    const result = await registerNotificationDevice({
      platform: 'web',
      channel,
      token,
      ...(keys ? { keys } : {}),
      deviceKey,
      deviceCategory: 'browser',
      name: deviceName,
      browserName: info.browserName || undefined,
      browserVersion: info.browserVersion || undefined,
      osName: info.osName || undefined,
      osVersion: info.osVersion || undefined,
      timezone: currentTimeZone(),
      locale: options.locale,
      appVersion: info.browserVersion ? `${info.browserName} ${info.browserVersion}` : undefined,
    })
    setStoredWebPushDeviceId(result.device.id)
    return { permission, pushSubscribed, deviceId: result.device.id, channel }
  } catch {
    return { permission, pushSubscribed, deviceId: null, channel: null }
  }
}

export async function disableBrowserPush(): Promise<void> {
  const subscription = await getExistingPushSubscription()
  if (subscription) {
    try {
      await subscription.unsubscribe()
    } catch {
      // Ignore unsubscribe failures.
    }
  }
  const deviceId = getStoredWebPushDeviceId()
  if (deviceId) {
    try {
      await deleteNotificationDevice(deviceId)
    } catch {
      // Device may already be gone.
    }
  }
  setStoredWebPushDeviceId(null)
}

export async function revokeWebPushDeviceOnLogout(): Promise<void> {
  await disableBrowserPush()
}

export function showBrowserNotification(
  item: {
    id: string
    title: string
    body: string
    link: string | null
  },
  onClick: (link: string | null) => void,
): void {
  if (!browserNotificationSupported() || Notification.permission !== 'granted') return
  try {
    const notification = new Notification(item.title, {
      body: item.body,
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: item.id,
    })
    notification.onclick = () => {
      window.focus()
      notification.close()
      onClick(item.link)
    }
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}
