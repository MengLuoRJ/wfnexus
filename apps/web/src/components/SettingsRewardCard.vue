<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchPointsHistory,
  fetchPrestigeHistory,
  type RewardHistoryItemDto,
} from '@/api/experience'
import { formatExperienceDateTime } from '@/lib/experience'

interface RewardHistoryView {
  totalValue: number
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: RewardHistoryItemDto[]
  serverTime: string
}

const props = defineProps<{
  kind: 'prestige' | 'points'
}>()

const { t, locale } = useI18n()
const page = ref(1)
const modalOpen = ref(false)

const isPrestige = computed(() => props.kind === 'prestige')
const title = computed(() =>
  isPrestige.value
    ? t('settings.rewards.prestigeTitle')
    : t('settings.rewards.pointsTitle'),
)
const description = computed(() =>
  isPrestige.value
    ? t('settings.rewards.prestigeDescription')
    : t('settings.rewards.pointsDescription'),
)
const icon = computed(() => (isPrestige.value ? 'i-tabler-star' : 'i-tabler-coin'))
const testId = computed(() => props.kind)

const historyQuery = useQuery({
  queryKey: computed(() => ['rewards', props.kind, page.value]),
  queryFn: async (): Promise<RewardHistoryView> => {
    if (isPrestige.value) {
      const result = await fetchPrestigeHistory(page.value)
      return {
        totalValue: result.totalPrestige,
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
        items: result.items,
        serverTime: result.serverTime,
      }
    }
    const result = await fetchPointsHistory(page.value)
    return {
      totalValue: result.totalPoints,
      page: result.page,
      pageSize: result.pageSize,
      total: result.total,
      totalPages: result.totalPages,
      items: result.items,
      serverTime: result.serverTime,
    }
  },
  staleTime: 0,
})
const history = computed(() => historyQuery.data.value ?? null)

const formattedTotal = computed(() => {
  const value = history.value
  if (!value) return '—'
  if (isPrestige.value) {
    return value.totalValue.toLocaleString(locale.value, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }
  return value.totalValue.toLocaleString(locale.value)
})

function openHistory() {
  page.value = 1
  modalOpen.value = true
  void historyQuery.refetch()
}

const sourceLabel = (source: string): string => {
  if (isPrestige.value) {
    const key: Record<string, string> = {
      review_like: 'settings.rewards.prestigeSources.reviewLike',
      build_like: 'settings.rewards.prestigeSources.buildLike',
      guide_recommender_like: 'settings.rewards.prestigeSources.guideRecommenderLike',
      guide_creator_like: 'settings.rewards.prestigeSources.guideCreatorLike',
    }
    return t(key[source] ?? 'settings.rewards.prestigeSources.other')
  }
  const key: Record<string, string> = {
    daily_checkin: 'settings.rewards.pointSources.dailyCheckin',
  }
  return t(key[source] ?? 'settings.rewards.pointSources.other')
}

function formatAmount(item: RewardHistoryItemDto): string {
  const sign = item.amount > 0 ? '+' : ''
  if (isPrestige.value) return `${sign}${item.amount.toFixed(2)}`
  return `${sign}${item.amount}`
}

function previousPage() {
  if (page.value > 1) page.value -= 1
}

function nextPage() {
  const totalPages = history.value?.totalPages ?? 1
  if (page.value < totalPages) page.value += 1
}
</script>

<template>
  <UCard :data-testid="`reward-card-${testId}`">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 font-semibold text-highlighted">
          <UIcon :name="icon" class="size-5 text-primary" />
          {{ title }}
        </h2>
        <p class="mt-1 text-sm text-muted">{{ description }}</p>
      </div>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-tabler-list-details"
        :data-testid="`reward-details-${testId}`"
        @click="openHistory"
      >
        {{ t('settings.rewards.viewDetails') }}
      </UButton>
    </div>

    <div class="mt-4">
      <p class="text-xs font-medium tracking-wide text-muted uppercase">
        {{ t('settings.rewards.currentValue') }}
      </p>
      <p
        class="mt-1 text-3xl font-bold tabular-nums text-highlighted"
        :data-testid="`reward-value-${testId}`"
      >
        {{ formattedTotal }}
      </p>
    </div>

    <UModal
      v-model:open="modalOpen"
      :title="t('settings.rewards.historyTitle', { name: title })"
      :description="t('settings.rewards.historyDescription', { name: title })"
    >
      <template #body>
        <div class="space-y-4" :data-testid="`reward-history-dialog-${testId}`">
          <p v-if="historyQuery.isPending.value && !history" class="text-sm text-muted">
            {{ t('settings.rewards.loading') }}
          </p>
          <div v-else-if="historyQuery.isError.value && !history" class="space-y-3">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-tabler-alert-circle"
              :description="t('settings.rewards.loadFailed')"
            />
            <UButton variant="outline" color="neutral" size="sm" @click="historyQuery.refetch()">
              {{ t('settings.rewards.retry') }}
            </UButton>
          </div>
          <template v-else-if="history">
            <div
              v-if="history.items.length === 0"
              class="rounded-xl border border-dashed border-default px-4 py-8 text-center text-sm text-muted"
              :data-testid="`reward-history-empty-${testId}`"
            >
              {{ t('settings.rewards.empty') }}
            </div>
            <div v-else class="overflow-x-auto rounded-xl border border-default">
              <table
                class="w-full min-w-[28rem] text-left text-sm"
                :data-testid="`reward-history-table-${testId}`"
              >
                <thead class="bg-elevated/50 text-xs text-muted">
                  <tr>
                    <th class="px-3 py-2 font-medium">{{ t('settings.rewards.columnTime') }}</th>
                    <th class="px-3 py-2 text-right font-medium">
                      {{ t('settings.rewards.columnChange') }}
                    </th>
                    <th class="px-3 py-2 font-medium">{{ t('settings.rewards.columnSource') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr
                    v-for="item in history.items"
                    :key="item.id"
                    :data-testid="`reward-history-row-${testId}`"
                  >
                    <td class="px-3 py-2 text-xs text-muted">
                      {{ formatExperienceDateTime(item.createdAt, locale) }}
                    </td>
                    <td
                      class="px-3 py-2 text-right font-medium tabular-nums"
                      :class="item.amount >= 0 ? 'text-success' : 'text-error'"
                    >
                      {{ formatAmount(item) }}
                    </td>
                    <td class="px-3 py-2 text-toned">{{ sourceLabel(item.source) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span data-testid="reward-history-pagination">
                {{ t('settings.rewards.totalCount', { total: history.total }) }}
                ·
                {{ t('settings.rewards.pageOf', { page: history.page, total: history.totalPages }) }}
              </span>
              <div class="flex items-center gap-2">
                <UButton
                  variant="outline"
                  color="neutral"
                  size="xs"
                  :disabled="history.page <= 1"
                  data-testid="reward-history-prev"
                  @click="previousPage"
                >
                  {{ t('settings.rewards.prevPage') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="xs"
                  :disabled="history.page >= history.totalPages"
                  data-testid="reward-history-next"
                  @click="nextPage"
                >
                  {{ t('settings.rewards.nextPage') }}
                </UButton>
              </div>
            </div>
          </template>
        </div>
      </template>
    </UModal>
  </UCard>
</template>
