<script setup lang="ts">
import { computed, ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchAdminOverview, type ClientPlatform } from '@/api/admin'
import { buildDailyVisitRows } from '@/lib/adminAnalytics'
import AdminDailyVisitsTable from './AdminDailyVisitsTable.vue'
import AdminVisitorTrendChart from './AdminVisitorTrendChart.vue'

const props = defineProps<{
  mode: 'realtime' | 'users'
}>()

const { t, locale } = useI18n()
const days = ref(7)

const platforms: ClientPlatform[] = [
  'web',
  'miniapp',
  'desktop',
  'app_android',
  'app_ios',
  'app_harmony',
]

const overviewQuery = useQuery({
  queryKey: computed(() => ['admin-analytics', days.value]),
  queryFn: () => fetchAdminOverview(days.value),
  refetchInterval: props.mode === 'realtime' ? 15_000 : 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

const overview = computed(() => overviewQuery.data.value ?? null)
const realtime = computed(() => overview.value?.realtime ?? null)
const users = computed(() => overview.value?.users ?? null)
const daily = computed(() => overview.value?.daily ?? [])

function segmentCount(platform: ClientPlatform, audience: 'anonymous' | 'authenticated') {
  return realtime.value?.segments.find((item) => item.platform === platform && item.audience === audience)?.online ?? 0
}

const platformRows = computed(() =>
  platforms.map((platform) => {
    const anonymous = segmentCount(platform, 'anonymous')
    const authenticated = segmentCount(platform, 'authenticated')
    return {
      platform,
      anonymous,
      authenticated,
      total: anonymous + authenticated,
    }
  }),
)

const platformActivityRows = computed(() =>
  platforms.map((platform) => {
    let anonymous = 0
    let authenticated = 0
    let pageViews = 0
    for (const day of daily.value) {
      for (const segment of day.segments) {
        if (segment.platform !== platform) continue
        pageViews += segment.pageViews
        if (segment.audience === 'anonymous') anonymous += segment.uniqueVisitors
        else authenticated += segment.uniqueVisitors
      }
    }
    return { platform, anonymous, authenticated, pageViews, total: anonymous + authenticated }
  }),
)

const dailyVisitRows = computed(() => buildDailyVisitRows(daily.value))
const dailyVisitRowsDesc = computed(() => [...dailyVisitRows.value].reverse())

const registrationSeries = computed(() => users.value?.series ?? [])
const registrationMax = computed(() =>
  Math.max(1, ...registrationSeries.value.map((point) => point.newUsers)),
)

const verifiedRate = computed(() => {
  if (!users.value || users.value.totalUsers === 0) return '0%'
  return `${Math.round((users.value.verifiedUsers / users.value.totalUsers) * 100)}%`
})

const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
function formatNumber(value: number | undefined | null) {
  return numberFormat.value.format(value ?? 0)
}

function platformLabel(platform: ClientPlatform) {
  return t(`adminCenter.platforms.${platform}`)
}
</script>

<template>
  <div class="space-y-5" :data-testid="`admin-analytics-${mode}`">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">
          {{ t(mode === 'realtime' ? 'adminCenter.realtime.title' : 'adminCenter.users.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{
            t(
              mode === 'realtime'
                ? 'adminCenter.realtime.description'
                : 'adminCenter.users.description',
            )
          }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-lg border border-default bg-elevated/40 p-0.5" role="group">
          <button
            v-for="option in [7, 14, 30]"
            :key="option"
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              days === option
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :data-testid="`admin-days-${option}`"
            @click="days = option"
          >
            {{ t('adminCenter.realtime.daysOption', { days: option }) }}
          </button>
        </div>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-refresh"
          :loading="overviewQuery.isFetching.value"
          data-testid="admin-analytics-refresh"
          @click="overviewQuery.refetch()"
        >
          {{ t('common.retry') }}
        </UButton>
      </div>
    </div>

    <p v-if="overviewQuery.isPending.value" class="text-sm text-muted">
      {{ t('common.loading') }}
    </p>
    <UAlert
      v-else-if="overviewQuery.isError.value"
      color="error"
      variant="subtle"
      :description="t('adminCenter.common.loadFailed')"
    />

    <template v-else-if="overview && realtime && users">
      <template v-if="mode === 'realtime'">
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div class="rounded-xl border border-default p-4" data-testid="admin-online-total">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.realtime.onlineTotal') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(realtime.onlineTotal) }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.realtime.windowHint', { seconds: realtime.windowSeconds }) }}
            </p>
          </div>
          <div class="rounded-xl border border-default p-4" data-testid="admin-online-anonymous">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.realtime.anonymousOnline') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(realtime.anonymousOnline) }}
            </p>
            <p class="mt-1 text-xs text-muted">{{ t('adminCenter.realtime.refreshHint') }}</p>
          </div>
          <div class="rounded-xl border border-default p-4" data-testid="admin-online-authenticated">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.realtime.authenticatedOnline') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(realtime.authenticatedOnline) }}
            </p>
            <p class="mt-1 text-xs text-muted">{{ t('adminCenter.realtime.refreshHint') }}</p>
          </div>
          <div class="rounded-xl border border-default p-4" data-testid="admin-registered-total">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.realtime.registeredUsers') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(users.totalUsers) }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.realtime.newToday', { count: formatNumber(users.newToday) }) }}
            </p>
          </div>
        </div>

        <div class="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <UCard>
            <template #header>
              <h3 class="font-semibold text-highlighted">{{ t('adminCenter.realtime.platformTitle') }}</h3>
              <p class="mt-1 text-xs text-muted">{{ t('adminCenter.realtime.platformDescription') }}</p>
            </template>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[420px] text-sm" data-testid="admin-platform-online-table">
                <thead>
                  <tr class="border-b border-default text-left text-xs text-muted">
                    <th class="py-2 pr-3 font-medium">{{ t('adminCenter.realtime.platform') }}</th>
                    <th class="py-2 pr-3 text-right font-medium">{{ t('adminCenter.realtime.anonymous') }}</th>
                    <th class="py-2 pr-3 text-right font-medium">{{ t('adminCenter.realtime.authenticated') }}</th>
                    <th class="py-2 text-right font-medium">{{ t('adminCenter.realtime.total') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in platformRows"
                    :key="row.platform"
                    class="border-b border-default/60 last:border-0"
                    :data-testid="`admin-platform-row-${row.platform}`"
                  >
                    <td class="py-2.5 pr-3 font-medium text-highlighted">{{ platformLabel(row.platform) }}</td>
                    <td class="py-2.5 pr-3 text-right tabular-nums text-toned">{{ row.anonymous }}</td>
                    <td class="py-2.5 pr-3 text-right tabular-nums text-toned">{{ row.authenticated }}</td>
                    <td class="py-2.5 text-right font-semibold tabular-nums text-highlighted">{{ row.total }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <h3 class="font-semibold text-highlighted">{{ t('adminCenter.realtime.trendTitle') }}</h3>
              <p class="mt-1 text-xs text-muted">
                {{ t('adminCenter.realtime.trendDescription', { days: overview.days }) }}
              </p>
            </template>
            <AdminVisitorTrendChart :points="dailyVisitRows" />
          </UCard>
        </div>

        <UCard>
          <template #header>
            <h3 class="font-semibold text-highlighted">{{ t('adminCenter.realtime.dailyTitle') }}</h3>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.realtime.dailyDescription', { days: overview.days }) }}
            </p>
          </template>
          <AdminDailyVisitsTable :rows="dailyVisitRowsDesc" />
        </UCard>
      </template>

      <template v-else>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div class="rounded-xl border border-default p-4" data-testid="admin-users-total">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.users.totalUsers') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(users.totalUsers) }}
            </p>
          </div>
          <div class="rounded-xl border border-default p-4">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.users.verifiedUsers') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(users.verifiedUsers) }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.users.verifiedRate', { rate: verifiedRate }) }}
            </p>
          </div>
          <div class="rounded-xl border border-default p-4">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.users.newToday') }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(users.newToday) }}
            </p>
          </div>
          <div class="rounded-xl border border-default p-4">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('adminCenter.users.newInRange', { days: overview.days }) }}
            </p>
            <p class="mt-1 text-3xl font-bold tabular-nums text-highlighted">
              {{ formatNumber(users.newInRange) }}
            </p>
          </div>
        </div>

        <div class="grid gap-5 xl:grid-cols-2">
          <UCard>
            <template #header>
              <h3 class="font-semibold text-highlighted">{{ t('adminCenter.users.registrationTitle') }}</h3>
              <p class="mt-1 text-xs text-muted">{{ t('adminCenter.users.registrationDescription') }}</p>
            </template>
            <div class="flex h-56 items-end gap-1.5 overflow-x-auto" data-testid="admin-registration-chart">
              <div
                v-for="point in registrationSeries"
                :key="point.date"
                class="flex min-w-[18px] flex-1 flex-col items-center justify-end gap-1.5"
                :title="`${point.date}: ${point.newUsers}`"
              >
                <span class="text-[10px] tabular-nums text-muted">{{ point.newUsers || '' }}</span>
                <div
                  class="w-full rounded-t-md bg-primary/75 transition-all"
                  :style="{ height: `${Math.max(4, (point.newUsers / registrationMax) * 160)}px` }"
                />
                <span class="text-[9px] text-muted">{{ point.date.slice(5) }}</span>
              </div>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <h3 class="font-semibold text-highlighted">{{ t('adminCenter.users.visitorTrendTitle') }}</h3>
              <p class="mt-1 text-xs text-muted">
                {{ t('adminCenter.users.visitorTrendDescription', { days: overview.days }) }}
              </p>
            </template>
            <AdminVisitorTrendChart :points="dailyVisitRows" />
          </UCard>
        </div>

        <UCard>
          <template #header>
            <h3 class="font-semibold text-highlighted">{{ t('adminCenter.realtime.dailyTitle') }}</h3>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.realtime.dailyDescription', { days: overview.days }) }}
            </p>
          </template>
          <AdminDailyVisitsTable :rows="dailyVisitRowsDesc" />
        </UCard>

        <UCard>
          <template #header>
            <h3 class="font-semibold text-highlighted">{{ t('adminCenter.users.platformTitle') }}</h3>
            <p class="mt-1 text-xs text-muted">
              {{ t('adminCenter.users.platformDescription', { days: overview.days }) }}
            </p>
          </template>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[420px] text-sm" data-testid="admin-platform-activity-table">
              <thead>
                <tr class="border-b border-default text-left text-xs text-muted">
                  <th class="py-2 pr-3 font-medium">{{ t('adminCenter.realtime.platform') }}</th>
                  <th class="py-2 pr-3 text-right font-medium">{{ t('adminCenter.realtime.anonymous') }}</th>
                  <th class="py-2 pr-3 text-right font-medium">{{ t('adminCenter.realtime.authenticated') }}</th>
                  <th class="py-2 pr-3 text-right font-medium">{{ t('adminCenter.users.pageViews') }}</th>
                  <th class="py-2 text-right font-medium">{{ t('adminCenter.realtime.total') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in platformActivityRows"
                  :key="row.platform"
                  class="border-b border-default/60 last:border-0"
                >
                  <td class="py-2.5 pr-3 font-medium text-highlighted">{{ platformLabel(row.platform) }}</td>
                  <td class="py-2.5 pr-3 text-right tabular-nums text-toned">{{ row.anonymous }}</td>
                  <td class="py-2.5 pr-3 text-right tabular-nums text-toned">{{ row.authenticated }}</td>
                  <td class="py-2.5 pr-3 text-right tabular-nums text-toned">{{ row.pageViews }}</td>
                  <td class="py-2.5 text-right font-semibold tabular-nums text-highlighted">{{ row.total }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </UCard>
      </template>
    </template>
  </div>
</template>
