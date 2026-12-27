<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'
import { sessionQueryOptions } from '@/api/auth'
import { http } from '@/api/http'
import {
  fetchUnreadNotificationCount,
  type NotificationItemDto,
} from '@/api/notifications'
import { openNotificationLink } from '@/lib/notificationNav'
import {
  enableBrowserNotifications,
  getStoredWebPushDeviceId,
  showBrowserNotification,
} from '@/lib/webPush'
import { useNotificationsStore } from '@/stores/notifications'
import { usePreferencesStore } from '@/stores/preferences'

const { data: session } = useQuery(sessionQueryOptions)
const userId = computed(() => session.value?.user?.id ?? null)
const preferences = usePreferencesStore()
const store = useNotificationsStore()
const queryClient = useQueryClient()
const router = useRouter()

let source: EventSource | null = null
let pollTimer: number | undefined
let currentKey = ''

function isCurrentDeviceTargeted(item: NotificationItemDto): boolean {
  if (item.data?.broadcast === true) return true
  const deviceIds = item.data?.deviceIds
  if (!Array.isArray(deviceIds)) return false
  const currentDeviceId = getStoredWebPushDeviceId()
  return Boolean(currentDeviceId && deviceIds.includes(currentDeviceId))
}

async function loadUnread(realm: 'global' | 'cn', key: string): Promise<void> {
  try {
    const result = await fetchUnreadNotificationCount(realm)
    if (currentKey === key) store.setUnreadCount(result.unreadCount)
  } catch {
    // Unread badge is supplementary; live events and the notification page still work.
  }
}

function handleLiveNotification(item: NotificationItemDto): void {
  if (item.realm !== preferences.realm) return
  void queryClient.invalidateQueries({ queryKey: ['notifications', item.realm] })
  if (!item.read) {
    void loadUnread(item.realm, currentKey)
  }
  if (!isCurrentDeviceTargeted(item)) return
  store.enqueueToast(item)
  showBrowserNotification(item, (link) => openNotificationLink(router, link))
}

function handleServiceWorkerMessage(event: MessageEvent): void {
  const data = event.data as { type?: unknown; link?: unknown } | null
  if (!data || typeof data.type !== 'string') return
  if (data.type === 'notification-click' && typeof data.link === 'string') {
    openNotificationLink(router, data.link)
    return
  }
  if (data.type === 'push-subscription-change') {
    void enableBrowserNotifications({
      locale: preferences.locale === 'en-US' ? 'en-US' : 'zh-CN',
    })
  }
}

function stop(): void {
  if (source) {
    source.close()
    source = null
  }
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer)
    pollTimer = undefined
  }
  store.setSseConnected(false)
}

function start(userIdValue: string, realm: 'global' | 'cn'): void {
  const key = `${userIdValue}:${realm}`
  currentKey = key
  stop()
  store.reset()
  void loadUnread(realm, key)
  const baseUrl = http.defaults.baseURL ?? ''
  source = new EventSource(`${baseUrl}/api/v1/notifications/stream?realm=${realm}`, {
    withCredentials: true,
  })
  source.onopen = () => store.setSseConnected(true)
  source.onerror = () => store.setSseConnected(false)
  source.addEventListener('connected', () => store.setSseConnected(true))
  source.addEventListener('notification', (event) => {
    try {
      const item = JSON.parse((event as MessageEvent).data) as NotificationItemDto
      handleLiveNotification(item)
    } catch {
      // Ignore malformed events.
    }
  })
  pollTimer = window.setInterval(() => {
    if (currentKey === key) void loadUnread(realm, key)
  }, 60_000)
}

watch(
  [userId, () => preferences.realm],
  ([id, realm]) => {
    if (!id) {
      currentKey = ''
      stop()
      store.reset()
      return
    }
    start(id, realm)
  },
  { immediate: true },
)

onMounted(() => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage)
  }
})

onBeforeUnmount(() => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage)
  }
  stop()
})
</script>

<template><span class="hidden" aria-hidden="true" /></template>
