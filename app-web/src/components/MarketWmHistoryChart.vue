<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'vccs'
import type { WmHistoryPoint, WmHistoryResponseDto } from '@/api/market'

const props = defineProps<{
  data: WmHistoryResponseDto
}>()

const { t, locale } = useI18n()

const range = ref<'48h' | '90d'>('48h')
const view = ref<'closed' | 'live'>('closed')
const selectedRank = ref<number | null>(null)

const points = computed(() => (range.value === '48h' ? props.data.points48h : props.data.points90d))
const livePoints = computed(() => (range.value === '48h' ? props.data.live48h : props.data.live90d))

const availableRanks = computed(() => {
  const ranks = new Set<number>()
  for (const point of [...points.value, ...livePoints.value]) {
    if (point.modRank !== null) ranks.add(point.modRank)
  }
  return [...ranks].sort((a, b) => b - a)
})

watch(
  availableRanks,
  (ranks) => {
    if (ranks.length === 0) {
      selectedRank.value = null
      return
    }
    if (selectedRank.value === null || !ranks.includes(selectedRank.value)) {
      selectedRank.value = ranks[0] ?? null
    }
  },
  { immediate: true },
)

const rankOptions = computed(() =>
  availableRanks.value.map((rank) => ({
    value: rank,
    label: `R${rank}`,
  })),
)

function matchesRank(point: WmHistoryPoint): boolean {
  return selectedRank.value === null || point.modRank === selectedRank.value
}

const filteredClosed = computed(() => points.value.filter(matchesRank))
const filteredLive = computed(() => livePoints.value.filter(matchesRank))

function formatLabel(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return timestamp
  if (range.value === '48h') {
    return new Intl.DateTimeFormat(locale.value, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }).format(date)
  }
  return new Intl.DateTimeFormat(locale.value, {
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
  }).format(date)
}

function formatPrice(value: number): string {
  return `${Math.round(value * 100) / 100} ${t('market.platinum')}`
}

const closedRows = computed(() =>
  filteredClosed.value.map((point) => ({
    label: formatLabel(point.timestamp),
    avgPrice: point.avgPrice,
    medianPrice: point.medianPrice,
    waPrice: point.waPrice,
    movingAvg: point.movingAvg,
    volume: point.volume,
  })),
)

const hasWa = computed(() => filteredClosed.value.some((point) => point.waPrice !== null))
const hasMovingAvg = computed(() => filteredClosed.value.some((point) => point.movingAvg !== null))

interface LiveRow {
  timestamp: string
  buyAvg: number | null
  sellAvg: number | null
  buyVolume: number
  sellVolume: number
}

const liveRows = computed(() => {
  const grouped = new Map<string, LiveRow>()
  for (const point of filteredLive.value) {
    if (point.orderType !== 'buy' && point.orderType !== 'sell') continue
    const row: LiveRow = grouped.get(point.timestamp) ?? {
      timestamp: point.timestamp,
      buyAvg: null,
      sellAvg: null,
      buyVolume: 0,
      sellVolume: 0,
    }
    if (point.orderType === 'buy') {
      row.buyAvg = point.avgPrice
      row.buyVolume += point.volume
    } else {
      row.sellAvg = point.avgPrice
      row.sellVolume += point.volume
    }
    grouped.set(point.timestamp, row)
  }
  return [...grouped.values()]
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((row) => ({
      ...row,
      label: formatLabel(row.timestamp),
      spread:
        row.buyAvg !== null && row.sellAvg !== null
          ? Math.round((row.sellAvg - row.buyAvg) * 100) / 100
          : null,
    }))
})

const hasLiveBuy = computed(() => liveRows.value.some((row) => row.buyAvg !== null))
const hasLiveSell = computed(() => liveRows.value.some((row) => row.sellAvg !== null))
const hasLiveSpread = computed(() => liveRows.value.some((row) => row.spread !== null))

const closedSummary = computed(() => {
  const rows = filteredClosed.value
  if (rows.length === 0) return []
  const latest = rows[rows.length - 1]!
  const totalVolume = rows.reduce((sum, row) => sum + row.volume, 0)
  const lowest = Math.min(...rows.map((row) => row.minPrice))
  const highest = Math.max(...rows.map((row) => row.maxPrice))
  const cards: { label: string; value: string }[] = [
    { label: t('market.wmHistory.latestAvg'), value: formatPrice(latest.avgPrice) },
    { label: t('market.wmHistory.latestMedian'), value: formatPrice(latest.medianPrice) },
  ]
  if (latest.waPrice !== null) {
    cards.push({
      label: t('market.wmHistory.latestWa'),
      value: formatPrice(latest.waPrice),
    })
  }
  cards.push(
    { label: t('market.wmHistory.intervalVolume'), value: String(totalVolume) },
    {
      label: t('market.wmHistory.priceRange'),
      value: `${Math.round(lowest * 100) / 100} ~ ${Math.round(highest * 100) / 100}`,
    },
  )
  if (latest.donchBot !== null && latest.donchTop !== null) {
    cards.push({
      label: t('market.wmHistory.donchian'),
      value: `${Math.round(latest.donchBot * 100) / 100} ~ ${Math.round(latest.donchTop * 100) / 100}`,
    })
  } else if (latest.movingAvg !== null) {
    cards.push({
      label: t('market.wmHistory.movingAvg'),
      value: formatPrice(latest.movingAvg),
    })
  }
  return cards
})

const liveSummary = computed(() => {
  const rows = liveRows.value
  if (rows.length === 0) return []
  const latest = rows[rows.length - 1]!
  const cards: { label: string; value: string }[] = []
  if (latest.buyAvg !== null) {
    cards.push({ label: t('market.wmHistory.latestBuyAvg'), value: formatPrice(latest.buyAvg) })
  }
  if (latest.sellAvg !== null) {
    cards.push({ label: t('market.wmHistory.latestSellAvg'), value: formatPrice(latest.sellAvg) })
  }
  if (latest.spread !== null) {
    cards.push({ label: t('market.wmHistory.latestSpread'), value: formatPrice(latest.spread) })
  }
  cards.push(
    {
      label: t('market.wmHistory.buyVolume'),
      value: String(rows.reduce((sum, row) => sum + row.buyVolume, 0)),
    },
    {
      label: t('market.wmHistory.sellVolume'),
      value: String(rows.reduce((sum, row) => sum + row.sellVolume, 0)),
    },
    { label: t('market.wmHistory.samples'), value: String(filteredLive.value.length) },
  )
  return cards
})

const summaryCards = computed(() => (view.value === 'closed' ? closedSummary.value : liveSummary.value))

const closedLegend = computed(() => {
  const items: { label: string; color: string }[] = [
    { label: t('market.wmHistory.series.avg'), color: '#3b82f6' },
    { label: t('market.wmHistory.series.median'), color: '#10b981' },
  ]
  if (hasWa.value) items.push({ label: t('market.wmHistory.series.wa'), color: '#8b5cf6' })
  if (hasMovingAvg.value) items.push({ label: t('market.wmHistory.series.movingAvg'), color: '#f59e0b' })
  items.push({ label: t('market.wmHistory.series.volume'), color: '#94a3b8' })
  return items
})

const liveLegend = computed(() => {
  const items: { label: string; color: string }[] = []
  if (hasLiveBuy.value) items.push({ label: t('market.wmHistory.series.buyAvg'), color: '#10b981' })
  if (hasLiveSell.value) items.push({ label: t('market.wmHistory.series.sellAvg'), color: '#ef4444' })
  if (hasLiveSpread.value) items.push({ label: t('market.wmHistory.series.spread'), color: '#f59e0b' })
  return items
})

const tooltipStyle = {
  backgroundColor: 'var(--ui-bg-elevated, #ffffff)',
  border: '1px solid var(--ui-border, #e2e8f0)',
  borderRadius: '10px',
  color: 'var(--ui-text, #0f172a)',
  fontSize: '12px',
}
</script>

<template>
  <div class="space-y-3" data-testid="market-wm-history">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-lg border border-default p-0.5" role="tablist">
          <button
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="view === 'closed' ? 'bg-primary text-inverted' : 'text-muted'"
            :aria-pressed="view === 'closed'"
            data-testid="market-wm-history-closed"
            @click="view = 'closed'"
          >
            {{ t('market.wmHistory.closedTab') }}
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="view === 'live' ? 'bg-primary text-inverted' : 'text-muted'"
            :aria-pressed="view === 'live'"
            data-testid="market-wm-history-live"
            @click="view = 'live'"
          >
            {{ t('market.wmHistory.liveTab') }}
          </button>
        </div>
        <div class="inline-flex rounded-lg border border-default p-0.5">
          <button
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="range === '48h' ? 'bg-primary text-inverted' : 'text-muted'"
            :aria-pressed="range === '48h'"
            @click="range = '48h'"
          >
            {{ t('market.range48h') }}
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="range === '90d' ? 'bg-primary text-inverted' : 'text-muted'"
            :aria-pressed="range === '90d'"
            @click="range = '90d'"
          >
            {{ t('market.range90d') }}
          </button>
        </div>
      </div>

      <div v-if="availableRanks.length" class="flex items-center gap-1.5">
        <label for="market-wm-history-rank" class="text-xs text-muted">
          {{ t('market.wmHistory.rankLabel') }}
        </label>
        <USelect
          id="market-wm-history-rank"
          :model-value="selectedRank ?? undefined"
          :items="rankOptions"
          value-key="value"
          label-key="label"
          size="xs"
          class="w-24"
          @update:model-value="(value) => (selectedRank = Number(value))"
        />
      </div>
    </div>

    <div v-if="summaryCards.length" class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      <div v-for="card in summaryCards" :key="card.label" class="rounded-lg border border-default px-2.5 py-2">
        <p class="text-[11px] text-muted">{{ card.label }}</p>
        <p class="mt-0.5 text-sm font-semibold text-highlighted">{{ card.value }}</p>
      </div>
    </div>

    <template v-if="view === 'closed'">
      <div v-if="closedRows.length === 0" class="py-8 text-center text-sm text-muted">
        {{ t('market.wmHistory.empty') }}
      </div>
      <template v-else>
        <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span v-for="item in closedLegend" :key="item.label" class="inline-flex items-center gap-1.5">
            <span class="h-2 w-3 rounded-full" :style="{ background: item.color }" />
            {{ item.label }}
          </span>
        </div>
        <ComposedChart :data="closedRows" :height="270" :margin="{ top: 8, right: 6, bottom: 0, left: 0 }">
          <CartesianGrid stroke-dasharray="3 3" />
          <XAxis data-key="label" :min-tick-gap="18" />
          <YAxis y-axis-id="price" :width="42" allow-decimals />
          <YAxis y-axis-id="volume" orientation="right" :width="34" allow-decimals />
          <Tooltip :content-style="tooltipStyle" />
          <Bar
            y-axis-id="volume"
            data-key="volume"
            :name="t('market.wmHistory.series.volume')"
            fill="#94a3b8"
            fill-opacity="0.3"
            :radius="[3, 3, 0, 0]"
          />
          <Line
            y-axis-id="price"
            type="monotone"
            data-key="avgPrice"
            :name="t('market.wmHistory.series.avg')"
            stroke="#3b82f6"
            :stroke-width="2.4"
            :dot="false"
          />
          <Line
            y-axis-id="price"
            type="monotone"
            data-key="medianPrice"
            :name="t('market.wmHistory.series.median')"
            stroke="#10b981"
            :stroke-width="2"
            :dot="false"
          />
          <Line
            v-if="hasWa"
            y-axis-id="price"
            type="monotone"
            data-key="waPrice"
            :name="t('market.wmHistory.series.wa')"
            stroke="#8b5cf6"
            :stroke-width="1.8"
            :dot="false"
            :connect-nulls="true"
          />
          <Line
            v-if="hasMovingAvg"
            y-axis-id="price"
            type="monotone"
            data-key="movingAvg"
            :name="t('market.wmHistory.series.movingAvg')"
            stroke="#f59e0b"
            :stroke-width="1.6"
            :dot="false"
            :connect-nulls="true"
          />
        </ComposedChart>
      </template>
    </template>

    <template v-else>
      <div v-if="liveRows.length === 0" class="py-8 text-center text-sm text-muted">
        {{ t('market.wmHistory.liveEmpty') }}
      </div>
      <template v-else>
        <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span v-for="item in liveLegend" :key="item.label" class="inline-flex items-center gap-1.5">
            <span class="h-2 w-3 rounded-full" :style="{ background: item.color }" />
            {{ item.label }}
          </span>
        </div>
        <ComposedChart :data="liveRows" :height="270" :margin="{ top: 8, right: 6, bottom: 0, left: 0 }">
          <CartesianGrid stroke-dasharray="3 3" />
          <XAxis data-key="label" :min-tick-gap="18" />
          <YAxis y-axis-id="price" :width="42" allow-decimals />
          <YAxis v-if="hasLiveSpread" y-axis-id="spread" orientation="right" :width="42" allow-decimals />
          <Tooltip :content-style="tooltipStyle" />
          <Line
            v-if="hasLiveBuy"
            y-axis-id="price"
            type="monotone"
            data-key="buyAvg"
            :name="t('market.wmHistory.series.buyAvg')"
            stroke="#10b981"
            :stroke-width="2.4"
            :dot="false"
            :connect-nulls="true"
          />
          <Line
            v-if="hasLiveSell"
            y-axis-id="price"
            type="monotone"
            data-key="sellAvg"
            :name="t('market.wmHistory.series.sellAvg')"
            stroke="#ef4444"
            :stroke-width="2.4"
            :dot="false"
            :connect-nulls="true"
          />
          <Line
            v-if="hasLiveSpread"
            y-axis-id="spread"
            type="monotone"
            data-key="spread"
            :name="t('market.wmHistory.series.spread')"
            stroke="#f59e0b"
            :stroke-width="1.8"
            :dot="false"
            :connect-nulls="true"
          />
        </ComposedChart>
      </template>
    </template>
  </div>
</template>
