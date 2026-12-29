import { app, Notification } from 'electron'
import os from 'node:os'
import { z } from 'zod'
import { resolveServerApiBase } from '@wfnexus/desktop-shared/config/server'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import { isNotificationTargeted } from '@wfnexus/desktop-shared/notifications'
import type {
  AppRealm,
  NotificationDeviceInfo,
  NotificationLiveContext,
  NotificationOpenPayload,
} from '@wfnexus/desktop-shared/types/desktop.type'
import { getAuthToken, onAuthTokenChanged } from '../auth/auth'
import { getSettings } from '../settings/settings'
import { ipcHandle, invalidArgument } from '../../utils/ipc-util'
import { getMainWebContents, restoreOrCreateMainWindow, sendToMainWindow } from '../window'
import { resolveResourcePath } from '../app/paths'
import { reportError } from '../logging'
import { IS_DEV } from '../../utils/dev'

const MAX_SCHEDULE_ENTRIES = 200
const MAX_TIMER_MS = 2_147_483_647
const NATIVE_DEDUPE_MS = 5 * 60_000
const RECONNECT_MIN_MS = 1_000
const RECONNECT_MAX_MS = 30_000

const scheduleSchema = z
  .array(
    z
      .object({
        key: z.string().min(1).max(200),
        triggerAt: z.string().min(1).max(80),
        title: z.string().min(1).max(200),
        body: z.string().max(1000),
        link: z.string().max(500).nullable(),
      })
      .strict(),
  )
  .max(MAX_SCHEDULE_ENTRIES)

const contextSchema = z
  .object({
    realm: z.enum(['global', 'cn']),
    userId: z.string().min(1).max(200).nullable(),
    enabled: z.boolean(),
    deviceId: z.string().min(1).max(200).nullable(),
  })
  .strict()

let context: NotificationLiveContext = {
  realm: 'global',
  userId: null,
  enabled: true,
  deviceId: null,
}
let controller: AbortController | null = null
let retryTimer: NodeJS.Timeout | null = null
let retryDelay = RECONNECT_MIN_MS
let streamKey = ''
let disposed = false
const scheduleTimers = new Map<string, NodeJS.Timeout>()
const activeNotifications = new Set<Notification>()
const recentNativeKeys = new Map<string, number>()

function liveNotificationKey(item: unknown): string | null {
  const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
  const data =
    record?.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : null
  const subscriptionId = typeof data?.subscriptionId === 'string' ? data.subscriptionId : ''
  const eventKey = typeof data?.eventKey === 'string' ? data.eventKey : ''
  return subscriptionId && eventKey ? `${subscriptionId}:${eventKey}` : null
}

function markNativeKey(key: string | null): boolean {
  const now = Date.now()
  for (const [entry, expiresAt] of recentNativeKeys) {
    if (expiresAt <= now) recentNativeKeys.delete(entry)
  }
  if (!key) return true
  const existing = recentNativeKeys.get(key)
  if (existing !== undefined && existing > now) return false
  recentNativeKeys.set(key, now + NATIVE_DEDUPE_MS)
  return true
}

function apiBase(): string {
  return resolveServerApiBase(IS_DEV, import.meta.env.VITE_API_URL as string | undefined)
}

function showNativeNotification(title: string, body: string, link: string | null): void {
  if (!Notification.isSupported()) return
  try {
    const notification = new Notification({
      title,
      body,
      icon: resolveResourcePath('tray.png'),
      silent: false,
      timeoutType: 'default',
    })
    activeNotifications.add(notification)
    const release = () => activeNotifications.delete(notification)
    notification.on('click', () => {
      release()
      void openFromNotification(link)
    })
    notification.on('close', release)
    notification.on('failed', (_event, error) => {
      release()
      reportError(error, 'notification-native')
    })
    notification.show()
  } catch (error) {
    reportError(error, 'notification-show')
  }
}

function emitLive(item: unknown): void {
  const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
  const title = typeof record?.title === 'string' ? record.title : null
  const body = typeof record?.body === 'string' ? record.body : ''
  const link = typeof record?.link === 'string' ? record.link : null
  const targeted = isNotificationTargeted(record?.data, context.deviceId)
  if (
    title &&
    getSettings().notificationsEnabled &&
    targeted &&
    markNativeKey(liveNotificationKey(item))
  ) {
    showNativeNotification(title, body, link)
  }
  // Records and unread badges are account-scoped, so always notify the renderer.
  getMainWebContents()?.send('notifications:live', item)
  if (!getMainWebContents()) sendToMainWindow('notifications:live', item)
}

async function openFromNotification(link: string | null): Promise<void> {
  try {
    await restoreOrCreateMainWindow(true)
    sendToMainWindow('notifications:open', { link } satisfies NotificationOpenPayload)
  } catch (error) {
    reportError(error, 'notification-open')
  }
}

function stopStream(): void {
  if (controller) {
    controller.abort()
    controller = null
  }
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
}

function scheduleReconnect(key: string): void {
  if (disposed || retryTimer) return
  retryTimer = setTimeout(() => {
    retryTimer = null
    if (key === streamKey) void connectStream()
  }, retryDelay)
  retryDelay = Math.min(RECONNECT_MAX_MS, retryDelay * 2)
}

function handleSseBlock(block: string): void {
  let eventName = 'message'
  const dataLines: string[] = []
  for (const rawLine of block.split(/\r?\n/)) {
    if (!rawLine || rawLine.startsWith(':')) continue
    const colon = rawLine.indexOf(':')
    const field = colon < 0 ? rawLine : rawLine.slice(0, colon)
    let value = colon < 0 ? '' : rawLine.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') eventName = value
    else if (field === 'data') dataLines.push(value)
  }
  if (eventName === 'connected') {
    retryDelay = RECONNECT_MIN_MS
    return
  }
  if (eventName !== 'notification' || dataLines.length === 0) return
  try {
    emitLive(JSON.parse(dataLines.join('\n')))
  } catch (error) {
    reportError(error, 'notification-sse-json')
  }
}

async function connectStream(): Promise<void> {
  const token = getAuthToken()
  if (!token || !context.userId || !context.enabled || disposed) return
  const key = `${context.realm}:${context.userId}`
  if (streamKey !== key) {
    streamKey = key
    retryDelay = RECONNECT_MIN_MS
  }
  const current = new AbortController()
  controller = current
  try {
    const response = await fetch(
      `${apiBase()}/api/v1/notifications/stream?realm=${encodeURIComponent(context.realm)}`,
      {
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
          'X-WFN-Client': 'app-desktop',
        },
        signal: current.signal,
        cache: 'no-store',
      },
    )
    if (!response.ok || !response.body) {
      throw new Error(`Notification stream failed: HTTP ${response.status}`)
    }
    retryDelay = RECONNECT_MIN_MS
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      let separator = buffer.indexOf('\n\n')
      while (separator >= 0) {
        const block = buffer.slice(0, separator)
        buffer = buffer.slice(separator + 2)
        handleSseBlock(block)
        separator = buffer.indexOf('\n\n')
      }
    }
    if (!current.signal.aborted) scheduleReconnect(key)
  } catch (error) {
    if (!current.signal.aborted) {
      if (IS_DEV) console.warn('[notifications] stream error', error)
      scheduleReconnect(key)
    }
  } finally {
    if (controller === current) controller = null
  }
}

function restartStream(): void {
  stopStream()
  streamKey = ''
  retryDelay = RECONNECT_MIN_MS
  void connectStream()
}

function configure(contextPatch: NotificationLiveContext): NotificationLiveContext {
  const parsed = contextSchema.safeParse(contextPatch)
  if (!parsed.success) invalidArgument('Invalid notification live context.')
  const previous = context
  context = parsed.data as NotificationLiveContext
  const streamChanged =
    previous.realm !== context.realm ||
    previous.userId !== context.userId ||
    previous.enabled !== context.enabled
  if (streamChanged) restartStream()
  return { ...context }
}

export function showSystemNotification(
  title: string,
  body: string,
  link: string | null = null,
): true {
  if (typeof title !== 'string' || !title.trim() || title.length > 200)
    invalidArgument('Invalid notification title.')
  if (typeof body !== 'string' || body.length > 1000) invalidArgument('Invalid notification body.')
  if (link !== null && (typeof link !== 'string' || !link.startsWith('/') || link.length > 500)) {
    invalidArgument('Notification link must be an app-relative path.')
  }
  showNativeNotification(title.trim(), body, link)
  return true
}

function replaceSchedule(value: unknown): number {
  const parsed = scheduleSchema.safeParse(value)
  if (!parsed.success) {
    throw new AppError(ERRORS.SCHEDULE_INVALID, { message: parsed.error.issues[0]?.message })
  }
  for (const timer of scheduleTimers.values()) clearTimeout(timer)
  scheduleTimers.clear()
  const now = Date.now()
  let scheduled = 0
  for (const entry of parsed.data) {
    const triggerAt = Date.parse(entry.triggerAt)
    if (!Number.isFinite(triggerAt) || triggerAt <= now) continue
    const delay = triggerAt - now
    // Re-evaluate later reminders on the next app launch; timers beyond 32-bit limits are not safe.
    if (delay > MAX_TIMER_MS) continue
    const timer = setTimeout(() => {
      scheduleTimers.delete(entry.key)
      if (getSettings().notificationsEnabled && markNativeKey(entry.key)) {
        showNativeNotification(entry.title, entry.body, entry.link)
      }
      getMainWebContents()?.send('notifications:schedule-fired', {
        link: entry.link,
      } satisfies NotificationOpenPayload)
    }, delay)
    scheduleTimers.set(entry.key, timer)
    scheduled += 1
  }
  return scheduled
}

function getDeviceInfo(): NotificationDeviceInfo {
  const platformName =
    process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux'
  return {
    platform: 'desktop',
    name: `${os.hostname()} · ${platformName}`.slice(0, 120),
    osName: platformName,
    osVersion: os.release(),
    appVersion: app.getVersion(),
  }
}

function setBadge(count: number): true {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0 || count > 9999) {
    invalidArgument('Badge count must be a non-negative number.')
  }
  try {
    app.setBadgeCount(Math.floor(count))
  } catch (error) {
    if (IS_DEV) console.warn('[notifications] badge unsupported', error)
  }
  return true
}

export function initNotificationsModule(): void {
  ipcHandle('notifications:get-device-info', () => getDeviceInfo(), { source: 'main' })
  ipcHandle('notifications:configure', (value) => configure(value as NotificationLiveContext), {
    source: 'main',
  })
  ipcHandle(
    'notifications:show',
    (title, body, link) =>
      showSystemNotification(title as string, body as string, (link ?? null) as string | null),
    { source: 'main' },
  )
  ipcHandle('notifications:replace-schedule', (items) => replaceSchedule(items), { source: 'main' })
  ipcHandle('notifications:set-badge', (count) => setBadge(count as number), { source: 'main' })
  onAuthTokenChanged(() => restartStream())
  ipcHandle('notifications:get-context', () => ({ ...context }), { source: 'main' })
}

export function disposeNotificationsModule(): void {
  disposed = true
  stopStream()
  for (const timer of scheduleTimers.values()) clearTimeout(timer)
  scheduleTimers.clear()
  for (const notification of activeNotifications) notification.close()
  activeNotifications.clear()
  recentNativeKeys.clear()
}

export function notificationRealm(): AppRealm {
  return context.realm
}
