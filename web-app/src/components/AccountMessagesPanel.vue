<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  fetchMessages,
  markAllMessagesRead,
  markMessageRead,
  type MessageItem,
  type MessageKind,
} from '@/api/messages'
import { resolveMessageLink } from '@/lib/messageLink'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const { data: session } = useQuery(sessionQueryOptions)
const userId = computed(() => session.value?.user?.id ?? null)

const status = ref<'all' | 'unread'>('all')
const page = ref(1)
const pendingIds = ref<Set<string>>(new Set())
const markingAll = ref(false)

watch(status, () => {
  page.value = 1
})

const messagesQuery = useQuery({
  queryKey: computed(() => ['messages', userId.value, status.value, page.value]),
  queryFn: () => fetchMessages({ page: page.value, status: status.value }),
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const data = computed(() => messagesQuery.data.value ?? null)

const kindColors: Record<MessageKind, 'primary' | 'success' | 'warning' | 'neutral' | 'secondary' | 'error'> = {
  system: 'primary',
  announcement: 'secondary',
  order: 'success',
  community: 'warning',
  security: 'error',
}

function kindLabel(kind: MessageKind): string {
  const key = `settings.messages.kinds.${kind}`
  return t(key)
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function internalLink(raw: string | null | undefined): string | null {
  const target = resolveMessageLink(raw)
  return target?.kind === 'internal' ? target.href : null
}

async function toggleRead(item: MessageItem) {
  if (pendingIds.value.has(item.id)) return
  pendingIds.value = new Set([...pendingIds.value, item.id])
  try {
    await markMessageRead(item.id, !item.read)
    await queryClient.invalidateQueries({ queryKey: ['messages', userId.value] })
  } catch {
    toast.add({
      title: t('settings.messages.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    const next = new Set(pendingIds.value)
    next.delete(item.id)
    pendingIds.value = next
  }
}

async function markAllRead() {
  if (markingAll.value) return
  markingAll.value = true
  try {
    await markAllMessagesRead()
    await queryClient.invalidateQueries({ queryKey: ['messages', userId.value] })
  } catch {
    toast.add({
      title: t('settings.messages.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    markingAll.value = false
  }
}

function goPage(next: number) {
  if (next < 1 || (data.value && next > data.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-4" data-testid="account-messages-panel">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('settings.messages.title') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('settings.messages.description') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div
          class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
          role="group"
        >
          <button
            type="button"
            class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
            :class="status === 'all' ? 'bg-primary text-inverted shadow-sm' : 'text-muted hover:text-highlighted'"
            :aria-pressed="status === 'all'"
            data-testid="messages-filter-all"
            @click="status = 'all'"
          >
            {{ t('settings.messages.all') }}
          </button>
          <button
            type="button"
            class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
            :class="status === 'unread' ? 'bg-primary text-inverted shadow-sm' : 'text-muted hover:text-highlighted'"
            :aria-pressed="status === 'unread'"
            data-testid="messages-filter-unread"
            @click="status = 'unread'"
          >
            {{ t('settings.messages.unread') }}
          </button>
        </div>
        <UButton
          v-if="data && data.unreadCount > 0"
          variant="outline"
          color="neutral"
          size="sm"
          :loading="markingAll"
          :disabled="markingAll"
          data-testid="messages-read-all"
          @click="markAllRead"
        >
          {{ t('settings.messages.markAllRead') }}
        </UButton>
      </div>
    </div>

    <p v-if="data" class="text-xs text-muted" data-testid="messages-summary">
      {{ t('settings.messages.totalCount', { total: data.total }) }} ·
      {{ t('settings.messages.unreadCount', { count: data.unreadCount }) }}
    </p>

    <UCard v-if="messagesQuery.isPending.value">
      <p class="text-sm text-muted">{{ t('settings.messages.loading') }}</p>
    </UCard>

    <UCard v-else-if="messagesQuery.isError.value">
      <div class="space-y-3">
        <UAlert color="error" variant="subtle" :description="t('settings.messages.loadFailed')" />
        <UButton variant="outline" color="neutral" size="sm" @click="messagesQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <div v-if="data.items.length" class="space-y-3">
        <article
          v-for="item in data.items"
          :key="item.id"
          class="rounded-xl border border-default p-4 transition-colors"
          :class="item.read ? 'bg-default' : 'border-primary/30 bg-primary/[0.03]'"
          data-testid="message-item"
          :data-message-read="item.read ? 'true' : 'false'"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  v-if="!item.read"
                  class="size-2 shrink-0 rounded-full bg-primary"
                  :aria-label="t('settings.messages.unreadBadge')"
                />
                <UBadge :color="kindColors[item.kind]" variant="soft" size="sm">
                  {{ kindLabel(item.kind) }}
                </UBadge>
                <h3 class="min-w-0 text-sm font-semibold text-highlighted">{{ item.title }}</h3>
              </div>
              <p class="mt-2 text-sm leading-6 whitespace-pre-line text-toned">{{ item.body }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span>{{ formatDate(item.createdAt) }}</span>
                <span v-if="item.read && item.readAt">
                  {{ t('settings.messages.read') }} · {{ formatDate(item.readAt) }}
                </span>
                <RouterLink
                  v-if="internalLink(item.link)"
                  :to="internalLink(item.link) ?? ''"
                  class="font-medium text-primary hover:underline"
                >
                  {{ t('worldstate.panels.viewDetail') }}
                </RouterLink>
              </div>
            </div>
            <UButton
              variant="outline"
              color="neutral"
              size="xs"
              class="shrink-0"
              :loading="pendingIds.has(item.id)"
              :disabled="pendingIds.has(item.id)"
              :data-testid="`message-toggle-${item.id}`"
              @click="toggleRead(item)"
            >
              {{ item.read ? t('settings.messages.markUnread') : t('settings.messages.markRead') }}
            </UButton>
          </div>
        </article>
      </div>

      <p v-else class="rounded-xl border border-dashed border-default px-4 py-8 text-center text-sm text-muted">
        {{ status === 'unread' ? t('settings.messages.emptyUnread') : t('settings.messages.empty') }}
      </p>

      <div
        v-if="data.totalPages > 1"
        class="flex items-center justify-between gap-2 text-sm"
      >
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          :disabled="page <= 1"
          @click="goPage(page - 1)"
        >
          {{ t('settings.messages.prevPage') }}
        </UButton>
        <span class="text-xs text-muted">
          {{ t('settings.messages.pageOf', { page: data.page, total: data.totalPages }) }}
        </span>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          :disabled="page >= data.totalPages"
          @click="goPage(page + 1)"
        >
          {{ t('settings.messages.nextPage') }}
        </UButton>
      </div>
    </template>
  </div>
</template>
