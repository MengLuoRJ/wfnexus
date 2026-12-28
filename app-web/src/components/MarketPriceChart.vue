<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'vccs'
import type { MarketHistoryPoint } from '@/api/market'

const props = defineProps<{
  points: MarketHistoryPoint[]
}>()

const { t, locale } = useI18n()

const rows = computed(() =>
  props.points.map((point) => {
    const date = new Date(point.timestamp)
    const label = Number.isNaN(date.getTime())
      ? point.timestamp
      : new Intl.DateTimeFormat(locale.value, {
          month: '2-digit',
          day: '2-digit',
          timeZone: 'UTC',
        }).format(date)
    return {
      label,
      avgPrice: point.avgPrice,
      medianPrice: point.medianPrice,
      volume: point.volume,
    }
  }),
)

const tooltipStyle = {
  backgroundColor: 'var(--ui-bg-elevated, #ffffff)',
  border: '1px solid var(--ui-border, #e2e8f0)',
  borderRadius: '10px',
  color: 'var(--ui-text, #0f172a)',
  fontSize: '12px',
}
</script>

<template>
  <div class="space-y-2" data-testid="market-wfn-chart">
    <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
      <span class="inline-flex items-center gap-1.5">
        <span class="h-2 w-3 rounded-full" style="background: #3b82f6" />
        {{ t('market.chart.avg') }}
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-2 w-3 rounded-full" style="background: #10b981" />
        {{ t('market.chart.median') }}
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-2 w-3 rounded-full" style="background: #94a3b8" />
        {{ t('market.chart.volume') }}
      </span>
    </div>
    <ComposedChart :data="rows" :height="260" :margin="{ top: 8, right: 6, bottom: 0, left: 0 }">
      <CartesianGrid stroke-dasharray="3 3" />
      <XAxis data-key="label" :min-tick-gap="18" />
      <YAxis y-axis-id="price" :width="44" allow-decimals />
      <YAxis y-axis-id="volume" orientation="right" :width="34" allow-decimals />
      <Tooltip :content-style="tooltipStyle" />
      <Bar
        y-axis-id="volume"
        data-key="volume"
        :name="t('market.chart.volume')"
        fill="#94a3b8"
        fill-opacity="0.35"
        :radius="[3, 3, 0, 0]"
      />
      <Line
        y-axis-id="price"
        type="monotone"
        data-key="avgPrice"
        :name="`${t('market.chart.avg')} (${t('market.platinum')})`"
        stroke="#3b82f6"
        :stroke-width="2.5"
        :dot="false"
      />
      <Line
        y-axis-id="price"
        type="monotone"
        data-key="medianPrice"
        :name="`${t('market.chart.median')} (${t('market.platinum')})`"
        stroke="#10b981"
        :stroke-width="2"
        :dot="false"
      />
    </ComposedChart>
  </div>
</template>
