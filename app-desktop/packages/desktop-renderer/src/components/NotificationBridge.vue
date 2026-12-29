<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import { isNotificationTargeted } from '@wfnexus/desktop-shared/notifications'
import {
  ipcNotificationsConfigure,
  ipcNotificationsOnLive,
  ipcNotificationsOnOpen,
  ipcNotificationsOnScheduleFired,
  ipcNotificationsReplaceSchedule,
} from '@/ipcs'
import { useNotificationsStore } from '@/stores/notifications'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'

const toast = useToast()
const router = useRouter()
const route = useRoute()
const queryClient = useQueryClient()
const session = useSessionStore()
const preferences = usePreferencesStore()
const notifications = useNotificationsStore()
const stops: Array<() => void> = []
let syncGeneration = 0

function openLink(link: string | null) {
  if (link && link.startsWith('/')) {
    void router.push(link)
    return
  }
  void router.push({ path: '/subscriptions', query: { tab: 'records' } })
}

onMounted(() => {
  stops.push(
    ipcNotificationsOnLive((payload) => {
      const item = notifications.acceptLive(payload)
      if (item) {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] })
        if (isNotificationTargeted(item.data, notifications.deviceId)) {
          toast.add({
            title: item.title,
            description: item.body,
            color: 'primary',
          })
        }
      } else {
        void notifications.refreshUnread(preferences.realm)
      }
    }),
    ipcNotificationsOnOpen((payload) => {
      openLink(payload.link)
    }),
    ipcNotificationsOnScheduleFired(() => {
      if (session.user?.id) void notifications.refreshUnread(preferences.realm)
    }),
  )
})

async function sync(userId: string, realm: 'global' | 'cn') {
  const generation = ++syncGeneration
  try {
    await notifications.ensureDevice().catch((error) => {
      notifications.lastError = error instanceof Error ? error.message : String(error)
    })
    if (generation !== syncGeneration) return
    await ipcNotificationsConfigure({
      realm,
      userId,
      enabled: true,
      deviceId: notifications.deviceId,
    })
    await notifications.refreshUnread(realm)
    await notifications.refreshSchedule(realm)
  } catch (error) {
    if (generation !== syncGeneration) return
    notifications.lastError = error instanceof Error ? error.message : String(error)
    console.warn('[notifications] sync failed', error)
  }
}

async function stopLive(realm: 'global' | 'cn') {
  syncGeneration += 1
  try {
    await ipcNotificationsConfigure({ realm, userId: null, enabled: false, deviceId: null })
    await ipcNotificationsReplaceSchedule([])
  } catch (error) {
    console.warn('[notifications] stop failed', error)
  }
  notifications.reset()
}

watch(
  () => [session.user?.id ?? null, preferences.realm] as const,
  ([userId, realm]) => {
    if (userId) void sync(userId, realm)
    else void stopLive(realm)
  },
  { immediate: true },
)

watch(
  () => notifications.deviceId,
  (deviceId, previous) => {
    const userId = session.user?.id ?? null
    if (!userId || previous === undefined || previous === deviceId) return
    void ipcNotificationsConfigure({
      realm: preferences.realm,
      userId,
      enabled: true,
      deviceId,
    }).catch((error) => {
      notifications.lastError = error instanceof Error ? error.message : String(error)
    })
  },
)

watch(
  () => route.path,
  (path) => {
    if (path === '/subscriptions' && session.user?.id)
      void notifications.refreshUnread(preferences.realm)
  },
)

onBeforeUnmount(() => {
  for (const stop of stops.splice(0)) stop()
})
</script>

<template>
  <span class="hidden" aria-hidden="true" />
</template>
