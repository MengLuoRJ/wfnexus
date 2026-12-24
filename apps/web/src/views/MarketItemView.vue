<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  fetchMarketHistory,
  fetchMarketItem,
  fetchWmOrders,
  marketKeys,
  type MarketHistoryPoint,
  type MarketOrderDto,
  type MarketWmPlatform,
  type WmOrderDto,
} from '@/api/market'
import CatalogImage from '@/components/CatalogImage.vue'
import MarketContextBar from '@/components/MarketContextBar.vue'
import MarketOrderDialog from '@/components/MarketOrderDialog.vue'
import MarketOrderRow from '@/components/MarketOrderRow.vue'
import MarketPriceChart from '@/components/MarketPriceChart.vue'
import MarketWmHistoryChart from '@/components/MarketWmHistoryChart.vue'
import ModCard from '@/components/ModCard.vue'
import { useMarketContext } from '@/composables/useMarketContext'
import {
  MARKET_WM_PLATFORMS,
  buildOrderWhisperCode,
  buildWmWhisperCode,
  copyText,
  formatMarketTime,
  marketErrorMessage,
  subtypeLabel,
  type MarketOrderRowModel,
} from '@/lib/market'

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const { realm, source, orderType, sourceRequestedButUnsupported, updateQuery } = useMarketContext()

const slug = computed(() => String(route.params.slug ?? ''))

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const platform = computed<MarketWmPlatform>(() => {
  const value = typeof route.query.platform === 'string' ? route.query.platform : ''
  return (MARKET_WM_PLATFORMS as string[]).includes(value) ? (value as MarketWmPlatform) : 'pc'
})
const crossplay = computed(() => {
  if (platform.value === 'switch') return false
  return route.query.crossplay !== 'false'
})

const platformItems = computed(() =>
  MARKET_WM_PLATFORMS.map((value) => ({
    value,
    label: t(`market.platforms.${value}`),
  })),
)

function setPlatform(value: string | number | undefined) {
  const next = String(value ?? 'pc') as MarketWmPlatform
  updateQuery({ platform: next === 'pc' ? undefined : next })
}

function toggleCrossplay() {
  updateQuery({ crossplay: crossplay.value ? 'false' : undefined })
}

const itemQuery = useQuery({
  queryKey: computed(() => marketKeys.item(slug.value, realm.value)),
  queryFn: () => fetchMarketItem(slug.value, realm.value),
  enabled: computed(() => Boolean(slug.value)),
  staleTime: 15_000,
})

useHead({
  title: computed(() => {
    const current = itemQuery.data.value?.item
    return current
      ? `${locale.value.startsWith('zh') ? current.nameZh : current.nameEn} · ${t('meta.marketTitle')}`
      : t('meta.marketTitle')
  }),
})

const wmQuery = useQuery({
  queryKey: computed(() =>
    marketKeys.wmOrders(slug.value, realm.value, platform.value, crossplay.value),
  ),
  queryFn: () => fetchWmOrders(slug.value, realm.value, platform.value, crossplay.value),
  enabled: computed(
    () => source.value === 'wm' && realm.value === 'global' && Boolean(user.value) && Boolean(slug.value),
  ),
  staleTime: 30_000,
  refetchInterval: computed(() =>
    source.value === 'wm' && realm.value === 'global' && user.value ? 60_000 : false,
  ),
  retry: 1,
})

const historyQuery = useQuery({
  queryKey: computed(() => marketKeys.history(slug.value, realm.value, source.value)),
  queryFn: () => fetchMarketHistory(slug.value, realm.value, source.value),
  enabled: computed(() => Boolean(user.value) && Boolean(slug.value)),
  staleTime: 60_000,
  retry: 1,
})

const item = computed(() => itemQuery.data.value?.item ?? null)
const wmSummary = computed(() => itemQuery.data.value?.wm ?? null)
const wmOrders = computed(() => wmQuery.data.value ?? null)
const wmErrorText = computed(() =>
  wmQuery.isError.value ? marketErrorMessage(wmQuery.error.value, (key) => t(key)) : '',
)

const historyData = computed(() => historyQuery.data.value ?? null)
const wfnHistoryPoints = computed<MarketHistoryPoint[]>(() => {
  const data = historyData.value
  return data?.source === 'wfn' ? data.points : []
})
const historyStale = computed(() => {
  const data = historyData.value
  return data?.source === 'wm' ? data.meta.stale : false
})

type OrderStatusFilter = 'priority' | 'all' | 'ingame' | 'online' | 'offline'
type OrderPriceSort = 'asc' | 'desc'
const PRESENCE_RANK: Record<MarketOrderDto['owner']['status'], number> = {
  ingame: 0,
  online: 1,
  offline: 2,
}

const statusFilter = ref<OrderStatusFilter>('priority')
const priceSort = ref<OrderPriceSort>(orderType.value === 'sell' ? 'asc' : 'desc')

const ourOrdersRaw = computed<MarketOrderDto[]>(() => {
  const data = itemQuery.data.value
  if (!data) return []
  return orderType.value === 'sell' ? data.ours.sell : data.ours.buy
})
const ourOrders = computed<MarketOrderDto[]>(() => {
  const filter = statusFilter.value
  const filtered =
    filter === 'priority' || filter === 'all'
      ? ourOrdersRaw.value
      : ourOrdersRaw.value.filter((order) => order.owner.status === filter)
  return [...filtered].sort((a, b) => {
    if (filter === 'priority') {
      const diff = PRESENCE_RANK[a.owner.status] - PRESENCE_RANK[b.owner.status]
      if (diff !== 0) return diff
    }
    if (a.platinum !== b.platinum) {
      return priceSort.value === 'asc' ? a.platinum - b.platinum : b.platinum - a.platinum
    }
    return b.createdAt.localeCompare(a.createdAt)
  })
})
const statusFilterItems = computed(() => [
  { value: 'priority', label: t('market.filters.statusPriority') },
  { value: 'all', label: t('market.filters.statusAll') },
  { value: 'ingame', label: t('market.wmStatus.ingame') },
  { value: 'online', label: t('market.wmStatus.online') },
  { value: 'offline', label: t('market.wmStatus.offline') },
])
const priceSortItems = computed(() => [
  { value: 'asc', label: t('market.filters.priceAsc') },
  { value: 'desc', label: t('market.filters.priceDesc') },
])
const wmOrdersAll = computed<WmOrderDto[]>(() => {
  const data = wmOrders.value
  if (!data) return []
  return orderType.value === 'sell' ? data.sell : data.buy
})

const visibleLimit = ref(40)
watch([slug, realm, source, platform, crossplay, orderType, statusFilter, priceSort], () => {
  visibleLimit.value = 40
})
watch(orderType, (next) => {
  priceSort.value = next === 'sell' ? 'asc' : 'desc'
})

function showMore() {
  visibleLimit.value += 40
}

const visibleOurOrders = computed(() => ourOrders.value.slice(0, visibleLimit.value))
const visibleWmOrders = computed(() => wmOrdersAll.value.slice(0, visibleLimit.value))
const ourRemaining = computed(() => Math.max(0, ourOrders.value.length - visibleLimit.value))
const wmRemaining = computed(() => Math.max(0, wmOrdersAll.value.length - visibleLimit.value))

function summarizeOrderPrices(orders: { platinum: number; quantity: number }[]) {
  if (orders.length === 0) return null
  const prices = orders.map((order) => order.platinum).sort((a, b) => a - b)
  const totalQuantity = orders.reduce((sum, order) => sum + order.quantity, 0)
  const weightedTotal = orders.reduce((sum, order) => sum + order.platinum * order.quantity, 0)
  const mid = Math.floor(prices.length / 2)
  const median = prices.length % 2 === 1 ? prices[mid]! : (prices[mid - 1]! + prices[mid]!) / 2
  return {
    count: orders.length,
    totalQuantity,
    average: totalQuantity > 0 ? Math.round((weightedTotal / totalQuantity) * 100) / 100 : 0,
    median: Math.round(median * 100) / 100,
    min: prices[0]!,
    max: prices[prices.length - 1]!,
  }
}

const ourStats = computed(() => summarizeOrderPrices(ourOrdersRaw.value))
const wmStats = computed(() => summarizeOrderPrices(wmOrdersAll.value))
const wmOnline = computed(() => wmOrdersAll.value.filter((order) => order.user.status !== 'offline').length)
const wmIngame = computed(() => wmOrdersAll.value.filter((order) => order.user.status === 'ingame').length)
const wmSpread = computed(() => {
  const data = wmOrders.value
  if (!data) return null
  const lowestSell = data.summary.lowestSell
  const highestBuy = data.summary.highestBuy
  if (lowestSell === null || highestBuy === null) return null
  if (lowestSell < highestBuy) return null
  return Math.round((lowestSell - highestBuy) * 100) / 100
})

const modCard = computed(() => {
  const current = item.value
  if (!current?.modMeta) return null
  return {
    name: locale.value.startsWith('zh') ? current.nameZh : current.nameEn,
    imageUrl: current.iconUrl,
    rarityKey: current.modMeta.rarityKey,
    typeName: current.modMeta.typeName,
    polarity: current.modMeta.polarity,
    baseDrain: current.modMeta.baseDrain,
    fusionLimit: current.modMeta.fusionLimit,
    compatName: current.modMeta.compatName,
  }
})

const modEffectText = computed(() => {
  const meta = item.value?.modMeta
  if (!meta) return null
  return locale.value.startsWith('zh') ? meta.effectZh : meta.effectEn
})

const libraryRoute = computed<RouteLocationRaw | null>(() => {
  const ref = item.value?.libraryRef
  if (!ref) return null
  const name =
    ref.kind === 'mod'
      ? 'codex-mod-detail'
      : ref.kind === 'resource'
        ? 'codex-resource-detail'
        : 'codex-item-detail'
  return { name, params: { id: ref.id } }
})

const publishOpen = ref(false)
const publishType = ref<'sell' | 'buy'>('sell')
const editOpen = ref(false)
const editingOrder = ref<MarketOrderDto | null>(null)

function requireLogin(): boolean {
  if (user.value) return true
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
  return false
}

function openPublish(type: 'sell' | 'buy') {
  if (!requireLogin() || !item.value) return
  publishType.value = type
  publishOpen.value = true
}

function openEdit(order: MarketOrderDto) {
  editingOrder.value = order
  editOpen.value = true
}

function onSaved() {
  void queryClient.invalidateQueries({ queryKey: ['market'] })
}

function goPlayer(userId: string) {
  void router.push({
    name: 'market-player',
    params: { userId },
    query: {},
  })
}

function goLogin() {
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
}

async function copyCode(code: string) {
  const ok = await copyText(code)
  if (ok) {
    toast.add({
      title: t('market.toast.copied'),
      description: code,
      color: 'success',
      duration: 9000,
      ui: { description: 'break-all whitespace-pre-wrap text-xs leading-5' },
    })
  } else {
    toast.add({ title: t('market.toast.copyFailed'), color: 'error' })
  }
}

async function copyOrderCode(order: MarketOrderDto) {
  await copyCode(buildOrderWhisperCode(order))
}

async function copyWmCode(order: WmOrderDto) {
  if (!item.value) return
  await copyCode(buildWmWhisperCode(item.value, order))
}

function orderSubtype(order: { subtype: string | null }): string | null {
  return subtypeLabel(order.subtype, locale.value)
}

function statusLabel(status: WmOrderDto['user']['status']): string {
  return t(`market.wmStatus.${status}`)
}

function statusClass(status: WmOrderDto['user']['status']): string {
  if (status === 'ingame') return 'text-info'
  if (status === 'online') return 'text-success'
  return 'text-muted'
}

function toOurRow(order: MarketOrderDto): MarketOrderRowModel {
  return {
    id: order.id,
    userName: order.owner.gameName,
    userId: order.owner.userId,
    status: order.owner.status,
    reputation: order.owner.credit,
    price: order.platinum,
    quantity: order.quantity,
    rank: order.rank,
    rankSubLabel: orderSubtype(order),
    perTrade: order.perTrade,
    extraLabel:
      order.amberStars !== null
        ? t('market.order.stars', { amber: order.amberStars, cyan: order.cyanStars ?? 0 })
        : null,
    platformLabel: realm.value === 'cn' ? t('market.realmCn') : t('market.realmGlobal'),
    platformBadge: null,
    timeLabel: t('market.expiresAt', { date: formatMarketTime(order.expiresAt, locale.value) }),
    mine: order.isMine,
    editable: order.status === 'active',
  }
}

function toWmRow(order: WmOrderDto): MarketOrderRowModel {
  const extraParts: string[] = []
  if (order.charges !== null) extraParts.push(t('market.order.charges', { count: order.charges }))
  if (order.amberStars !== null) {
    extraParts.push(
      t('market.order.stars', { amber: order.amberStars, cyan: order.cyanStars ?? 0 }),
    )
  }
  return {
    id: order.id,
    userName: order.user.ingameName,
    userId: null,
    status: order.user.status,
    reputation: order.user.reputation,
    price: order.platinum,
    quantity: order.quantity,
    rank: order.rank,
    rankSubLabel: orderSubtype(order),
    perTrade: order.perTrade,
    extraLabel: extraParts.length ? extraParts.join(' · ') : null,
    platformLabel: order.user.platform.toUpperCase(),
    platformBadge: order.user.crossplay ? t('market.crossplayTag') : null,
    timeLabel: formatMarketTime(order.createdAt, locale.value),
    mine: false,
    editable: false,
  }
}

function itemTags(tags: string[]): string[] {
  return tags
    .filter((tag) =>
      ['prime', 'vaulted', 'augment', 'syndicate', 'legendary', 'rare', 'uncommon', 'common'].includes(tag),
    )
    .slice(0, 5)
}
</script>

<template>
  <div class="space-y-5" data-testid="market-item-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <UButton
          :to="{ name: 'market-home', query: orderType === 'buy' ? { type: 'buy' } : {} }"
          variant="ghost"
          color="neutral"
          size="xs"
          icon="i-tabler-arrow-left"
        >
          {{ t('market.item.back') }}
        </UButton>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-highlighted">
          {{ item ? (locale.startsWith('zh') ? item.nameZh : item.nameEn) : t('market.title') }}
        </h1>
      </div>
      <MarketContextBar show-source show-order-type />
    </div>

    <UAlert
      v-if="sourceRequestedButUnsupported"
      color="warning"
      variant="subtle"
      icon="i-tabler-info-circle"
      :title="t('market.wmUnsupportedCn')"
    />

    <UCard v-if="itemQuery.isPending.value">
      <div class="space-y-3">
        <div class="h-14 w-2/3 animate-pulse rounded-xl bg-elevated" />
        <div class="h-4 w-1/3 animate-pulse rounded bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="itemQuery.isError.value || !item">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="marketErrorMessage(itemQuery.error.value, (key) => t(key), t('market.item.loadFailed'))"
        />
        <UButton variant="outline" color="neutral" @click="itemQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else>
      <UCard>
        <div class="flex flex-wrap items-start gap-4">
          <ModCard
            v-if="modCard"
            :mod="modCard"
            size="md"
            :effect-text="modEffectText"
            class="mx-auto sm:mx-0"
          />
          <CatalogImage v-else :src="item.iconUrl" :alt="item.nameZh" class="size-16 shrink-0" />
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-xl font-semibold text-highlighted">
                {{ locale.startsWith('zh') ? item.nameZh : item.nameEn }}
              </h2>
              <UBadge color="neutral" variant="soft" size="sm">{{ t(`market.groups.${item.group}`) }}</UBadge>
              <UBadge v-if="item.vaulted" color="warning" variant="soft" size="sm">
                {{ t('market.vaulted') }}
              </UBadge>
              <UBadge v-if="item.ducats" color="neutral" variant="soft" size="sm">
                {{ t('market.ducats', { value: item.ducats }) }}
              </UBadge>
              <UBadge v-if="item.maxRank !== null" color="neutral" variant="soft" size="sm">
                {{ t('market.maxRank', { value: item.maxRank }) }}
              </UBadge>
            </div>
            <p class="truncate text-sm text-muted">
              {{ locale.startsWith('zh') ? item.nameEn : item.nameZh }}
            </p>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="tag in itemTags(item.tags)"
                :key="tag"
                class="rounded-full bg-elevated px-2 py-0.5 text-[11px] text-muted"
              >
                {{ tag }}
              </span>
            </div>
          </div>
          <div class="flex w-full flex-wrap gap-2 sm:w-auto">
            <UButton
              v-if="libraryRoute"
              :to="libraryRoute"
              icon="i-tabler-book-2"
              variant="outline"
              color="neutral"
              data-testid="market-view-in-library"
            >
              {{ t('market.viewInLibrary') }}
            </UButton>
            <UButton icon="i-tabler-upload" color="primary" @click="openPublish('sell')">
              {{ t('market.publishSell') }}
            </UButton>
            <UButton icon="i-tabler-download" variant="outline" color="neutral" @click="openPublish('buy')">
              {{ t('market.publishBuy') }}
            </UButton>
          </div>
        </div>
      </UCard>

      <!-- 战甲枢纽市场 -->
      <template v-if="source === 'wfn'">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <UIcon name="i-tabler-building-store" class="size-4 text-primary" />
                <h2 class="font-semibold text-highlighted">{{ t('market.sourceWfn') }}</h2>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ realm === 'cn' ? t('market.realmCn') : t('market.realmGlobal') }}
                </UBadge>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ orderType === 'sell' ? t('market.orderTypeSell') : t('market.orderTypeBuy') }}
                </UBadge>
              </div>
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-tabler-refresh"
                @click="itemQuery.refetch()"
              >
                {{ t('market.refresh') }}
              </UButton>
            </div>
          </template>

          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <div class="rounded-xl border border-default px-3 py-2.5">
              <p class="text-xs text-muted">
                {{ orderType === 'sell' ? t('market.lowestSell') : t('market.highestBuy') }}
              </p>
              <p class="mt-1 text-lg font-semibold text-highlighted">
                {{
                  orderType === 'sell'
                    ? itemQuery.data.value?.ours.summary.lowestSell ?? '—'
                    : itemQuery.data.value?.ours.summary.highestBuy ?? '—'
                }}
              </p>
            </div>
            <div class="rounded-xl border border-default px-3 py-2.5">
              <p class="text-xs text-muted">{{ t('market.itemStats.avgPrice') }}</p>
              <p class="mt-1 text-lg font-semibold text-highlighted">{{ ourStats?.average ?? '—' }}</p>
            </div>
            <div class="rounded-xl border border-default px-3 py-2.5">
              <p class="text-xs text-muted">{{ t('market.itemStats.medianPrice') }}</p>
              <p class="mt-1 text-lg font-semibold text-highlighted">{{ ourStats?.median ?? '—' }}</p>
            </div>
            <div class="rounded-xl border border-default px-3 py-2.5">
              <p class="text-xs text-muted">{{ t('market.itemStats.totalQuantity') }}</p>
              <p class="mt-1 text-sm font-medium text-highlighted">
                {{
                  ourStats
                    ? t('market.itemStats.quantityLine', {
                        quantity: ourStats.totalQuantity,
                        count: ourStats.count,
                      })
                    : t('market.noOrdersNow')
                }}
              </p>
            </div>
            <div class="rounded-xl border border-default px-3 py-2.5">
              <p class="text-xs text-muted">{{ t('market.recentTrades') }}</p>
              <p class="mt-1 text-sm font-medium text-highlighted">
                {{
                  itemQuery.data.value?.ours.summary.recentTrades
                    ? t('market.recentTradesValue', {
                        count: itemQuery.data.value.ours.summary.recentTrades.count,
                        avg: itemQuery.data.value.ours.summary.recentTrades.averagePrice,
                      })
                    : t('market.noRecentTrades')
                }}
              </p>
            </div>
          </div>

          <div class="mt-4 mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-medium text-muted">
              {{
                orderType === 'sell'
                  ? t('market.sellOrders', { count: ourOrders.length })
                  : t('market.buyOrders', { count: ourOrders.length })
              }}
            </h3>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[11px] text-muted">{{ t('market.filters.statusLabel') }}</span>
              <USelect
                :model-value="statusFilter"
                :items="statusFilterItems"
                value-key="value"
                label-key="label"
                size="xs"
                class="w-32"
                :aria-label="t('market.filters.statusLabel')"
                data-testid="market-status-filter"
                @update:model-value="(value) => (statusFilter = String(value) as OrderStatusFilter)"
              />
              <span class="text-[11px] text-muted">{{ t('market.filters.priceLabel') }}</span>
              <USelect
                :model-value="priceSort"
                :items="priceSortItems"
                value-key="value"
                label-key="label"
                size="xs"
                class="w-36"
                :aria-label="t('market.filters.priceLabel')"
                data-testid="market-price-sort"
                @update:model-value="(value) => (priceSort = String(value) as OrderPriceSort)"
              />
            </div>
          </div>
          <div v-if="visibleOurOrders.length" class="space-y-2">
            <div
              class="hidden items-center gap-3 rounded-lg bg-elevated/40 px-3 py-1.5 text-[11px] font-medium text-muted lg:grid lg:grid-cols-[minmax(0,1.4fr)_5.5rem_4.5rem_5.5rem_5.5rem_4.5rem_minmax(0,14.5rem)]"
              data-testid="market-order-header"
            >
              <span>{{ t('market.columns.player') }}</span>
              <span>{{ t('market.columns.status') }}</span>
              <span>{{ t('market.columns.reputation') }}</span>
              <span>{{ t('market.columns.price') }}</span>
              <span>{{ t('market.columns.quantity') }}</span>
              <span>{{ t('market.columns.rank') }}</span>
              <span class="text-right">{{ t('market.columns.platformActions') }}</span>
            </div>
            <MarketOrderRow
              v-for="order in visibleOurOrders"
              :key="order.id"
              :row="toOurRow(order)"
              @player="goPlayer(order.owner.userId)"
              @copy="copyOrderCode(order)"
              @edit="openEdit(order)"
            />
          </div>
          <p
            v-else
            class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
          >
            {{
              ourOrdersRaw.length > 0
                ? t('market.noFilteredOrders')
                : orderType === 'sell'
                  ? t('market.noSellOrders')
                  : t('market.noBuyOrders')
            }}
          </p>
          <UButton
            v-if="ourRemaining > 0"
            size="xs"
            variant="ghost"
            color="neutral"
            class="mt-2 w-full"
            @click="showMore"
          >
            {{ t('market.showMore', { count: ourRemaining }) }}
          </UButton>
        </UCard>
      </template>

      <!-- Warframe Market -->
      <template v-else>
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <UIcon name="i-tabler-world" class="size-4 text-primary" />
                <h2 class="font-semibold text-highlighted">{{ t('market.sourceWm') }}</h2>
                <UBadge color="neutral" variant="soft" size="sm">{{ t('market.realmGlobal') }}</UBadge>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ orderType === 'sell' ? t('market.orderTypeSell') : t('market.orderTypeBuy') }}
                </UBadge>
                <UBadge v-if="wmOrders?.meta.stale" color="warning" variant="soft" size="sm">
                  {{ t('market.stale') }}
                </UBadge>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <USelect
                  :model-value="platform"
                  :items="platformItems"
                  value-key="value"
                  label-key="label"
                  size="xs"
                  class="w-28"
                  :aria-label="t('market.wmPlatformLabel')"
                  @update:model-value="setPlatform"
                />
                <UButton
                  size="xs"
                  variant="outline"
                  color="neutral"
                  :disabled="platform === 'switch'"
                  @click="toggleCrossplay"
                >
                  {{ crossplay ? t('market.crossplayOn') : t('market.crossplayOff') }}
                </UButton>
              </div>
            </div>
          </template>

          <template v-if="!user">
            <div class="flex flex-col items-center gap-3 py-8 text-center">
              <UIcon name="i-tabler-lock" class="size-8 text-muted" />
              <p class="text-sm text-muted">{{ t('market.wmLoginRequired') }}</p>
              <UButton @click="goLogin">{{ t('market.login') }}</UButton>
            </div>
          </template>

          <template v-else>
            <div class="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span v-if="wmSummary?.supported">{{ t('market.wmSourceNote') }}</span>
              <a
                :href="`https://warframe.market/items/${slug}`"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 text-primary hover:underline"
              >
                {{ t('market.viewOnWm') }}
                <UIcon name="i-tabler-external-link" class="size-3" />
              </a>
              <span v-if="wmOrders">
                · {{ t('market.updatedAt', { date: formatMarketTime(wmOrders.meta.updatedAt, locale) }) }}
              </span>
            </div>

            <div v-if="wmQuery.isPending.value" class="space-y-2">
              <div v-for="index in 4" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
            </div>

            <div v-else-if="wmQuery.isError.value" class="space-y-3">
              <UAlert color="error" variant="subtle" icon="i-tabler-alert-circle" :title="wmErrorText" />
              <UButton size="sm" variant="outline" color="neutral" @click="wmQuery.refetch()">
                {{ t('market.refresh') }}
              </UButton>
            </div>

            <template v-else-if="wmOrders">
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">
                    {{ orderType === 'sell' ? t('market.lowestSell') : t('market.highestBuy') }}
                  </p>
                  <p class="mt-1 text-lg font-semibold text-highlighted">
                    {{
                      orderType === 'sell'
                        ? wmOrders.summary.lowestSell ?? '—'
                        : wmOrders.summary.highestBuy ?? '—'
                    }}
                  </p>
                </div>
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">{{ t('market.itemStats.avgPrice') }}</p>
                  <p class="mt-1 text-lg font-semibold text-highlighted">{{ wmStats?.average ?? '—' }}</p>
                </div>
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">{{ t('market.itemStats.medianPrice') }}</p>
                  <p class="mt-1 text-lg font-semibold text-highlighted">{{ wmStats?.median ?? '—' }}</p>
                </div>
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">{{ t('market.itemStats.totalQuantity') }}</p>
                  <p class="mt-1 text-sm font-medium text-highlighted">
                    {{
                      wmStats
                        ? t('market.itemStats.quantityLine', {
                            quantity: wmStats.totalQuantity,
                            count: wmStats.count,
                          })
                        : t('market.noOrdersNow')
                    }}
                  </p>
                </div>
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">{{ t('market.itemStats.onlineSellers') }}</p>
                  <p class="mt-1 text-sm font-medium text-highlighted">
                    {{ t('market.itemStats.onlineLine', { online: wmOnline, ingame: wmIngame }) }}
                  </p>
                </div>
                <div class="rounded-xl border border-default px-3 py-2.5">
                  <p class="text-xs text-muted">{{ t('market.itemStats.spread') }}</p>
                  <p class="mt-1 text-lg font-semibold text-highlighted">{{ wmSpread ?? '—' }}</p>
                </div>
              </div>

              <div class="mt-4 mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-medium text-muted">
                  {{
                    orderType === 'sell'
                      ? t('market.sellOrders', { count: wmOrdersAll.length })
                      : t('market.buyOrders', { count: wmOrdersAll.length })
                  }}
                </h3>
                <span class="text-[11px] text-muted">{{ t('market.wmSortHint') }}</span>
              </div>
              <div v-if="visibleWmOrders.length" class="space-y-2">
            <div
              class="hidden items-center gap-3 rounded-lg bg-elevated/40 px-3 py-1.5 text-[11px] font-medium text-muted lg:grid lg:grid-cols-[minmax(0,1.4fr)_5.5rem_4.5rem_5.5rem_5.5rem_4.5rem_minmax(0,14.5rem)]"
              data-testid="market-order-header"
            >
              <span>{{ t('market.columns.player') }}</span>
              <span>{{ t('market.columns.status') }}</span>
              <span>{{ t('market.columns.reputation') }}</span>
              <span>{{ t('market.columns.price') }}</span>
              <span>{{ t('market.columns.quantity') }}</span>
              <span>{{ t('market.columns.rank') }}</span>
              <span class="text-right">{{ t('market.columns.platformActions') }}</span>
            </div>
                <MarketOrderRow
                  v-for="order in visibleWmOrders"
                  :key="order.id"
                  :row="toWmRow(order)"
                  @copy="copyWmCode(order)"
                />
              </div>
              <p
                v-else
                class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
              >
                {{ orderType === 'sell' ? t('market.noSellOrders') : t('market.noBuyOrders') }}
              </p>
              <UButton
                v-if="wmRemaining > 0"
                size="xs"
                variant="ghost"
                color="neutral"
                class="mt-2 w-full"
                @click="showMore"
              >
                {{ t('market.showMore', { count: wmRemaining }) }}
              </UButton>
            </template>
          </template>
        </UCard>
      </template>

      <!-- 历史价格 -->
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <UIcon name="i-tabler-chart-line" class="size-4 text-primary" />
              <h2 class="font-semibold text-highlighted">{{ t('market.historyTitle') }}</h2>
              <span class="text-xs text-muted">
                {{ source === 'wm' ? t('market.sourceWm') : t('market.sourceWfn') }}
              </span>
              <UBadge v-if="historyStale" color="warning" variant="soft" size="sm">
                {{ t('market.stale') }}
              </UBadge>
            </div>
          </div>
        </template>

        <div v-if="!user" class="flex flex-col items-center gap-3 py-6 text-center">
          <UIcon name="i-tabler-lock" class="size-7 text-muted" />
          <p class="text-sm text-muted">{{ t('market.historyLoginRequired') }}</p>
          <UButton size="sm" @click="goLogin">{{ t('market.login') }}</UButton>
        </div>
        <template v-else>
          <div v-if="historyQuery.isPending.value" class="h-56 animate-pulse rounded-xl bg-elevated" />
          <UAlert
            v-else-if="historyQuery.isError.value"
            color="warning"
            variant="subtle"
            icon="i-tabler-alert-triangle"
            :title="marketErrorMessage(historyQuery.error.value, (key) => t(key), t('market.historyUnavailable'))"
          />
          <template v-else-if="historyData?.source === 'wm'">
            <MarketWmHistoryChart :data="historyData" />
            <p class="mt-2 text-xs text-muted">{{ t('market.historyHint') }}</p>
          </template>
          <template v-else>
            <template v-if="wfnHistoryPoints.length">
              <MarketPriceChart :points="wfnHistoryPoints" />
              <p class="mt-2 text-xs text-muted">{{ t('market.historyHint') }}</p>
            </template>
            <p v-else class="py-8 text-center text-sm text-muted">{{ t('market.historyEmpty') }}</p>
          </template>
        </template>
      </UCard>
    </template>

    <MarketOrderDialog
      v-if="item"
      v-model:open="publishOpen"
      :realm="realm"
      mode="create"
      :initial-item="item"
      :initial-type="publishType"
      @saved="onSaved"
    />
    <MarketOrderDialog
      v-if="editingOrder"
      v-model:open="editOpen"
      :realm="realm"
      mode="edit"
      :order="editingOrder"
      @saved="onSaved"
    />
  </div>
</template>
