import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getActiveRealm } from '@/lib/app-context'
import { getActiveContentLang } from '@/lib/app-context'
import {
  fetchLocalSchedule,
  fetchNotificationDevices,
  fetchUnreadNotificationCount,
  registerNotificationDevice,
  type NotificationDeviceDto,
  type NotificationItemDto,
  type RegisterDeviceInput,
} from '@/api/notifications'
import {
  ipcNotificationsConfigure,
  ipcNotificationsGetDeviceInfo,
  ipcNotificationsReplaceSchedule,
  ipcNotificationsSetBadge,
} from '@/ipcs'

const DEVICE_KEY_STORAGE = 'wfnexus.desktop.deviceKey'
const DEVICE_ID_STORAGE = 'wfnexus.desktop.deviceId'

function deviceKey(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY_STORAGE)
    if (existing) return existing
    const created = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY_STORAGE, created)
    return created
  } catch {
    return `ephemeral-${crypto.randomUUID()}`
  }
}

function readDeviceId(): string | null {
  try {
    return localStorage.getItem(DEVICE_ID_STORAGE)
  } catch {
    return null
  }
}

function writeDeviceId(id: string | null): void {
  try {
    if (id) localStorage.setItem(DEVICE_ID_STORAGE, id)
    else localStorage.removeItem(DEVICE_ID_STORAGE)
  } catch {
    // Device identity still lives in server records; local cache is optional.
  }
}

export const useNotificationsStore = defineStore('notifications', () => {
  const deviceId = ref<string | null>(readDeviceId())
  const device = ref<NotificationDeviceDto | null>(null)
  const unreadCount = ref(0)
  const liveItems = ref<NotificationItemDto[]>([])
  const scheduleCount = ref(0)
  const lastError = ref<string | null>(null)

  function asItem(payload: unknown): NotificationItemDto | null {
    if (!payload || typeof payload !== 'object') return null
    const value = payload as Partial<NotificationItemDto>
    if (typeof value.id !== 'string' || typeof value.title !== 'string') return null
    return value as NotificationItemDto
  }

  function acceptLive(payload: unknown): NotificationItemDto | null {
    const item = asItem(payload)
    if (!item) return null
    liveItems.value = [item, ...liveItems.value.filter((entry) => entry.id !== item.id)].slice(
      0,
      30,
    )
    if (!item.read) unreadCount.value += 1
    void ipcNotificationsSetBadge(unreadCount.value)
    return item
  }

  async function ensureDevice(): Promise<string> {
    const key = deviceKey()
    const token = `desktop:${key}`
    const infoResult = await ipcNotificationsGetDeviceInfo()
    if (!infoResult.ok) throw infoResult.error
    const info = infoResult.data
    const response = await fetchNotificationDevices()
    const existingId = deviceId.value ?? readDeviceId()
    const existing = existingId ? response.items.find((item) => item.id === existingId) : undefined
    if (existing) {
      device.value = existing
      deviceId.value = existing.id
      return existing.id
    }
    const body: RegisterDeviceInput = {
      platform: 'desktop',
      channel: 'local',
      token,
      deviceKey: key,
      deviceCategory: 'desktop',
      name: info.name,
      manufacturer: info.osName,
      model: info.osName,
      osName: info.osName,
      osVersion: info.osVersion,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      locale: getActiveContentLang() === 'en' ? 'en-US' : 'zh-CN',
      appVersion: info.appVersion,
    }
    const registered = await registerNotificationDevice(body)
    device.value = registered.device
    deviceId.value = registered.device.id
    writeDeviceId(registered.device.id)
    return registered.device.id
  }

  async function refreshUnread(realm = getActiveRealm()): Promise<void> {
    try {
      const response = await fetchUnreadNotificationCount(realm)
      unreadCount.value = response.unreadCount
      void ipcNotificationsSetBadge(response.unreadCount)
    } catch (error) {
      lastError.value = error instanceof Error ? error.message : String(error)
    }
  }

  async function refreshSchedule(realm = getActiveRealm()): Promise<number> {
    const id = deviceId.value
    if (!id) {
      try {
        const result = await ipcNotificationsReplaceSchedule([])
        scheduleCount.value = result.ok ? result.data : 0
      } catch {
        scheduleCount.value = 0
      }
      return 0
    }
    try {
      const schedule = await fetchLocalSchedule(realm, id)
      const now = Date.now()
      const items = schedule.items
        .filter((item) => Date.parse(item.triggerAt) > now)
        .slice(0, 200)
        .map((item) => ({
          key: item.key,
          triggerAt: item.triggerAt,
          title: item.title,
          body: item.body,
          link: item.link,
        }))
      const result = await ipcNotificationsReplaceSchedule(items)
      scheduleCount.value = result.ok ? result.data : 0
      return scheduleCount.value
    } catch (error) {
      lastError.value = error instanceof Error ? error.message : String(error)
      return 0
    }
  }

  async function configureLive(
    userId: string | null,
    realm = getActiveRealm(),
    enabled = true,
  ): Promise<void> {
    await ipcNotificationsConfigure({
      realm,
      userId,
      enabled: Boolean(userId) && enabled,
      deviceId: deviceId.value,
    })
  }

  async function syncForSession(userId: string, realm = getActiveRealm()): Promise<void> {
    await ensureDevice()
    await configureLive(userId, realm, true)
    await refreshUnread(realm)
    await refreshSchedule(realm)
  }

  function reset(): void {
    unreadCount.value = 0
    liveItems.value = []
    scheduleCount.value = 0
    void ipcNotificationsSetBadge(0)
  }

  return {
    deviceId,
    device,
    unreadCount,
    liveItems,
    scheduleCount,
    lastError,
    ensureDevice,
    refreshUnread,
    refreshSchedule,
    configureLive,
    syncForSession,
    acceptLive,
    reset,
  }
})
