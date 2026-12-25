<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  createCheckin,
  fetchCheckinHeatmap,
  fetchCheckins,
  fetchExperience,
  type CheckinItemDto,
  type ExperienceItemDto,
} from '@/api/experience'
import {
  experienceSourceLabelKey,
  formatCheckinDate,
  formatExperienceDateTime,
  isAlreadyCheckedInError,
} from '@/lib/experience'

const { t, locale } = useI18n()
const queryClient = useQueryClient()

const experiencePage = ref(1)
const checkinPage = ref(1)
const feedback = ref<'success' | 'already' | 'failed' | null>(null)
const feedbackPoints = ref<number | null>(null)

const experienceQuery = useQuery({
  queryKey: computed(() => ['experience', 'list', experiencePage.value]),
  queryFn: () => fetchExperience(experiencePage.value),
})

const checkinsQuery = useQuery({
  queryKey: computed(() => ['checkins', 'list', checkinPage.value]),
  queryFn: () => fetchCheckins(checkinPage.value),
})

const heatmapQuery = useQuery({
  queryKey: ['checkins', 'heatmap'],
  queryFn: () => fetchCheckinHeatmap(365),
})

const experience = computed(() => experienceQuery.data.value ?? null)
const checkins = computed(() => checkinsQuery.data.value ?? null)
const heatmap = computed(() => heatmapQuery.data.value ?? null)

interface HeatmapCell {
  date: string | null
  checked: boolean
}

const heatmapWeeks = computed<HeatmapCell[][]>(() => {
  const value = heatmap.value
  if (!value) return []
  const checked = new Set(value.checkedDates)
  const startMs = Date.parse(`${value.startDate}T00:00:00.000Z`)
  const endMs = Date.parse(`${value.endDate}T00:00:00.000Z`)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return []
  const cells: HeatmapCell[] = []
  const startDay = new Date(startMs).getUTCDay()
  const leading = (startDay + 6) % 7
  for (let i = 0; i < leading; i += 1) cells.push({ date: null, checked: false })
  for (let ms = startMs; ms <= endMs; ms += 86_400_000) {
    const date = new Date(ms).toISOString().slice(0, 10)
    cells.push({ date, checked: checked.has(date) })
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, checked: false })
  const weeks: HeatmapCell[][] = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7))
  }
  return weeks
})

const totalXpLabel = computed(() =>
  new Intl.NumberFormat(locale.value).format(experience.value?.totalXp ?? 0),
)
const totalPrestigeLabel = computed(() =>
  (experience.value?.totalPrestige ?? 0).toLocaleString(locale.value, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
)
const totalPointsLabel = computed(() =>
  new Intl.NumberFormat(locale.value).format(experience.value?.totalPoints ?? 0),
)

const checkedIn = computed(() => checkins.value?.checkedIn ?? false)
const rewardXp = computed(() => checkins.value?.rewardXp ?? 3)
const rewardPoints = computed(() => checkins.value?.rewardPoints ?? 1)

const checkinMutation = useMutation({
  mutationFn: createCheckin,
  onSuccess: async (result) => {
    feedback.value = 'success'
    feedbackPoints.value = result.pointsAwarded
    experiencePage.value = 1
    checkinPage.value = 1
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['experience'] }),
      queryClient.invalidateQueries({ queryKey: ['checkins'] }),
    ])
    await queryClient.invalidateQueries({ queryKey: ['checkins', 'heatmap'] })
  },
  onError: async (error) => {
    if (isAlreadyCheckedInError(error)) {
      feedback.value = 'already'
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['experience'] }),
        queryClient.invalidateQueries({ queryKey: ['checkins'] }),
      ])
      await queryClient.invalidateQueries({ queryKey: ['checkins', 'heatmap'] })
      return
    }
    feedback.value = 'failed'
  },
})

const checkinPending = computed(() => checkinMutation.isPending.value)

function submitCheckin() {
  if (checkinPending.value || checkedIn.value) return
  feedback.value = null
  feedbackPoints.value = null
  checkinMutation.mutate()
}

function sourceLabel(source: string) {
  const key = experienceSourceLabelKey(source)
  return key ? t(key) : t('settings.experience.sources.other')
}

function retryAll() {
  void experienceQuery.refetch()
  void checkinsQuery.refetch()
  void heatmapQuery.refetch()
}

function setCheckinPage(page: number) {
  checkinPage.value = page
}

function setExperiencePage(page: number) {
  experiencePage.value = page
}

function checkinKey(item: CheckinItemDto) {
  return item.id
}

function experienceKey(item: ExperienceItemDto) {
  return item.id
}
</script>

<template>
  <UCard data-testid="experience-card">
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="font-semibold text-highlighted">
            {{ t('settings.experience.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('settings.experience.description') }}
          </p>
        </div>
        <UButton
          v-if="checkinsQuery.isError.value || experienceQuery.isError.value"
          variant="outline"
          color="neutral"
          size="sm"
          @click="retryAll()"
        >
          {{ t('common.retry') }}
        </UButton>
      </div>
    </template>

    <div class="space-y-6">
      <div class="rounded-xl border border-default p-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="grid flex-1 gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted">
                {{ t('settings.experience.totalLabel') }}
              </p>
              <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted" data-testid="experience-total">
                {{ experience ? totalXpLabel : '—' }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted">
                {{ t('settings.experience.prestigeLabel') }}
              </p>
              <p class="mt-1 text-2xl font-bold tabular-nums text-highlighted" data-testid="experience-prestige">
                {{ experience ? totalPrestigeLabel : '—' }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted">
                {{ t('settings.experience.pointsLabel') }}
              </p>
              <p class="mt-1 text-2xl font-bold tabular-nums text-highlighted" data-testid="experience-points">
                {{ experience ? totalPointsLabel : '—' }}
              </p>
            </div>
          </div>
          <UBadge
            v-if="checkins"
            :color="checkedIn ? 'success' : 'neutral'"
            variant="soft"
            data-testid="checkin-status"
          >
            {{ checkedIn ? t('settings.experience.checkedIn') : t('settings.experience.notCheckedIn') }}
          </UBadge>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <UButton
            icon="i-tabler-calendar-check"
            :loading="checkinPending"
            :disabled="!checkins || checkedIn || checkinPending"
            data-testid="checkin-button"
            @click="submitCheckin()"
          >
            {{
              checkinPending
                ? t('settings.experience.checkinButtonPending')
                : checkedIn
                  ? t('settings.experience.checkinDone')
                  : t('settings.experience.checkinButton')
            }}
          </UButton>
          <p v-if="checkins" class="text-sm text-muted">
            {{ t('settings.experience.rewardHint', { xp: rewardXp, points: rewardPoints }) }}
          </p>
        </div>

        <p v-if="checkins" class="mt-2 text-xs text-muted" data-testid="checkin-reset">
          {{ t('settings.experience.nextReset', { time: formatExperienceDateTime(checkins.nextResetAt, locale) }) }}
          ·
          {{ t('settings.experience.resetNote') }}
        </p>

        <div class="mt-4 border-t border-default pt-4" data-testid="checkin-heatmap">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('settings.experience.heatmapTitle') }}
            </h3>
            <span v-if="heatmap" class="text-xs text-muted">
              {{ t('settings.experience.heatmapSummary', { days: heatmap.days, total: heatmap.total }) }}
            </span>
          </div>
          <p v-if="heatmapQuery.isPending.value" class="mt-3 text-xs text-muted">
            {{ t('settings.experience.heatmapLoading') }}
          </p>
          <p v-else-if="heatmapQuery.isError.value" class="mt-3 text-xs text-error">
            {{ t('settings.experience.heatmapFailed') }}
          </p>
          <div v-else-if="heatmap" class="mt-3 space-y-2">
            <div class="overflow-x-auto pb-1">
              <div class="flex w-max gap-[3px]">
                <div
                  v-for="(week, weekIndex) in heatmapWeeks"
                  :key="weekIndex"
                  class="grid gap-[3px]"
                  style="grid-template-rows: repeat(7, 10px)"
                >
                  <template v-for="(cell, dayIndex) in week" :key="`${weekIndex}-${dayIndex}`">
                    <span v-if="!cell.date" class="size-[10px]" aria-hidden="true" />
                    <span
                      v-else
                      class="size-[10px] rounded-[2px]"
                      :class="cell.checked ? 'bg-primary' : 'bg-elevated'"
                      :title="
                        cell.checked
                          ? t('settings.experience.heatmapDayChecked', { date: cell.date })
                          : t('settings.experience.heatmapDayUnchecked', { date: cell.date })
                      "
                      :data-date="cell.date"
                      data-testid="heatmap-day"
                    />
                  </template>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-4 text-xs text-muted">
              <span class="inline-flex items-center gap-1.5">
                <span class="size-[10px] rounded-[2px] bg-primary" />
                {{ t('settings.experience.heatmapChecked') }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="size-[10px] rounded-[2px] bg-elevated" />
                {{ t('settings.experience.heatmapUnchecked') }}
              </span>
            </div>
          </div>
        </div>

        <p
          v-if="feedback"
          class="mt-3 text-sm"
          :class="feedback === 'failed' ? 'text-error' : 'text-success'"
          data-testid="checkin-feedback"
        >
          {{
            feedback === 'success'
              ? t('settings.experience.checkinSuccess', {
                  xp: rewardXp,
                  points: feedbackPoints ?? rewardPoints,
                })
              : feedback === 'already'
                ? t('settings.experience.checkinAlready')
                : t('settings.experience.checkinFailed')
          }}
        </p>
      </div>

      <div class="grid gap-6 lg:grid-cols-2">
        <section class="rounded-xl border border-default p-4" data-testid="checkin-history">
          <div class="flex items-center justify-between gap-2">
            <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
              <UIcon name="i-tabler-history" class="size-4 text-primary" />
              {{ t('settings.experience.checkinHistoryTitle') }}
            </h3>
            <span v-if="checkins" class="text-xs text-muted">
              {{ t('settings.experience.totalCount', { total: checkins.total }) }}
            </span>
          </div>

          <p v-if="checkinsQuery.isPending.value" class="mt-4 text-sm text-muted">
            {{ t('settings.experience.loading') }}
          </p>
          <p v-else-if="checkinsQuery.isError.value" class="mt-4 text-sm text-error">
            {{ t('settings.experience.loadFailed') }}
          </p>
          <p v-else-if="!checkins || checkins.items.length === 0" class="mt-4 text-sm text-muted">
            {{ t('settings.experience.checkinHistoryEmpty') }}
          </p>
          <template v-else>
            <ul class="mt-3 divide-y divide-default">
              <li
                v-for="item in checkins.items"
                :key="checkinKey(item)"
                class="flex items-center justify-between gap-3 py-2.5"
                data-testid="checkin-item"
              >
                <div>
                  <p class="text-sm font-medium text-highlighted">
                    {{ formatCheckinDate(item.checkinDate, locale) }}
                  </p>
                  <p class="mt-0.5 text-xs text-muted">
                    {{ formatExperienceDateTime(item.createdAt, locale) }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge color="success" variant="soft" size="sm">
                    {{ t('settings.experience.checkinReward', { xp: item.xpAwarded }) }}
                  </UBadge>
                  <UBadge v-if="item.pointsAwarded > 0" color="primary" variant="soft" size="sm">
                    {{ t('settings.experience.pointsGain', { points: item.pointsAwarded }) }}
                  </UBadge>
                </div>
              </li>
            </ul>

            <div
              v-if="checkins.totalPages > 1"
              class="mt-3 flex items-center justify-between gap-2 border-t border-default pt-3"
            >
              <span class="text-xs text-muted" data-testid="checkin-history-page">
                {{ t('settings.experience.pageOf', { page: checkins.page, total: checkins.totalPages }) }}
              </span>
              <div class="flex items-center gap-2">
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="checkins.page <= 1"
                  data-testid="checkin-history-prev"
                  @click="setCheckinPage(checkins.page - 1)"
                >
                  {{ t('settings.experience.prevPage') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="checkins.page >= checkins.totalPages"
                  data-testid="checkin-history-next"
                  @click="setCheckinPage(checkins.page + 1)"
                >
                  {{ t('settings.experience.nextPage') }}
                </UButton>
              </div>
            </div>
          </template>
        </section>

        <section class="rounded-xl border border-default p-4" data-testid="experience-history">
          <div class="flex items-center justify-between gap-2">
            <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
              <UIcon name="i-tabler-sparkles" class="size-4 text-primary" />
              {{ t('settings.experience.experienceHistoryTitle') }}
            </h3>
            <span v-if="experience" class="text-xs text-muted">
              {{ t('settings.experience.totalCount', { total: experience.total }) }}
            </span>
          </div>

          <p v-if="experienceQuery.isPending.value" class="mt-4 text-sm text-muted">
            {{ t('settings.experience.loading') }}
          </p>
          <p v-else-if="experienceQuery.isError.value" class="mt-4 text-sm text-error">
            {{ t('settings.experience.loadFailed') }}
          </p>
          <p v-else-if="!experience || experience.items.length === 0" class="mt-4 text-sm text-muted">
            {{ t('settings.experience.experienceHistoryEmpty') }}
          </p>
          <template v-else>
            <ul class="mt-3 divide-y divide-default">
              <li
                v-for="item in experience.items"
                :key="experienceKey(item)"
                class="flex items-center justify-between gap-3 py-2.5"
                data-testid="experience-item"
              >
                <div>
                  <p class="text-sm font-medium text-highlighted">
                    {{ sourceLabel(item.source) }}
                  </p>
                  <p class="mt-0.5 text-xs text-muted">
                    {{ formatExperienceDateTime(item.createdAt, locale) }}
                  </p>
                </div>
                <UBadge color="primary" variant="soft" size="sm">
                  {{ t('settings.experience.experienceGain', { xp: item.amount }) }}
                </UBadge>
              </li>
            </ul>

            <div
              v-if="experience.totalPages > 1"
              class="mt-3 flex items-center justify-between gap-2 border-t border-default pt-3"
            >
              <span class="text-xs text-muted" data-testid="experience-history-page">
                {{ t('settings.experience.pageOf', { page: experience.page, total: experience.totalPages }) }}
              </span>
              <div class="flex items-center gap-2">
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="experience.page <= 1"
                  data-testid="experience-history-prev"
                  @click="setExperiencePage(experience.page - 1)"
                >
                  {{ t('settings.experience.prevPage') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="experience.page >= experience.totalPages"
                  data-testid="experience-history-next"
                  @click="setExperiencePage(experience.page + 1)"
                >
                  {{ t('settings.experience.nextPage') }}
                </UButton>
              </div>
            </div>
          </template>
        </section>
      </div>
    </div>
  </UCard>
</template>
