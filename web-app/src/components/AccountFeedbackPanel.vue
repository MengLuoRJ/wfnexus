<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  fetchMyFeedback,
  fetchMyFeedbackDetail,
  submitFeedback,
  type FeedbackItem,
} from '@/api/admin'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()

const page = ref(1)
const selectedId = ref<string | null>(null)
const createOpen = ref(false)
const submitting = ref(false)
const createError = ref('')
const form = reactive({
  category: 'bug',
  subject: '',
  body: '',
})

const categories = computed(() => [
  { value: 'bug', label: t('settings.messages.feedback.categories.bug') },
  { value: 'suggestion', label: t('settings.messages.feedback.categories.suggestion') },
  { value: 'account', label: t('settings.messages.feedback.categories.account') },
  { value: 'content', label: t('settings.messages.feedback.categories.content') },
  { value: 'other', label: t('settings.messages.feedback.categories.other') },
])

const listQuery = useQuery({
  queryKey: computed(() => ['my-feedback', page.value]),
  queryFn: () => fetchMyFeedback(page.value),
  retry: 1,
})
const data = computed(() => listQuery.data.value ?? null)
const items = computed(() => data.value?.items ?? [])

const activeId = computed(() => selectedId.value ?? items.value[0]?.id ?? null)
const activeFromList = computed(
  () => items.value.find((item) => item.id === activeId.value) ?? null,
)
const detailQuery = useQuery({
  queryKey: computed(() => ['my-feedback-detail', activeId.value]),
  queryFn: () => fetchMyFeedbackDetail(activeId.value!),
  enabled: computed(() => Boolean(activeId.value)),
  retry: 1,
})
const detail = computed<FeedbackItem | null>(
  () => detailQuery.data.value?.feedback ?? activeFromList.value ?? null,
)

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function categoryLabel(category: string) {
  const key = `settings.messages.feedback.categories.${category}`
  const label = t(key)
  return label === key ? category : label
}

function openCreate() {
  createError.value = ''
  createOpen.value = true
}

async function submit() {
  if (submitting.value) return
  createError.value = ''
  const subject = form.subject.trim()
  const body = form.body.trim()
  if (subject.length < 2) {
    createError.value = t('settings.messages.feedback.errors.subject')
    return
  }
  if (body.length < 5) {
    createError.value = t('settings.messages.feedback.errors.body')
    return
  }
  submitting.value = true
  try {
    const result = await submitFeedback({ category: form.category, subject, body })
    createOpen.value = false
    form.subject = ''
    form.body = ''
    page.value = 1
    selectedId.value = result.id
    toast.add({
      title: t('settings.messages.feedback.success'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['my-feedback'] })
    await queryClient.invalidateQueries({ queryKey: ['my-feedback-detail'] })
  } catch {
    createError.value = t('settings.messages.feedback.errors.failed')
  } finally {
    submitting.value = false
  }
}

function selectTicket(id: string) {
  selectedId.value = id
}

function goPage(next: number) {
  if (next < 1 || (data.value && next > data.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-4" data-testid="account-feedback-panel">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">
          {{ t('settings.messages.feedback.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('settings.messages.feedback.description') }}
        </p>
      </div>
      <UButton
        icon="i-tabler-message-circle-plus"
        data-testid="feedback-open-create"
        @click="openCreate"
      >
        {{ t('settings.messages.feedback.button') }}
      </UButton>
    </div>

    <p v-if="listQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
    <div v-else-if="listQuery.isError.value" class="flex items-center justify-between gap-3">
      <p class="text-sm text-error">{{ t('settings.messages.feedback.listFailed') }}</p>
      <UButton variant="outline" color="neutral" size="sm" @click="listQuery.refetch()">
        {{ t('common.retry') }}
      </UButton>
    </div>
    <UCard v-else-if="items.length === 0" data-testid="feedback-empty">
      <div class="space-y-3 py-6 text-center">
        <UIcon name="i-tabler-inbox" class="mx-auto size-10 text-muted" />
        <p class="text-sm text-muted">{{ t('settings.messages.feedback.empty') }}</p>
        <UButton icon="i-tabler-message-circle-plus" @click="openCreate">
          {{ t('settings.messages.feedback.button') }}
        </UButton>
      </div>
    </UCard>
    <div v-else class="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div class="space-y-2">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="w-full rounded-xl border border-default p-3 text-left transition-colors hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          :class="activeId === item.id ? 'border-primary/40 bg-primary/[0.04]' : ''"
          :data-testid="`feedback-list-item-${item.id}`"
          @click="selectTicket(item.id)"
        >
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 truncate text-sm font-medium text-highlighted">
              {{ item.subject }}
            </span>
            <UBadge
              :color="item.status === 'open' ? 'warning' : 'success'"
              variant="soft"
              size="sm"
              class="shrink-0"
            >
              {{
                item.status === 'open'
                  ? t('settings.messages.feedback.statusOpen')
                  : t('settings.messages.feedback.statusResolved')
              }}
            </UBadge>
          </div>
          <p class="mt-1 line-clamp-2 text-xs text-muted">{{ item.body }}</p>
          <p class="mt-2 text-[11px] text-muted">
            {{ formatDate(item.createdAt) }} ·
            {{ t('settings.messages.feedback.replyCount', { count: item.replies.length }) }}
          </p>
        </button>

        <div
          v-if="data && data.totalPages > 1"
          class="flex items-center justify-between gap-2 pt-1"
        >
          <span class="text-xs text-muted">
            {{ t('settings.messages.feedback.pageOf', { page: data.page, total: data.totalPages }) }}
          </span>
          <div class="flex gap-1.5">
            <UButton
              variant="outline"
              color="neutral"
              size="xs"
              :disabled="data.page <= 1"
              @click="goPage(data.page - 1)"
            >
              {{ t('settings.messages.feedback.prevPage') }}
            </UButton>
            <UButton
              variant="outline"
              color="neutral"
              size="xs"
              :disabled="data.page >= data.totalPages"
              @click="goPage(data.page + 1)"
            >
              {{ t('settings.messages.feedback.nextPage') }}
            </UButton>
          </div>
        </div>
      </div>

      <UCard v-if="detail" data-testid="feedback-detail">
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-base font-semibold text-highlighted">{{ detail.subject }}</h3>
              <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span>{{ categoryLabel(detail.category) }}</span>
                <span>·</span>
                <span>{{ t('settings.messages.feedback.createdAt') }}：{{ formatDate(detail.createdAt) }}</span>
              </p>
            </div>
            <UBadge
              :color="detail.status === 'open' ? 'warning' : 'success'"
              variant="soft"
              data-testid="feedback-detail-status"
            >
              {{
                detail.status === 'open'
                  ? t('settings.messages.feedback.statusOpen')
                  : t('settings.messages.feedback.statusResolved')
              }}
            </UBadge>
          </div>
        </template>

        <div class="space-y-5">
          <div>
            <p class="text-xs font-medium text-muted">{{ t('settings.messages.feedback.originalContent') }}</p>
            <p class="mt-2 rounded-lg border border-default bg-elevated/30 p-3 text-sm whitespace-pre-wrap text-toned">
              {{ detail.body }}
            </p>
          </div>

          <div>
            <p class="text-xs font-medium text-muted">{{ t('settings.messages.feedback.timelineTitle') }}</p>
            <ol class="mt-3 space-y-4 border-l border-default pl-4">
              <li class="relative">
                <span class="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-muted" />
                <p class="text-xs text-muted">{{ formatDate(detail.createdAt) }}</p>
                <p class="mt-0.5 text-sm text-toned">{{ t('settings.messages.feedback.timelineSubmitted') }}</p>
              </li>
              <li
                v-for="reply in detail.replies"
                :key="reply.id"
                class="relative"
                data-testid="feedback-reply-item"
              >
                <span class="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary" />
                <p class="text-xs text-muted">
                  {{ formatDate(reply.createdAt) }} · {{ reply.byName || reply.byEmail }}
                </p>
                <p class="mt-1 rounded-lg border border-primary/20 bg-primary/[0.04] p-3 text-sm whitespace-pre-wrap text-highlighted">
                  {{ reply.body }}
                </p>
              </li>
              <li v-if="detail.status === 'resolved'" class="relative" data-testid="feedback-resolved-event">
                <span class="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-success" />
                <p class="text-sm text-toned">{{ t('settings.messages.feedback.timelineResolved') }}</p>
              </li>
            </ol>
            <p
              v-if="detail.replies.length === 0 && detail.status === 'open'"
              class="mt-2 text-xs text-muted"
              data-testid="feedback-no-replies"
            >
              {{ t('settings.messages.feedback.noReplies') }}
            </p>
          </div>

          <p class="rounded-lg border border-default bg-elevated/20 px-3 py-2 text-xs leading-5 text-muted">
            {{ t('settings.messages.feedback.appendNote') }}
          </p>
        </div>
      </UCard>
    </div>

    <UModal
      v-model:open="createOpen"
      :title="t('settings.messages.feedback.createTitle')"
      :description="t('settings.messages.feedback.createDescription')"
      :ui="{ content: 'sm:max-w-lg' }"
    >
      <template #body>
        <form class="space-y-4" data-testid="feedback-modal" novalidate @submit.prevent="submit">
          <UAlert v-if="createError" color="error" variant="subtle" :description="createError" />
          <UFormField :label="t('settings.messages.feedback.categoryLabel')">
            <USelect
              v-model="form.category"
              :items="categories"
              value-key="value"
              label-key="label"
              class="w-full"
              data-testid="feedback-category"
            />
          </UFormField>
          <UFormField :label="t('settings.messages.feedback.subjectLabel')">
            <UInput
              v-model="form.subject"
              maxlength="120"
              class="w-full"
              :placeholder="t('settings.messages.feedback.subjectPlaceholder')"
              data-testid="feedback-subject"
            />
          </UFormField>
          <UFormField :label="t('settings.messages.feedback.bodyLabel')">
            <UTextarea
              v-model="form.body"
              :rows="5"
              maxlength="2000"
              class="w-full"
              :placeholder="t('settings.messages.feedback.bodyPlaceholder')"
              data-testid="feedback-body"
            />
          </UFormField>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" color="neutral" @click="createOpen = false">
              {{ t('common.cancel') }}
            </UButton>
            <UButton
              type="submit"
              icon="i-tabler-send"
              :loading="submitting"
              :disabled="submitting"
              data-testid="feedback-submit"
            >
              {{ t('settings.messages.feedback.submit') }}
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
