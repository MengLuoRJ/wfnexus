<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  deleteNotification,
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsQueryKey,
  type NotificationItemDto,
  type NotificationType,
} from '@/api/notifications'
import { openNotificationLink } from '@/lib/notificationNav'
import { useNotificationsStore } from '@/stores/notifications'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const notificationsStore = useNotificationsStore()

useHead({ title: computed(() => (props.embedded ? t('subscriptions.title') : t('notifications.title'))) })

const { data: session } = useQuery(sessionQueryOptions)
const userId = computed(() => session.value?.user?.id ?? null)
const status = ref<'all' | 'unread'>('all')
const page = ref(1)
const pendingIds = ref<Set<string>>(new Set())
const markingAll = ref(false)

watch(status, () => {
  page.value = 1
})

const query = useQuery({
  queryKey: computed(() =>
    notificationsQueryKey(preferences.realm, userId.value ?? 'anonymous', status.value, page.value),
  ),
  queryFn: () =>
    fetchNotifications({
      realm: preferences.realm,
      page: page.value,
      status: status.value,
    }),
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const data = computed(() => query.data.value ?? null)
const items = computed(() => data.value?.items ?? [])

watch(
  () => data.value?.unreadCount,
  (count) => {
    if (typeof count === 'number') notificationsStore.setUnreadCount(count)
  },
)

const TYPE_ICONS: Record<NotificationType, string> = {
  cycle: 'i-tabler-sun-moon',
  task: 'i-tabler-checklist',
  calendarSeason: 'i-tabler-calendar-event',
  voidTrader: 'i-tabler-shopping-cart',
  weaponShop: 'i-tabler-sword',
  darvo: 'i-tabler-discount',
  arbitration: 'i-tabler-gavel',
  fissure: 'i-tabler-sparkles',
  bountyRotation: 'i-tabler-target-arrow',
  alert: 'i-tabler-alert-triangle',
  invasion: 'i-tabler-swords',
  event: 'i-tabler-flag',
  sentientOutpost: 'i-tabler-radar',
  test: 'i-tabler-bell',
}

function typeLabel(type: NotificationType): string {
  return type === 'test' ? t('notifications.typeTest') : t(`subscriptions.types.${type}`)
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

async function syncUnread() {
  try {
    const result = await fetchUnreadNotificationCount(preferences.realm)
    notificationsStore.setUnreadCount(result.unreadCount)
  } catch {
    // Unread badge sync is best effort.
  }
}

async function invalidate() {
  await queryClient.invalidateQueries({
    queryKey: ['notifications', preferences.realm, userId.value],
  })
  await syncUnread()
}

function setPending(id: string, pending: boolean) {
  const next = new Set(pendingIds.value)
  if (pending) next.add(id)
  else next.delete(id)
  pendingIds.value = next
}

async function openItem(item: NotificationItemDto) {
  if (!item.read) {
    try {
      await markNotificationRead(item.id, true)
      await invalidate()
    } catch {
      // Navigation should not be blocked by the read state update.
    }
  }
  if (item.link) openNotificationLink(router, item.link)
}

async function toggleRead(item: NotificationItemDto) {
  if (pendingIds.value.has(item.id)) return
  setPending(item.id, true)
  try {
    await markNotificationRead(item.id, !item.read)
    await invalidate()
  } catch {
    toast.add({
      title: t('notifications.actionFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setPending(item.id, false)
  }
}

async function removeItem(item: NotificationItemDto) {
  if (pendingIds.value.has(item.id)) return
  setPending(item.id, true)
  try {
    await deleteNotification(item.id)
    await invalidate()
  } catch {
    toast.add({
      title: t('notifications.actionFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setPending(item.id, false)
  }
}

async function markAllRead() {
  if (markingAll.value) return
  markingAll.value = true
  try {
    await markAllNotificationsRead(preferences.realm)
    notificationsStore.setUnreadCount(0)
    await invalidate()
  } catch {
    toast.add({
      title: t('notifications.actionFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    markingAll.value = false
  }
}

function goPage(next: number) {
  const totalPages = data.value?.totalPages ?? 1
  if (next < 1 || next > totalPages) return
  page.value = next
}
</script>

<template>
  <div class="space-y-5" data-testid="notifications-view">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div v-if="!embedded">
        <h1 class="text-2xl font-semibold text-highlighted">{{ t('notifications.title') }}</h1>
        <p class="mt-1 text-sm text-muted">{{ t('notifications.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5" role="group">
          <UButton
            type="button"
            size="xs"
            class="rounded-full"
            :color="status === 'all' ? 'primary' : 'neutral'"
            :variant="status === 'all' ? 'solid' : 'ghost'"
            :aria-pressed="status === 'all'"
            data-testid="notifications-filter-all"
            @click="status = 'all'"
          >
            {{ t('notifications.filterAll') }}
          </UButton>
          <UButton
            type="button"
            size="xs"
            class="rounded-full"
            :color="status === 'unread' ? 'primary' : 'neutral'"
            :variant="status === 'unread' ? 'solid' : 'ghost'"
            :aria-pressed="status === 'unread'"
            data-testid="notifications-filter-unread"
            @click="status = 'unread'"
          >
            {{ t('notifications.filterUnread') }}
          </UButton>
        </div>
        <UButton
          v-if="!embedded"
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-bell"
          :to="{ name: 'subscriptions' }"
          data-testid="notifications-go-subscriptions"
        >
          {{ t('notifications.subscriptionsLink') }}
        </UButton>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-checks"
          :loading="markingAll"
          :disabled="(data?.unreadCount ?? 0) === 0"
          data-testid="notifications-mark-all"
          @click="markAllRead"
        >
          {{ t('notifications.markAllRead') }}
        </UButton>
      </div>
    </div>

    <UAlert
      v-if="query.isError.value"
      color="error"
      icon="i-tabler-alert-circle"
      :title="t('notifications.loadFailed')"
      :actions="[{ label: t('notifications.retry'), onClick: () => query.refetch() }]"
    />

    <UCard v-else :ui="{ body: 'p-0 sm:p-0' }">
      <div v-if="query.isPending.value" class="space-y-3 p-5">
        <div v-for="index in 3" :key="index" class="h-16 animate-pulse rounded-lg bg-elevated" />
      </div>
      <div
        v-else-if="items.length === 0"
        class="flex flex-col items-center gap-2 px-5 py-12 text-center"
        data-testid="notifications-empty"
      >
        <UIcon name="i-tabler-bell-off" class="size-8 text-muted" />
        <p class="text-sm font-medium text-highlighted">
          {{ status === 'unread' ? t('notifications.emptyUnread') : t('notifications.empty') }}
        </p>
        <p class="text-xs text-muted">{{ t('notifications.emptyHint') }}</p>
        <UButton
          size="sm"
          class="mt-2"
          :to="{ name: 'subscriptions' }"
          icon="i-tabler-bell-ringing"
        >
          {{ t('notifications.createSubscription') }}
        </UButton>
      </div>
      <ul v-else class="divide-y divide-default">
        <li
          v-for="item in items"
          :key="item.id"
          class="flex items-start gap-3 px-4 py-3.5 transition-colors sm:px-5"
          :class="item.read ? '' : 'bg-primary/[0.04]'"
          :data-testid="`notification-item-${item.id}`"
        >
          <span
            class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl"
            :class="item.read ? 'bg-elevated text-muted' : 'bg-primary/10 text-primary'"
          >
            <UIcon :name="TYPE_ICONS[item.type] ?? 'i-tabler-bell'" class="size-4" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge color="neutral" variant="soft" size="sm">{{ typeLabel(item.type) }}</UBadge>
              <span v-if="!item.read" class="size-2 rounded-full bg-primary" :aria-label="t('notifications.unread')" />
              <span class="text-xs text-muted">{{ formatDate(item.createdAt) }}</span>
            </div>
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              block
              class="mt-1 h-auto max-w-full justify-start p-0 text-left font-normal"
              :class="item.link ? 'cursor-pointer' : 'cursor-default'"
              @click="openItem(item)"
            >
              <span class="block w-full whitespace-normal">
                <span class="block text-sm font-semibold text-highlighted">
                  {{ item.title }}
                </span>
                <span class="mt-0.5 block text-sm leading-5 text-muted">{{ item.body }}</span>
              </span>
            </UButton>
            <div v-if="item.data.todo" class="mt-2 flex flex-wrap items-center gap-2">
              <UButton
                size="xs"
                variant="outline"
                color="primary"
                icon="i-tabler-checklist"
                :to="{ name: 'planning', query: { tab: 'todos' } }"
              >
                {{ t('notifications.openTodo') }}
              </UButton>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <UButton
              variant="ghost"
              color="neutral"
              size="xs"
              :icon="item.read ? 'i-tabler-mail' : 'i-tabler-mail-opened'"
              :aria-label="item.read ? t('notifications.markUnread') : t('notifications.markRead')"
              :loading="pendingIds.has(item.id)"
              :data-testid="`notification-toggle-${item.id}`"
              @click="toggleRead(item)"
            />
            <UButton
              variant="ghost"
              color="neutral"
              size="xs"
              icon="i-tabler-trash"
              :aria-label="t('notifications.delete')"
              :disabled="pendingIds.has(item.id)"
              :data-testid="`notification-delete-${item.id}`"
              @click="removeItem(item)"
            />
          </div>
        </li>
      </ul>
      <div
        v-if="(data?.totalPages ?? 1) > 1"
        class="flex items-center justify-between gap-2 border-t border-default px-4 py-3 sm:px-5"
      >
        <span class="text-xs text-muted">
          {{ t('notifications.pageInfo', { page: data?.page ?? 1, total: data?.totalPages ?? 1 }) }}
        </span>
        <div class="flex items-center gap-1.5">
          <UButton
            variant="outline"
            color="neutral"
            size="xs"
            icon="i-tabler-chevron-left"
            :disabled="page <= 1"
            :aria-label="t('notifications.prevPage')"
            @click="goPage(page - 1)"
          />
          <UButton
            variant="outline"
            color="neutral"
            size="xs"
            icon="i-tabler-chevron-right"
            :disabled="page >= (data?.totalPages ?? 1)"
            :aria-label="t('notifications.nextPage')"
            @click="goPage(page + 1)"
          />
        </div>
      </div>
    </UCard>
  </div>
</template>
