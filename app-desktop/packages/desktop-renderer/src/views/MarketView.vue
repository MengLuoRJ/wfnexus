<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  fetchMarketItem,
  fetchMarketPresence,
  fetchWmOrders,
  searchMarketItems,
  updateMarketPresence,
  type MarketItemDto,
  type MarketOrderDto,
  type MarketPresenceStatus,
  type MarketRealm,
  type WmOrderDto,
} from '@/api/market'
import { getApiErrorMessage, getHttpStatus } from '@/api/http'
import {
  buildOrderWhisperCode,
  buildWmWhisperCode,
  copyText,
  formatMarketTime,
  itemDisplayName,
  subtypeLabel,
} from '@/lib/market'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import MarketMyPanel from './market/MarketMyPanel.vue'

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()

const realm = computed<MarketRealm>(() => preferences.realm)
const suggestions = ['Prime', 'Forma', 'Arcane', 'Kuva', 'Relic', 'Riven']

const q = ref('')
const appliedQ = ref('')
const selectedSlug = ref<string | null>(null)
const showMine = ref(false)
const source = ref<'wfn' | 'wm'>('wfn')
const orderType = ref<'sell' | 'buy'>('sell')
const statusFilter = ref<'all' | 'online' | 'ingame' | 'offline'>('all')
let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
  }, 300)
})

const searchQuery = useQuery({
  queryKey: computed(() => ['market-search', realm.value, appliedQ.value]),
  queryFn: () => searchMarketItems(appliedQ.value, realm.value),
  enabled: computed(() => appliedQ.value.length >= 2 && !selectedSlug.value && !showMine.value),
})

const itemQuery = useQuery({
  queryKey: computed(() => ['market-item', realm.value, selectedSlug.value, session.user?.id]),
  queryFn: () => fetchMarketItem(selectedSlug.value!, realm.value),
  enabled: computed(() => Boolean(selectedSlug.value) && !showMine.value),
})
const itemResponse = computed(() => itemQuery.data.value ?? null)
const selectedItem = computed<MarketItemDto | null>(() => itemResponse.value?.item ?? null)

const wmSupported = computed(
  () => realm.value === 'global' && Boolean(itemResponse.value?.wm.supported),
)
const wmOrdersQuery = useQuery({
  queryKey: computed(() => [
    'market-wm-orders',
    realm.value,
    selectedSlug.value,
    orderType.value,
    session.user?.id,
  ]),
  queryFn: () => fetchWmOrders(selectedSlug.value!, realm.value, 'pc', true),
  enabled: computed(
    () =>
      source.value === 'wm' && wmSupported.value && session.signedIn && Boolean(selectedSlug.value),
  ),
})
const wmError = computed(() => {
  if (!wmOrdersQuery.isError.value) return ''
  return getHttpStatus(wmOrdersQuery.error.value) === 401
    ? t('market.loginToViewWm')
    : getApiErrorMessage(wmOrdersQuery.error.value)
})

interface DisplayOrder {
  id: string
  kind: 'wfn' | 'wm'
  userName: string
  status: MarketPresenceStatus
  reputation: number | null
  price: number
  quantity: number
  rank: number | null
  perTrade: number | null
  subtype: string | null
  platform: string
  time: string
  mine: boolean
  whisper: string
  rawWfn?: MarketOrderDto
  rawWm?: WmOrderDto
}

const STATUS_ORDER: Record<MarketPresenceStatus, number> = { ingame: 0, online: 1, offline: 2 }

const orders = computed<DisplayOrder[]>(() => {
  if (!itemResponse.value || !selectedItem.value) return []
  const list: DisplayOrder[] = []
  if (source.value === 'wfn') {
    for (const order of itemResponse.value.ours[orderType.value] ?? []) {
      if (statusFilter.value !== 'all' && order.owner.status !== statusFilter.value) continue
      list.push({
        id: order.id,
        kind: 'wfn',
        userName: order.owner.gameName || '—',
        status: order.owner.status,
        reputation: order.owner.credit,
        price: order.platinum,
        quantity: order.quantity,
        rank: order.rank,
        perTrade: order.perTrade,
        subtype: order.subtype,
        platform: 'WFNexus',
        time: formatMarketTime(order.updatedAt, preferences.locale),
        mine: order.isMine,
        whisper: buildOrderWhisperCode(order),
        rawWfn: order,
      })
    }
  } else if (wmOrdersQuery.data.value) {
    for (const order of wmOrdersQuery.data.value[orderType.value] ?? []) {
      if (statusFilter.value !== 'all' && order.user.status !== statusFilter.value) continue
      list.push({
        id: order.id,
        kind: 'wm',
        userName: order.user.ingameName,
        status: order.user.status,
        reputation: order.user.reputation,
        price: order.platinum,
        quantity: order.quantity,
        rank: order.rank,
        perTrade: order.perTrade,
        subtype: order.subtype,
        platform: `${order.user.platform}${order.user.crossplay ? ' · crossplay' : ''}`,
        time: formatMarketTime(order.updatedAt, preferences.locale),
        mine: false,
        whisper: buildWmWhisperCode(selectedItem.value, order),
        rawWm: order,
      })
    }
  }
  return list.sort((a, b) => {
    const presence = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    if (presence !== 0) return presence
    return orderType.value === 'sell' ? a.price - b.price : b.price - a.price
  })
})

const presenceQuery = useQuery({
  queryKey: computed(() => ['market-presence', realm.value, session.user?.id]),
  queryFn: () => fetchMarketPresence(realm.value),
  enabled: computed(() => session.signedIn),
})
const presenceItems = computed(() => [
  { value: 'ingame', label: `🎮 ${t('market.ingame')}` },
  { value: 'online', label: `🟢 ${t('market.online')}` },
  { value: 'offline', label: `⚫ ${t('market.offline')}` },
])

async function changePresence(value: string | number | undefined) {
  if (typeof value !== 'string') return
  try {
    await updateMarketPresence(realm.value, value as MarketPresenceStatus)
    await queryClient.invalidateQueries({ queryKey: ['market-presence'] })
    await queryClient.invalidateQueries({ queryKey: ['market-item'] })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}

function selectItem(item: MarketItemDto) {
  selectedSlug.value = item.slug
  source.value = 'wfn'
  orderType.value = 'sell'
  statusFilter.value = 'all'
}

function backToSearch() {
  selectedSlug.value = null
}

function searchSuggestion(value: string) {
  q.value = value
  appliedQ.value = value
}

async function copyWhisper(order: DisplayOrder) {
  const ok = await copyText(order.whisper)
  toast.add({
    color: ok ? 'success' : 'error',
    title: ok ? t('market.whisperCopied') : t('common.copyFailed'),
    description: ok ? order.whisper : undefined,
  })
}

function statusLabel(status: MarketPresenceStatus): string {
  return status === 'ingame'
    ? t('market.ingame')
    : status === 'online'
      ? t('market.online')
      : t('market.offline')
}
function statusClass(status: MarketPresenceStatus): string {
  return status === 'ingame'
    ? 'bg-sky-500/15 text-sky-300'
    : status === 'online'
      ? 'bg-emerald-500/15 text-emerald-300'
      : 'bg-gray-500/15 text-gray-400'
}
function itemName(item: MarketItemDto): string {
  return itemDisplayName(item, preferences.locale)
}

function onSourceChange(next: 'wfn' | 'wm') {
  source.value = next
}

function toggleMine() {
  if (!session.signedIn) {
    toast.add({ color: 'warning', title: t('market.loginPrompt') })
    return
  }
  showMine.value = !showMine.value
  if (!showMine.value) void itemQuery.refetch()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('market.title')" :subtitle="t('market.subtitle')">
      <UButton
        v-if="selectedSlug && !showMine"
        size="sm"
        color="neutral"
        variant="subtle"
        icon="i-tabler-arrow-left"
        @click="backToSearch">
        {{ t('market.back') }}
      </UButton>
      <UButton
        size="sm"
        :color="showMine ? 'primary' : 'neutral'"
        :variant="showMine ? 'solid' : 'subtle'"
        icon="i-tabler-briefcase"
        @click="toggleMine">
        {{ t('market.myMarket') }}
      </UButton>
    </PageHeader>

    <MarketMyPanel v-if="showMine" />

    <!-- Search -->
    <div v-else-if="!selectedSlug" class="flex min-h-0 flex-1 flex-col">
      <div class="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 pt-6">
        <div class="flex w-full items-center gap-2">
          <UInput
            v-model="q"
            icon="i-tabler-search"
            size="lg"
            class="flex-1"
            :placeholder="t('market.searchPlaceholder')"
            autofocus />
        </div>
        <div class="flex flex-wrap justify-center gap-1.5">
          <button
            v-for="word in suggestions"
            :key="word"
            type="button"
            class="rounded-full border border-default bg-elevated/40 px-3 py-1 text-xs text-muted transition-colors hover:border-primary/35 hover:text-primary"
            @click="searchSuggestion(word)">
            {{ word }}
          </button>
        </div>
      </div>
      <div class="mt-5 flex min-h-0 flex-1 flex-col">
        <EmptyState
          v-if="appliedQ.length < 2"
          icon="i-tabler-search"
          :title="t('market.searchEmpty')" />
        <LoadingBlock v-else-if="searchQuery.isPending.value" :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="searchQuery.isError.value"
          :message="getApiErrorMessage(searchQuery.error.value)"
          @retry="searchQuery.refetch()" />
        <EmptyState
          v-else-if="!searchQuery.data.value?.length"
          icon="i-tabler-building-store"
          :title="t('market.noItems')" />
        <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <div class="mx-auto grid max-w-5xl grid-cols-2 gap-2 xl:grid-cols-3">
            <button
              v-for="item in searchQuery.data.value"
              :key="item.slug"
              type="button"
              class="flex items-center gap-3 rounded-xl border border-default bg-elevated/35 p-2.5 text-left transition-colors hover:border-primary/35 hover:bg-elevated/70"
              @click="selectItem(item)">
              <div
                class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-default/60">
                <img
                  v-if="item.iconUrl"
                  :src="item.iconUrl"
                  alt=""
                  class="size-full object-contain"
                  loading="lazy" />
                <UIcon v-else name="i-tabler-building-store" class="size-5 text-muted" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="truncate text-[13px] font-semibold text-default">
                  {{ itemName(item) }}
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted">
                  <UBadge v-if="item.vaulted" size="sm" color="warning" variant="subtle">
                    Vaulted
                  </UBadge>
                  <span v-if="item.ducats">{{ item.ducats }} {{ t('market.ducats') }}</span>
                  <span class="truncate">{{ item.tags.slice(0, 2).join(' · ') }}</span>
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Item detail -->
    <div v-else class="flex min-h-0 flex-1 flex-col">
      <LoadingBlock v-if="itemQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="itemQuery.isError.value"
        :message="getApiErrorMessage(itemQuery.error.value)"
        @retry="itemQuery.refetch()" />
      <div v-else-if="itemResponse && selectedItem" class="flex min-h-0 flex-1 flex-col gap-3">
        <div
          class="flex shrink-0 flex-wrap items-center gap-3 rounded-xl border border-default bg-elevated/35 p-3">
          <div
            class="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-default/60">
            <img
              v-if="selectedItem.iconUrl"
              :src="selectedItem.iconUrl"
              alt=""
              class="size-full object-contain" />
            <UIcon v-else name="i-tabler-building-store" class="size-6 text-muted" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-base font-semibold text-default">{{ itemName(selectedItem) }}</span>
              <UBadge v-if="selectedItem.vaulted" size="sm" color="warning" variant="subtle">
                Vaulted
              </UBadge>
              <UBadge
                v-for="tag in selectedItem.tags.slice(0, 3)"
                :key="tag"
                size="sm"
                color="neutral"
                variant="subtle">
                {{ tag }}
              </UBadge>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted">
              <span>
                {{ t('market.whisper') }}:
                {{ preferences.locale === 'en-US' ? selectedItem.nameZh : selectedItem.nameEn }}
              </span>
              <span v-if="selectedItem.ducats">
                {{ t('market.ducats') }} {{ selectedItem.ducats }}
              </span>
              <span v-if="selectedItem.maxRank !== null">Max rank {{ selectedItem.maxRank }}</span>
            </div>
          </div>
          <div class="flex shrink-0 gap-4 text-right">
            <div>
              <div class="text-[10px] text-muted">
                {{ t('market.sell') }} · {{ t('market.price') }}
              </div>
              <div class="font-mono text-lg font-semibold text-primary">
                {{ itemResponse.ours.summary.lowestSell ?? '—' }}
                <span class="text-[10px] text-muted">p</span>
              </div>
            </div>
            <div>
              <div class="text-[10px] text-muted">
                {{ t('market.buy') }} · {{ t('market.price') }}
              </div>
              <div class="font-mono text-lg font-semibold text-emerald-300">
                {{ itemResponse.ours.summary.highestBuy ?? '—' }}
                <span class="text-[10px] text-muted">p</span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <div class="flex items-center gap-1 rounded-lg bg-elevated/50 p-0.5">
            <button
              v-for="opt in [
                { value: 'sell', label: 'market.sell' },
                { value: 'buy', label: 'market.buy' },
              ]"
              :key="opt.value"
              type="button"
              class="rounded-md px-3 py-1 text-xs font-medium transition-colors"
              :class="
                orderType === opt.value ? 'bg-primary text-white' : 'text-muted hover:text-default'
              "
              @click="
                orderType = opt.value as 'sell' | 'buy';
                source = source
              ">
              {{ t(opt.label) }}
            </button>
          </div>
          <div class="flex items-center gap-1 rounded-lg bg-elevated/50 p-0.5">
            <button
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              :class="
                source === 'wfn' ? 'bg-primary/20 text-primary' : 'text-muted hover:text-default'
              "
              @click="source = 'wfn'">
              {{ t('market.sourceWfn') }}
            </button>
            <button
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
              :class="
                source === 'wm' ? 'bg-primary/20 text-primary' : 'text-muted hover:text-default'
              "
              :disabled="!wmSupported"
              :title="wmSupported ? '' : t('market.wmUnsupported')"
              @click="onSourceChange('wm')">
              {{ t('market.sourceWm') }}
            </button>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-for="opt in [
                { value: 'all', label: 'common.all' },
                { value: 'ingame', label: 'market.ingame' },
                { value: 'online', label: 'market.online' },
                { value: 'offline', label: 'market.offline' },
              ]"
              :key="opt.value"
              type="button"
              class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
              :class="
                statusFilter === opt.value
                  ? 'bg-primary/15 text-primary'
                  : 'bg-elevated/50 text-muted hover:text-default'
              "
              @click="statusFilter = opt.value as 'all' | 'online' | 'ingame' | 'offline'">
              {{ t(opt.label) }}
            </button>
          </div>
          <div
            v-if="session.signedIn"
            class="ml-auto flex items-center gap-2 text-[11px] text-muted">
            <span>{{ t('market.status') }}</span>
            <USelect
              :model-value="presenceQuery.data.value?.status ?? 'online'"
              :items="presenceItems"
              size="xs"
              class="w-32"
              @update:model-value="changePresence" />
          </div>
        </div>

        <div
          v-if="source === 'wm' && !session.signedIn"
          class="flex flex-1 items-center justify-center">
          <EmptyState icon="i-tabler-lock" :title="t('market.loginToViewWm')">
            <UButton size="sm" to="/login">{{ t('common.goLogin') }}</UButton>
          </EmptyState>
        </div>
        <div
          v-else-if="source === 'wm' && !wmSupported"
          class="flex flex-1 items-center justify-center">
          <EmptyState icon="i-tabler-cloud-off" :title="t('market.wmUnsupported')" />
        </div>
        <LoadingBlock
          v-else-if="source === 'wm' && wmOrdersQuery.isPending.value"
          :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="source === 'wm' && wmError"
          :message="wmError"
          @retry="wmOrdersQuery.refetch()" />
        <EmptyState v-else-if="!orders.length" icon="i-tabler-list" :title="t('market.noOrders')" />
        <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <div class="overflow-hidden rounded-xl border border-default">
            <div
              class="grid grid-cols-[minmax(0,1.5fr)_110px_80px_72px_72px_100px_minmax(0,1fr)_84px] items-center gap-2 border-b border-default bg-elevated/60 px-3 py-1.5 text-[10px] font-medium text-muted">
              <span>{{ t('market.seller') }}</span>
              <span>{{ t('market.status') }}</span>
              <span class="text-right">{{ t('market.reputation') }}</span>
              <span class="text-right">{{ t('market.price') }}</span>
              <span class="text-right">{{ t('market.quantity') }}</span>
              <span>{{ t('market.rank') }}</span>
              <span>{{ t('market.platform') }}</span>
              <span class="text-right">{{ t('market.whisper') }}</span>
            </div>
            <div
              v-for="order in orders"
              :key="`${order.kind}-${order.id}`"
              class="grid grid-cols-[minmax(0,1.5fr)_110px_80px_72px_72px_100px_minmax(0,1fr)_84px] items-center gap-2 border-b border-default/60 px-3 py-2 text-xs last:border-b-0 hover:bg-elevated/30">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="truncate font-medium text-default">{{ order.userName }}</span>
                  <UBadge v-if="order.mine" size="sm" color="primary" variant="subtle">
                    {{ t('market.myOrders') }}
                  </UBadge>
                </div>
                <div class="mt-0.5 text-[10px] text-muted">{{ order.time }}</div>
              </div>
              <span
                class="w-fit rounded-full px-2 py-0.5 text-[10px] font-medium"
                :class="statusClass(order.status)">
                {{ statusLabel(order.status) }}
              </span>
              <span class="text-right font-mono text-[11px] text-muted">
                {{ order.reputation ?? '—' }}
              </span>
              <span class="text-right font-mono text-sm font-semibold text-primary">
                {{ order.price }}
                <span class="text-[10px] font-normal text-muted">p</span>
              </span>
              <span class="text-right font-mono text-xs text-default">{{ order.quantity }}</span>
              <span class="truncate text-[11px] text-muted">
                {{ order.rank !== null ? `R${order.rank}` : ''
                }}{{ order.subtype ? ` ${subtypeLabel(order.subtype, preferences.locale)}` : ''
                }}{{ order.rank === null && !order.subtype ? '—' : '' }}
              </span>
              <span class="truncate text-[11px] text-muted">{{ order.platform }}</span>
              <UButton
                size="xs"
                color="neutral"
                variant="subtle"
                icon="i-tabler-copy"
                class="justify-self-end"
                @click="copyWhisper(order)">
                {{ t('market.copy') }}
              </UButton>
            </div>
          </div>
        </div>
        <p class="shrink-0 text-[10px] text-muted">
          {{ t('market.whisper') }}: {{ t('market.viewOnWeb') }} wfnexus.net
        </p>
      </div>
    </div>
  </div>
</template>
