<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  fetchAdminFeedback,
  replyAdminFeedback,
  setAdminFeedbackStatus,
  type FeedbackItem,
} from '@/api/admin'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const status = ref<'open' | 'resolved' | 'all'>('open')
const page = ref(1)
const actingId = ref<string | null>(null)
const replyBodies = reactive<Record<string, string>>({})
const resolveOnReply = reactive<Record<string, boolean>>({})

const statusOptions = computed(() => [
  { value: 'open', label: t('adminCenter.tickets.statusOpen') },
  { value: 'resolved', label: t('adminCenter.tickets.statusResolved') },
  { value: 'all', label: t('adminCenter.tickets.statusAll') },
])

const ticketsQuery = useQuery({
  queryKey: computed(() => ['admin-feedback', status.value, page.value]),
  queryFn: () => fetchAdminFeedback(status.value, page.value),
  retry: 1,
})
const data = computed(() => ticketsQuery.data.value ?? null)
const items = computed(() => data.value?.items ?? [])

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function categoryLabel(category: string) {
  const key = `adminCenter.tickets.categories.${category}`
  const label = t(key)
  return label === key ? category : label
}

async function reply(ticket: FeedbackItem) {
  if (actingId.value) return
  const body = (replyBodies[ticket.id] ?? '').trim()
  if (!body) {
    toast.add({
      title: t('adminCenter.tickets.replyRequired'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
    return
  }
  actingId.value = ticket.id
  try {
    await replyAdminFeedback(ticket.id, { body, resolve: Boolean(resolveOnReply[ticket.id]) })
    replyBodies[ticket.id] = ''
    resolveOnReply[ticket.id] = false
    toast.add({
      title: t('adminCenter.tickets.repliedToast'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['admin-feedback'] })
  } catch {
    toast.add({
      title: t('adminCenter.tickets.failed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    actingId.value = null
  }
}

async function toggleStatus(ticket: FeedbackItem) {
  if (actingId.value) return
  actingId.value = ticket.id
  try {
    await setAdminFeedbackStatus(ticket.id, ticket.status === 'open' ? 'resolved' : 'open')
    toast.add({
      title: t('adminCenter.tickets.statusUpdated'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['admin-feedback'] })
  } catch {
    toast.add({
      title: t('adminCenter.tickets.failed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    actingId.value = null
  }
}

function goPage(next: number) {
  if (next < 1 || (data.value && next > data.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-5" data-testid="admin-tickets-panel">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('adminCenter.tickets.title') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('adminCenter.tickets.description') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <label for="admin-feedback-status" class="text-xs text-muted">
          {{ t('adminCenter.tickets.statusFilter') }}
        </label>
        <USelect
          id="admin-feedback-status"
          v-model="status"
          :items="statusOptions"
          value-key="value"
          label-key="label"
          size="sm"
          class="w-32"
          data-testid="admin-feedback-status-filter"
          @update:model-value="page = 1"
        />
      </div>
    </div>

    <p v-if="ticketsQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
    <UAlert
      v-else-if="ticketsQuery.isError.value"
      color="error"
      variant="subtle"
      :description="t('adminCenter.common.loadFailed')"
    />
    <p
      v-else-if="items.length === 0"
      class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
      data-testid="admin-tickets-empty"
    >
      {{ t('adminCenter.tickets.empty') }}
    </p>
    <div v-else class="space-y-4" data-testid="admin-tickets-list">
      <div
        v-for="ticket in items"
        :key="ticket.id"
        class="space-y-3 rounded-xl border border-default p-4"
        data-testid="admin-ticket-card"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-semibold text-highlighted">{{ ticket.subject }}</h3>
              <UBadge :color="ticket.status === 'open' ? 'warning' : 'success'" variant="soft" size="sm">
                {{
                  ticket.status === 'open'
                    ? t('adminCenter.tickets.statusOpen')
                    : t('adminCenter.tickets.statusResolved')
                }}
              </UBadge>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ categoryLabel(ticket.category) }}
              </UBadge>
            </div>
            <p class="mt-1 text-xs text-muted">
              {{ ticket.submitterEmail }} · {{ formatDate(ticket.createdAt) }}
            </p>
          </div>
          <UButton
            variant="outline"
            color="neutral"
            size="xs"
            :loading="actingId === ticket.id"
            :disabled="Boolean(actingId)"
            data-testid="admin-ticket-toggle-status"
            @click="toggleStatus(ticket)"
          >
            {{
              ticket.status === 'open'
                ? t('adminCenter.tickets.markResolved')
                : t('adminCenter.tickets.reopen')
            }}
          </UButton>
        </div>

        <p class="rounded-lg border border-default bg-elevated/30 p-3 text-sm whitespace-pre-wrap text-toned">
          {{ ticket.body }}
        </p>

        <div v-if="ticket.replies.length" class="space-y-2" data-testid="admin-ticket-replies">
          <div
            v-for="item in ticket.replies"
            :key="item.id"
            class="rounded-lg border border-primary/20 bg-primary/[0.03] p-3"
          >
            <p class="text-xs text-muted">
              {{ item.byName || item.byEmail }} · {{ formatDate(item.createdAt) }}
            </p>
            <p class="mt-1 text-sm whitespace-pre-wrap text-highlighted">{{ item.body }}</p>
          </div>
        </div>

        <div class="space-y-2 border-t border-default pt-3">
          <UFormField :label="t('adminCenter.tickets.replyLabel')">
            <UTextarea
              v-model="replyBodies[ticket.id]"
              :rows="3"
              maxlength="2000"
              class="w-full"
              :placeholder="t('adminCenter.tickets.replyPlaceholder')"
              data-testid="admin-ticket-reply-input"
            />
          </UFormField>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <label class="inline-flex cursor-pointer items-center gap-2 text-xs text-toned">
              <input
                v-model="resolveOnReply[ticket.id]"
                type="checkbox"
                class="size-3.5 accent-[var(--ui-primary)]"
              />
              {{ t('adminCenter.tickets.resolveOnReply') }}
            </label>
            <UButton
              size="sm"
              icon="i-lucide-send"
              :loading="actingId === ticket.id"
              :disabled="Boolean(actingId)"
              data-testid="admin-ticket-reply-send"
              @click="reply(ticket)"
            >
              {{ t('adminCenter.tickets.sendReply') }}
            </UButton>
          </div>
        </div>
      </div>

      <div
        v-if="data && data.totalPages > 1"
        class="flex items-center justify-between gap-2 border-t border-default pt-3"
      >
        <span class="text-xs text-muted">
          {{ t('adminCenter.common.pageOf', { page: data.page, total: data.totalPages }) }}
        </span>
        <div class="flex gap-2">
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            :disabled="data.page <= 1"
            @click="goPage(data.page - 1)"
          >
            {{ t('adminCenter.common.prevPage') }}
          </UButton>
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            :disabled="data.page >= data.totalPages"
            @click="goPage(data.page + 1)"
          >
            {{ t('adminCenter.common.nextPage') }}
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>
