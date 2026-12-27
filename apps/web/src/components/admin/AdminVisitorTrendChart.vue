<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'vccs'
import type { VisitorTrendPoint } from '@/lib/adminAnalytics'

const props = withDefaults(
  defineProps<{
    points: VisitorTrendPoint[]
    height?: number
  }>(),
  { height: 260 },
)

const { t } = useI18n()
const chartType = ref<'bar' | 'line'>('line')

const rows = computed(() =>
  props.points.map((point) => ({
    date: point.date,
    total: point.total,
    anonymous: point.anonymous,
    authenticated: point.authenticated,
  })),
)

const series = computed(() => [
  { key: 'total', name: t('adminCenter.realtime.seriesTotal'), color: '#3b82f6' },
  { key: 'anonymous', name: t('adminCenter.realtime.seriesAnonymous'), color: '#f59e0b' },
  { key: 'authenticated', name: t('adminCenter.realtime.seriesAuthenticated'), color: '#10b981' },
])

const chartOptions = computed<Array<{ value: 'bar' | 'line'; label: string; icon: string }>>(() => [
  { value: 'bar', label: t('adminCenter.realtime.chartBar'), icon: 'i-tabler-chart-bar' },
  { value: 'line', label: t('adminCenter.realtime.chartLine'), icon: 'i-tabler-chart-line' },
])

const chartVars = {
  '--v-charts-text': 'var(--ui-text-muted, #64748b)',
  '--v-charts-axis': 'var(--ui-border, #cbd5e1)',
  '--v-charts-cursor': 'var(--ui-border, #cbd5e1)',
}

const tooltipStyle = {
  backgroundColor: 'var(--ui-bg-elevated, #ffffff)',
  border: '1px solid var(--ui-border, #e2e8f0)',
  borderRadius: '10px',
  color: 'var(--ui-text, #0f172a)',
  fontSize: '12px',
}

function formatDateTick(value: unknown): string {
  return String(value ?? '').slice(5)
}
</script>

<template>
  <div class="w-full space-y-3" data-testid="admin-visitor-trend-chart" :style="chartVars">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span v-for="item in series" :key="item.key" class="inline-flex items-center gap-1.5">
          <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" />
          {{ item.name }}
        </span>
      </div>
      <div
        class="inline-flex rounded-lg border border-default bg-elevated/40 p-0.5"
        role="group"
        :aria-label="t('adminCenter.realtime.chartType')"
      >
        <button
          v-for="option in chartOptions"
          :key="option.value"
          type="button"
          class="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
          :class="
            chartType === option.value
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="chartType === option.value"
          :data-testid="`admin-trend-chart-${option.value}`"
          @click="chartType = option.value"
        >
          <UIcon :name="option.icon" class="size-3.5" />
          {{ option.label }}
        </button>
      </div>
    </div>

    <div v-if="chartType === 'bar'" data-testid="admin-trend-bar-chart">
      <BarChart
        :data="rows"
        :height="props.height"
        :margin="{ top: 8, right: 12, bottom: 0, left: 0 }"
      >
        <CartesianGrid stroke-dasharray="3 3" />
        <XAxis data-key="date" :min-tick-gap="24" :tick-formatter="formatDateTick" />
        <YAxis :width="44" :allow-decimals="false" />
        <Tooltip :content-style="tooltipStyle" />
        <Bar
          data-key="total"
          :name="t('adminCenter.realtime.seriesTotal')"
          fill="#3b82f6"
          :radius="[3, 3, 0, 0]"
          :max-bar-size="18"
        />
        <Bar
          data-key="anonymous"
          :name="t('adminCenter.realtime.seriesAnonymous')"
          fill="#f59e0b"
          :radius="[3, 3, 0, 0]"
          :max-bar-size="18"
        />
        <Bar
          data-key="authenticated"
          :name="t('adminCenter.realtime.seriesAuthenticated')"
          fill="#10b981"
          :radius="[3, 3, 0, 0]"
          :max-bar-size="18"
        />
      </BarChart>
    </div>

    <div v-else data-testid="admin-trend-line-chart">
      <LineChart
        :data="rows"
        :height="props.height"
        :margin="{ top: 8, right: 12, bottom: 0, left: 0 }"
      >
        <CartesianGrid stroke-dasharray="3 3" />
        <XAxis data-key="date" :min-tick-gap="24" :tick-formatter="formatDateTick" />
        <YAxis :width="44" :allow-decimals="false" />
        <Tooltip :content-style="tooltipStyle" />
        <Line
          type="monotone"
          data-key="total"
          :name="t('adminCenter.realtime.seriesTotal')"
          stroke="#3b82f6"
          :stroke-width="2.5"
          :dot="false"
        />
        <Line
          type="monotone"
          data-key="anonymous"
          :name="t('adminCenter.realtime.seriesAnonymous')"
          stroke="#f59e0b"
          :stroke-width="2"
          :dot="false"
        />
        <Line
          type="monotone"
          data-key="authenticated"
          :name="t('adminCenter.realtime.seriesAuthenticated')"
          stroke="#10b981"
          :stroke-width="2"
          :dot="false"
        />
      </LineChart>
    </div>
  </div>
</template>
