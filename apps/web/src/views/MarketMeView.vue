<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  closeMarketOrder,
  completeMarketOrder,
  fetchMyMarketCredits,
  fetchMyMarketOrders,
  fetchMyMarketSummary,
  fetchMyMarketTransactions,
  marketKeys,
  relistMarketOrder,
  updateMarketProfile,
  type MarketOrderDto,
} from '@/api/market'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import MarketContextBar from '@/components/MarketContextBar.vue'
import MarketOrderDialog from '@/components/MarketOrderDialog.vue'
import { useMarketContext } from '@/composables/useMarketContext'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import {
  buildTradeAdCode,
  copyText,
  formatMarketDate,
  marketErrorMessage,
  subtypeLabel,
} from '@/lib/market'

type MarketMeTab = 'orders' | 'transactions' | 'credits'
type OrderStatusFilter = 'all' | 'active' | 'expired' | 'completed' | 'closed'

const ORDER_STATUSES: OrderStatusFilter[] = ['all', 'active', 'expired', 'completed', 'closed']

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const { realm, updateQuery } = useMarketContext()

useHead({ title: computed(() => t('meta.marketMeTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const activeTab = computed<MarketMeTab>(() => {
  const value = normalizeOptionalQuery(route.query.tab)
  if (value === 'transactions' || value === 'credits') return value
  return 'orders'
})
const orderStatus = computed<OrderStatusFilter>(() => {
  const value = normalizeOptionalQuery(route.query.status)
  if (value && ['active', 'expired', 'completed', 'closed'].includes(value)) {
    return value as OrderStatusFilter
  }
  return 'all'
})
const page = computed(() => parsePageQuery(route.query.page, 1))

function setTab(tab: MarketMeTab) {
  if (tab === activeTab.value) return
  updateQuery({ tab: tab === 'orders' ? undefined : tab, page: undefined, status: undefined })
}

function setStatus(status: OrderStatusFilter) {
  updateQuery({ status: status === 'all' ? undefined : status, page: undefined })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
}

const summaryQuery = useQuery({
  queryKey: computed(() => marketKeys.meSummary(realm.value)),
  queryFn: () => fetchMyMarketSummary(realm.value),
  enabled: computed(() => Boolean(user.value)),
  staleTime: 10_000,
})

const summary = computed(() => summaryQuery.data.value ?? null)

const ordersQuery = useQuery({
  queryKey: computed(() => marketKeys.meOrders(realm.value, orderStatus.value, page.value)),
  queryFn: () => fetchMyMarketOrders(realm.value, orderStatus.value, page.value),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'orders'),
  placeholderData: keepPreviousData,
  staleTime: 10_000,
})

const transactionsQuery = useQuery({
  queryKey: computed(() => marketKeys.meTransactions(realm.value, page.value)),
  queryFn: () => fetchMyMarketTransactions(realm.value, page.value),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'transactions'),
  placeholderData: keepPreviousData,
  staleTime: 10_000,
})

const creditsQuery = useQuery({
  queryKey: computed(() => marketKeys.meCredits(realm.value, page.value)),
  queryFn: () => fetchMyMarketCredits(realm.value, page.value),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'credits'),
  placeholderData: keepPreviousData,
  staleTime: 10_000,
})

const gameNameInput = ref('')
const savingProfile = ref(false)
const profileError = ref('')

watch(
  () => summary.value?.profile.gameName,
  (value) => {
    if (value !== undefined) gameNameInput.value = value ?? ''
  },
  { immediate: true },
)

const profileDirty = computed(() => gameNameInput.value.trim() !== (summary.value?.profile.gameName ?? ''))

async function saveProfile() {
  if (savingProfile.value) return
  profileError.value = ''
  const value = gameNameInput.value.trim()
  if (!value) {
    profileError.value = t('market.errors.INVALID_GAME_NAME')
    return
  }
  savingProfile.value = true
  try {
    await updateMarketProfile(realm.value, value)
    toast.add({ title: t('market.toast.profileSaved'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: ['market'] })
  } catch (error) {
    profileError.value = marketErrorMessage(error, (key) => t(key), t('market.me.profileSaveFailed'))
  } finally {
    savingProfile.value = false
  }
}

const editOpen = ref(false)
const editingOrder = ref<MarketOrderDto | null>(null)

function openEdit(order: MarketOrderDto) {
  editingOrder.value = order
  editOpen.value = true
}

const completeOpen = ref(false)
const completeTarget = ref<MarketOrderDto | null>(null)
const completeQuantity = ref('')
const completeCounterparty = ref('')
const completing = ref(false)
const completeError = ref('')

function openComplete(order: MarketOrderDto) {
  completeTarget.value = order
  completeQuantity.value = String(order.quantity)
  completeCounterparty.value = ''
  completeError.value = ''
  completeOpen.value = true
}

async function submitComplete() {
  if (completing.value || !completeTarget.value) return
  completeError.value = ''
  const trimmed = completeQuantity.value.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) {
    completeError.value = t('market.me.completeInvalid')
    return
  }
  completing.value = true
  try {
    await completeMarketOrder(completeTarget.value.id, {
      quantity: Number(trimmed),
      counterpartyGameName: completeCounterparty.value.trim() || null,
    })
    toast.add({ title: t('market.toast.orderCompleted'), color: 'success' })
    completeOpen.value = false
    await queryClient.invalidateQueries({ queryKey: ['market'] })
  } catch (error) {
    completeError.value = marketErrorMessage(error, (key) => t(key))
  } finally {
    completing.value = false
  }
}

const closingId = ref<string | null>(null)
const relistingId = ref<string | null>(null)

async function closeOrder(order: MarketOrderDto) {
  if (closingId.value) return
  closingId.value = order.id
  try {
    await closeMarketOrder(order.id)
    toast.add({ title: t('market.toast.orderClosed'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: ['market'] })
  } catch (error) {
    toast.add({ title: marketErrorMessage(error, (key) => t(key)), color: 'error' })
  } finally {
    closingId.value = null
  }
}

async function relistOrder(order: MarketOrderDto) {
  if (relistingId.value) return
  relistingId.value = order.id
  try {
    await relistMarketOrder(order.id)
    toast.add({ title: t('market.toast.orderRelisted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: ['market'] })
  } catch (error) {
    toast.add({ title: marketErrorMessage(error, (key) => t(key)), color: 'error' })
  } finally {
    relistingId.value = null
  }
}

function onOrderSaved() {
  void queryClient.invalidateQueries({ queryKey: ['market'] })
}

async function copyAd(order: MarketOrderDto) {
  const code = buildTradeAdCode(order)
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

function statusLabel(status: MarketOrderDto['status']): string {
  return t(`market.orderStatus.${status}`)
}

function orderSubtype(order: { subtype: string | null }): string | null {
  return subtypeLabel(order.subtype, locale.value)
}

function statusColor(status: MarketOrderDto['status']): 'success' | 'warning' | 'neutral' | 'info' {
  if (status === 'active') return 'success'
  if (status === 'expired') return 'warning'
  if (status === 'completed') return 'info'
  return 'neutral'
}

function goItem(slug: string) {
  void router.push({
    name: 'market-item',
    params: { slug },
    query: {},
  })
}

const currentQuery = computed(() => {
  if (activeTab.value === 'orders') return ordersQuery
  if (activeTab.value === 'transactions') return transactionsQuery
  return creditsQuery
})

const currentTotal = computed(() => currentQuery.value.data.value?.total ?? 0)
const totalPages = computed(() => Math.max(1, Math.ceil(currentTotal.value / 20)))
</script>

<template>
  <div class="space-y-5" data-testid="market-me-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">{{ t('market.me.title') }}</h1>
        <p class="mt-1 text-sm text-muted">{{ t('market.me.subtitle') }}</p>
      </div>
      <MarketContextBar />
    </div>

    <UCard v-if="summaryQuery.isPending.value">
      <div class="space-y-3">
        <div class="h-8 w-1/3 animate-pulse rounded-lg bg-elevated" />
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div v-for="index in 5" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="summaryQuery.isError.value || !summary">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="marketErrorMessage(summaryQuery.error.value, (key) => t(key), t('market.me.loadFailed'))"
        />
        <UButton variant="outline" color="neutral" @click="summaryQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else>
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="font-semibold text-highlighted">{{ t('market.me.profileTitle') }}</h2>
              <p class="mt-1 text-sm text-muted">
                {{
                  t('market.me.profileRealmHint', {
                    realm: realm === 'cn' ? t('market.realmCn') : t('market.realmGlobal'),
                  })
                }}
              </p>
            </div>
          </div>
        </template>
        <form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="saveProfile">
          <div class="min-w-0 flex-1">
            <label for="market-game-name" class="mb-1 block text-xs font-medium text-muted">
              {{ t('market.me.gameNameLabel') }}
            </label>
            <UInput
              id="market-game-name"
              v-model="gameNameInput"
              :placeholder="t('market.me.gameNamePlaceholder')"
              maxlength="32"
              class="w-full"
              data-testid="market-game-name-input"
            />
            <p class="mt-1 text-xs text-muted">{{ t('market.me.gameNameHint') }}</p>
          </div>
          <UButton
            type="submit"
            :loading="savingProfile"
            :disabled="!profileDirty || savingProfile"
            data-testid="market-save-game-name"
          >
            {{ t('market.me.saveProfile') }}
          </UButton>
        </form>
        <p v-if="profileError" class="mt-2 text-sm text-error">{{ profileError }}</p>
      </UCard>

      <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.credit') }}</p>
          <p class="mt-1 text-xl font-semibold text-primary">{{ summary.stats.credit }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.activeOrders') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">
            {{ summary.stats.activeOrders }}
            <span class="text-xs font-normal text-muted">/ {{ summary.limits.maxActiveOrders }}</span>
          </p>
          <p class="mt-0.5 text-[11px] text-muted">
            {{ t('market.me.activeBreakdown', { sell: summary.stats.activeSell, buy: summary.stats.activeBuy }) }}
          </p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.completedOrders') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ summary.stats.completedOrders }}</p>
          <p class="mt-0.5 text-[11px] text-muted">
            {{ t('market.me.completedQty', { count: summary.stats.completedQuantity }) }}
          </p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.soldVolume') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ summary.stats.soldVolume }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.boughtVolume') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ summary.stats.boughtVolume }}</p>
        </UCard>
      </div>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex gap-1 rounded-lg bg-elevated/50 p-1" role="tablist">
              <button
                type="button"
                class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                :class="activeTab === 'orders' ? 'bg-default text-primary shadow-sm' : 'text-muted'"
                @click="setTab('orders')"
              >
                {{ t('market.me.tabs.orders') }}
              </button>
              <button
                type="button"
                class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                :class="activeTab === 'transactions' ? 'bg-default text-primary shadow-sm' : 'text-muted'"
                @click="setTab('transactions')"
              >
                {{ t('market.me.tabs.transactions') }}
              </button>
              <button
                type="button"
                class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                :class="activeTab === 'credits' ? 'bg-default text-primary shadow-sm' : 'text-muted'"
                @click="setTab('credits')"
              >
                {{ t('market.me.tabs.credits') }}
              </button>
            </div>
            <div v-if="activeTab === 'orders'" class="flex flex-wrap gap-1">
              <UButton
                v-for="status in ORDER_STATUSES"
                :key="status"
                size="xs"
                :variant="orderStatus === status ? 'solid' : 'ghost'"
                :color="orderStatus === status ? 'primary' : 'neutral'"
                @click="setStatus(status)"
              >
                {{ status === 'all' ? t('market.me.statusAll') : statusLabel(status) }}
              </UButton>
            </div>
          </div>
        </template>

        <div v-if="currentQuery.isPending.value" class="space-y-2">
          <div v-for="index in 3" :key="index" class="h-20 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="currentQuery.isError.value" class="space-y-3">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="marketErrorMessage(currentQuery.error.value, (key) => t(key))"
          />
          <UButton size="sm" variant="outline" color="neutral" @click="currentQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>

        <template v-else>
          <!-- Orders -->
          <div v-if="activeTab === 'orders'">
            <div v-if="ordersQuery.data.value?.items.length" class="space-y-2">
              <article
                v-for="order in ordersQuery.data.value.items"
                :key="order.id"
                class="rounded-xl border border-default p-3"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex min-w-0 items-center gap-3">
                    <CatalogImage :src="order.iconUrl" :alt="order.itemNameZh" class="size-10 shrink-0" />
                    <div class="min-w-0">
                      <button
                        type="button"
                        class="flex flex-wrap items-center gap-1.5 text-left"
                        @click="goItem(order.itemKey)"
                      >
                        <span class="truncate font-medium text-highlighted">
                          {{ locale.startsWith('zh') ? order.itemNameZh : order.itemNameEn }}
                        </span>
                        <UBadge :color="order.type === 'sell' ? 'primary' : 'info'" variant="soft" size="sm">
                          {{ order.type === 'sell' ? t('market.typeSell') : t('market.typeBuy') }}
                        </UBadge>
                        <UBadge :color="statusColor(order.status)" variant="soft" size="sm">
                          {{ statusLabel(order.status) }}
                        </UBadge>
                      </button>
                      <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span class="font-medium text-highlighted">{{ order.platinum }} {{ t('market.platinum') }}</span>
                        <span>x{{ order.quantity }}</span>
                        <span v-if="order.rank !== null">R{{ order.rank }}</span>
                        <span v-if="orderSubtype(order)">{{ orderSubtype(order) }}</span>
                        <span v-if="order.perTrade">{{ t('market.perTradeShort', { count: order.perTrade }) }}</span>
                        <span v-if="order.amberStars !== null">
                          {{ t('market.order.stars', { amber: order.amberStars, cyan: order.cyanStars ?? 0 }) }}
                        </span>
                      </p>
                      <p class="mt-1 text-[11px] text-muted">
                        <span v-if="order.status === 'active'">
                          {{ t('market.expiresAt', { date: formatMarketDate(order.expiresAt, locale) }) }}
                        </span>
                        <span v-else-if="order.status === 'completed' && order.completedAt">
                          {{ t('market.me.completedAt', { date: formatMarketDate(order.completedAt, locale) }) }}
                        </span>
                        <span v-else>
                          {{ t('market.me.createdAt', { date: formatMarketDate(order.createdAt, locale) }) }}
                        </span>
                        · {{ order.owner.gameName }}
                      </p>
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UButton size="xs" variant="outline" color="neutral" icon="i-tabler-copy" @click="copyAd(order)">
                      {{ t('market.me.copyAd') }}
                    </UButton>
                    <template v-if="order.status === 'active'">
                      <UButton size="xs" variant="outline" color="neutral" @click="openEdit(order)">
                        {{ t('market.edit') }}
                      </UButton>
                      <UButton size="xs" @click="openComplete(order)">
                        {{ t('market.me.markComplete') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="ghost"
                        color="error"
                        :loading="closingId === order.id"
                        @click="closeOrder(order)"
                      >
                        {{ t('market.me.closeOrder') }}
                      </UButton>
                    </template>
                    <template v-else-if="order.status === 'expired'">
                      <UButton
                        size="xs"
                        :loading="relistingId === order.id"
                        @click="relistOrder(order)"
                      >
                        {{ t('market.me.relist') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="ghost"
                        color="error"
                        :loading="closingId === order.id"
                        @click="closeOrder(order)"
                      >
                        {{ t('market.me.closeOrder') }}
                      </UButton>
                    </template>
                  </div>
                </div>
              </article>
            </div>
            <p v-else class="py-8 text-center text-sm text-muted">{{ t('market.me.noOrders') }}</p>
          </div>

          <!-- Transactions -->
          <div v-else-if="activeTab === 'transactions'">
            <div v-if="transactionsQuery.data.value?.items.length" class="space-y-2">
              <article
                v-for="tx in transactionsQuery.data.value.items"
                :key="tx.id"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default p-3"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <CatalogImage :src="tx.iconUrl" :alt="tx.itemNameZh" class="size-10 shrink-0" />
                  <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-1.5">
                      <span class="truncate font-medium text-highlighted">
                        {{ locale.startsWith('zh') ? tx.itemNameZh : tx.itemNameEn }}
                      </span>
                      <UBadge :color="tx.type === 'sell' ? 'primary' : 'info'" variant="soft" size="sm">
                        {{ tx.type === 'sell' ? t('market.typeSell') : t('market.typeBuy') }}
                      </UBadge>
                      <span v-if="tx.rank !== null" class="text-xs text-muted">R{{ tx.rank }}</span>
                      <span v-if="subtypeLabel(tx.subtype, locale)" class="text-xs text-muted">
                        {{ subtypeLabel(tx.subtype, locale) }}
                      </span>
                    </p>
                    <p class="mt-1 text-xs text-muted">
                      {{ t('market.me.txLine', { quantity: tx.quantity, price: tx.platinum, date: formatMarketDate(tx.createdAt, locale) }) }}
                      <template v-if="tx.counterpartyGameName">
                        · {{ t('market.me.counterparty', { name: tx.counterpartyGameName }) }}
                      </template>
                    </p>
                  </div>
                </div>
                <span class="text-sm font-semibold text-highlighted">
                  {{ tx.total }} {{ t('market.platinum') }}
                </span>
              </article>
            </div>
            <p v-else class="py-8 text-center text-sm text-muted">{{ t('market.me.noTransactions') }}</p>
          </div>

          <!-- Credits -->
          <div v-else>
            <div v-if="creditsQuery.data.value?.items.length" class="space-y-2">
              <article
                v-for="credit in creditsQuery.data.value.items"
                :key="credit.id"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default p-3"
              >
                <div class="flex items-center gap-2">
                  <span class="flex size-8 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                    {{ (credit.from.gameName ?? credit.from.name ?? '?').slice(0, 1).toUpperCase() }}
                  </span>
                  <div>
                    <p class="text-sm font-medium text-highlighted">
                      {{ credit.from.gameName ?? credit.from.name }}
                    </p>
                    <p class="text-xs text-muted">
                      {{ t('market.me.creditLine', { date: formatMarketDate(credit.createdAt, locale) }) }}
                    </p>
                  </div>
                </div>
                <UBadge color="success" variant="soft" size="sm">+1</UBadge>
              </article>
            </div>
            <p v-else class="py-8 text-center text-sm text-muted">{{ t('market.me.noCredits') }}</p>
          </div>
        </template>

        <div v-if="currentTotal > 0" class="mt-4">
          <DatabasePagination :page="page" :total-pages="totalPages" @update:page="setPage" />
        </div>
      </UCard>
    </template>

    <MarketOrderDialog
      v-if="editingOrder"
      v-model:open="editOpen"
      :realm="realm"
      mode="edit"
      :order="editingOrder"
      @saved="onOrderSaved"
    />

    <UModal
      v-model:open="completeOpen"
      :title="t('market.me.completeTitle')"
      :description="t('market.me.completeDescription')"
    >
      <template #body>
        <form v-if="completeTarget" class="space-y-4" @submit.prevent="submitComplete">
          <div class="rounded-xl border border-default bg-elevated/30 p-3">
            <p class="font-medium text-highlighted">
              {{ locale.startsWith('zh') ? completeTarget.itemNameZh : completeTarget.itemNameEn }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ completeTarget.platinum }} {{ t('market.platinum') }} · x{{ completeTarget.quantity }}
              <span v-if="completeTarget.perTrade"> · {{ t('market.perTradeShort', { count: completeTarget.perTrade }) }}</span>
            </p>
          </div>
          <div>
            <label for="market-complete-quantity" class="mb-1 block text-xs font-medium text-muted">
              {{ t('market.me.completeQuantity') }}
            </label>
            <UInput
              id="market-complete-quantity"
              v-model="completeQuantity"
              type="number"
              min="1"
              :max="completeTarget.quantity"
              class="w-full"
            />
            <p class="mt-1 text-xs text-muted">{{ t('market.me.completePartialHint') }}</p>
          </div>
          <div>
            <label for="market-complete-counterparty" class="mb-1 block text-xs font-medium text-muted">
              {{ t('market.me.counterpartyLabel') }}
            </label>
            <UInput
              id="market-complete-counterparty"
              v-model="completeCounterparty"
              maxlength="32"
              class="w-full"
              :placeholder="t('market.me.counterpartyPlaceholder')"
            />
          </div>
          <UAlert v-if="completeError" color="error" variant="subtle" icon="i-tabler-alert-circle" :title="completeError" />
          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" :disabled="completing" @click="completeOpen = false">
              {{ t('market.cancel') }}
            </UButton>
            <UButton type="submit" :loading="completing">{{ t('market.me.confirmComplete') }}</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
