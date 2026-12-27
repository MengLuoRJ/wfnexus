<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DailyVisitRow } from '@/lib/adminAnalytics'

defineProps<{
  rows: DailyVisitRow[]
}>()

const { t, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

function formatNumber(value: number) {
  return numberFormat.value.format(value)
}
</script>

<template>
  <div class="overflow-x-auto">
    <table
      v-if="rows.length"
      class="w-full min-w-[480px] text-sm"
      data-testid="admin-daily-visits-table"
    >
      <thead>
        <tr class="border-b border-default text-left text-xs text-muted">
          <th class="py-2 pr-3 font-medium">{{ t('adminCenter.realtime.date') }}</th>
          <th class="py-2 pr-3 text-right font-medium">
            {{ t('adminCenter.realtime.uniqueVisitors') }}
          </th>
          <th class="py-2 pr-3 text-right font-medium">
            {{ t('adminCenter.realtime.seriesAnonymous') }}
          </th>
          <th class="py-2 pr-3 text-right font-medium">
            {{ t('adminCenter.realtime.seriesAuthenticated') }}
          </th>
          <th class="py-2 text-right font-medium">{{ t('adminCenter.realtime.pageViews') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.date"
          class="border-b border-default/60 last:border-0"
          :data-testid="`admin-daily-visit-${row.date}`"
        >
          <td class="py-2.5 pr-3 font-medium tabular-nums text-highlighted">{{ row.date }}</td>
          <td class="py-2.5 pr-3 text-right font-semibold tabular-nums text-highlighted">
            {{ formatNumber(row.total) }}
          </td>
          <td class="py-2.5 pr-3 text-right tabular-nums text-toned">
            {{ formatNumber(row.anonymous) }}
          </td>
          <td class="py-2.5 pr-3 text-right tabular-nums text-toned">
            {{ formatNumber(row.authenticated) }}
          </td>
          <td class="py-2.5 text-right tabular-nums text-toned">
            {{ formatNumber(row.pageViews) }}
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="text-sm text-muted" data-testid="admin-daily-visits-empty">
      {{ t('adminCenter.realtime.emptyDaily') }}
    </p>
  </div>
</template>
