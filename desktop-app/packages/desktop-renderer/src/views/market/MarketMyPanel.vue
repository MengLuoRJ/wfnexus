<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  closeMarketOrder,
  completeMarketOrder,
  fetchMyMarketOrders,
  fetchMyMarketSummary,
  fetchMyMarketTransactions,
  relistMarketOrder,
  updateMarketProfile,
  type MarketOrderDto,
} from '@/api/market'
import { getApiErrorMessage } from '@/api/http'
import { formatMarketDate, subtypeLabel } from '@/lib/market'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()

const realm = computed(() => preferences.realm)
const status = ref<'all' | 'active' | 'expired' | 'completed' | 'closed'>('active')
const page = ref(1)
const gameName = ref('')
const savingName = ref(false)
const busyOrder = ref<string | null>(null)
const tab = ref<'orders' | 'transactions'>('orders')
const txPage = ref(1)

const summaryQuery = useQuery({
  queryKey: computed(() => ['market-me-summary', realm.value, session.user?.id]),
  queryFn: () => fetchMyMarketSummary(realm.value),
  enabled: computed(() => session.signedIn),
})
const ordersQuery = useQuery({
  queryKey: computed(() => [
    'market-me-orders',
    realm.value,
    session.user?.id,
    status.value,
    page.value,
  ]),
  queryFn: () => fetchMyMarketOrders(realm.value, status.value, page.value),
  enabled: computed(() => session.signedIn && tab.value === 'orders'),
})
const transactionsQuery = useQuery({
  queryKey: computed(() => ['market-me-transactions', realm.value, session.user?.id, txPage.value]),
  queryFn: () => fetchMyMarketTransactions(realm.value, txPage.value),
  enabled: computed(() => session.signedIn && tab.value === 'transactions'),
})

watch(
  () => summaryQuery.data.value?.profile.gameName,
  (value) => {
    if (value !== undefined) gameName.value = value ?? ''
  },
  { immediate: true },
)

const statusOptions = computed(() => [
  { value: 'active', label: t('market.active') },
  { value: 'expired', label: t('market.expired') },
  { value: 'completed', label: t('market.completed') },
  { value: 'closed', label: t('market.closed') },
  { value: 'all', label: t('common.all') },
])

function orderName(order: MarketOrderDto): string {
  return preferences.locale === 'en-US'
    ? order.itemNameEn || order.itemNameZh
    : order.itemNameZh || order.itemNameEn
}

async function refresh() {
  await queryClient.invalidateQueries({ queryKey: ['market-me-orders'] })
  await queryClient.invalidateQueries({ queryKey: ['market-me-summary'] })
}

async function saveProfile() {
  savingName.value = true
  try {
    await updateMarketProfile(realm.value, gameName.value.trim())
    await queryClient.invalidateQueries({ queryKey: ['market-me-summary'] })
    toast.add({ color: 'success', title: t('market.nameSaved') })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  } finally {
    savingName.value = false
  }
}

async function runAction(order: MarketOrderDto, action: 'complete' | 'close' | 'relist') {
  busyOrder.value = order.id
  try {
    if (action === 'complete') await completeMarketOrder(order.id)
    else if (action === 'close') {
      if (!window.confirm(t('market.closeOrder') + '?')) return
      await closeMarketOrder(order.id)
    } else await relistMarketOrder(order.id)
    await refresh()
    toast.add({
      color: 'success',
      title: t(
        action === 'relist'
          ? 'market.relisted'
          : action === 'close'
            ? 'market.orderClosed'
            : 'market.completed',
      ),
    })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  } finally {
    busyOrder.value = null
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3">
    <div class="grid grid-cols-4 gap-2.5">
      <div class="rounded-xl border border-default bg-elevated/35 p-3">
        <div class="text-[11px] text-muted">{{ t('market.credits') }}</div>
        <div class="mt-1 font-mono text-2xl font-semibold text-primary">
          {{ summaryQuery.data.value?.stats.credit ?? '—' }}
        </div>
      </div>
      <div class="rounded-xl border border-default bg-elevated/35 p-3">
        <div class="text-[11px] text-muted">{{ t('market.myOrders') }}</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="font-mono text-2xl font-semibold text-default">
            {{ summaryQuery.data.value?.stats.activeOrders ?? '—' }}
          </span>
          <span class="text-[11px] text-muted">
            / {{ summaryQuery.data.value?.limits.maxActiveOrders ?? '—' }}
          </span>
        </div>
      </div>
      <div class="rounded-xl border border-default bg-elevated/35 p-3">
        <div class="text-[11px] text-muted">
          {{ t('market.sellOrders') }} / {{ t('market.buyOrders') }}
        </div>
        <div class="mt-1 font-mono text-2xl font-semibold text-default">
          {{ summaryQuery.data.value?.stats.activeSell ?? '—' }}
          <span class="text-sm text-muted">
            / {{ summaryQuery.data.value?.stats.activeBuy ?? '—' }}
          </span>
        </div>
      </div>
      <div class="rounded-xl border border-default bg-elevated/35 p-3">
        <div class="text-[11px] text-muted">{{ t('market.completed') }}</div>
        <div class="mt-1 font-mono text-2xl font-semibold text-default">
          {{ summaryQuery.data.value?.stats.completedOrders ?? '—' }}
        </div>
      </div>
    </div>

    <div
      class="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-default bg-elevated/35 px-3 py-2.5">
      <span class="text-xs font-medium text-muted">{{ t('market.gameName') }}</span>
      <UInput v-model="gameName" size="sm" class="w-48" placeholder="Tenno#1234" />
      <UButton size="sm" :loading="savingName" @click="saveProfile">
        {{ t('market.saveName') }}
      </UButton>
      <UBadge
        v-if="summaryQuery.data.value?.profile.gameName"
        size="sm"
        color="success"
        variant="subtle">
        {{ summaryQuery.data.value.profile.gameName }}
      </UBadge>
      <UBadge v-else size="sm" color="warning" variant="subtle">{{ t('market.gameName') }}</UBadge>
    </div>

    <div class="flex shrink-0 items-center gap-2">
      <button
        v-for="item in [
          { key: 'orders', label: 'market.myOrders' },
          { key: 'transactions', label: 'market.transactions' },
        ]"
        :key="item.key"
        type="button"
        class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
        :class="
          tab === item.key
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        @click="tab = item.key as 'orders' | 'transactions'">
        {{ t(item.label) }}
      </button>
      <USelect
        v-if="tab === 'orders'"
        v-model="status"
        :items="statusOptions"
        size="xs"
        class="w-32"
        @update:model-value="page = 1" />
      <UButton
        class="ml-auto"
        size="xs"
        color="neutral"
        variant="subtle"
        icon="i-tabler-refresh"
        @click="refresh">
        {{ t('common.refresh') }}
      </UButton>
    </div>

    <template v-if="tab === 'orders'">
      <LoadingBlock v-if="ordersQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="ordersQuery.isError.value"
        :message="getApiErrorMessage(ordersQuery.error.value)"
        @retry="ordersQuery.refetch()" />
      <EmptyState
        v-else-if="!ordersQuery.data.value?.items.length"
        icon="i-tabler-briefcase"
        :title="t('market.noMyOrders')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="overflow-hidden rounded-xl border border-default">
          <div
            class="grid grid-cols-[70px_minmax(0,1.6fr)_70px_64px_70px_100px_110px_150px] items-center gap-2 border-b border-default bg-elevated/60 px-3 py-1.5 text-[10px] font-medium text-muted">
            <span>{{ t('market.status') }}</span>
            <span>Item</span>
            <span class="text-right">{{ t('market.price') }}</span>
            <span class="text-right">{{ t('market.quantity') }}</span>
            <span>Type</span>
            <span>{{ t('market.status') }}</span>
            <span>{{ t('account.lastActive') }}</span>
            <span class="text-right">{{ t('community.comments') }}</span>
          </div>
          <div
            v-for="order in ordersQuery.data.value.items"
            :key="order.id"
            class="grid grid-cols-[70px_minmax(0,1.6fr)_70px_64px_70px_100px_110px_150px] items-center gap-2 border-b border-default/60 px-3 py-2 text-xs last:border-b-0">
            <span>
              <UBadge
                size="sm"
                :color="order.type === 'sell' ? 'primary' : 'success'"
                variant="subtle">
                {{ order.type === 'sell' ? t('market.sell') : t('market.buy') }}
              </UBadge>
            </span>
            <div class="flex min-w-0 items-center gap-2">
              <img
                v-if="order.iconUrl"
                :src="order.iconUrl"
                alt=""
                class="size-7 shrink-0 object-contain"
                loading="lazy" />
              <span class="truncate font-medium text-default">{{ orderName(order) }}</span>
            </div>
            <span class="text-right font-mono font-semibold text-primary">
              {{ order.platinum }}p
            </span>
            <span class="text-right font-mono">{{ order.quantity }}</span>
            <span class="truncate text-[11px] text-muted">
              {{ subtypeLabel(order.subtype, preferences.locale) || '—' }}
            </span>
            <UBadge
              size="sm"
              :color="
                order.status === 'active'
                  ? 'success'
                  : order.status === 'expired'
                    ? 'warning'
                    : 'neutral'
              "
              variant="subtle">
              {{ t(`market.${order.status}`) }}
            </UBadge>
            <span class="truncate text-[11px] text-muted">
              {{ formatMarketDate(order.updatedAt, preferences.locale) }}
            </span>
            <div class="flex justify-end gap-1">
              <UButton
                v-if="order.status === 'active'"
                size="xs"
                color="success"
                variant="subtle"
                :loading="busyOrder === order.id"
                @click="runAction(order, 'complete')">
                {{ t('market.completed') }}
              </UButton>
              <UButton
                v-if="order.status === 'active'"
                size="xs"
                color="neutral"
                variant="ghost"
                :disabled="busyOrder === order.id"
                @click="runAction(order, 'close')">
                {{ t('market.closeOrder') }}
              </UButton>
              <UButton
                v-if="order.status === 'expired'"
                size="xs"
                color="primary"
                variant="subtle"
                :loading="busyOrder === order.id"
                @click="runAction(order, 'relist')">
                {{ t('market.relist') }}
              </UButton>
            </div>
          </div>
        </div>
        <PaginationBar
          :page="ordersQuery.data.value.page"
          :total-pages="
            Math.max(
              1,
              Math.ceil(
                ordersQuery.data.value.total / Math.max(1, ordersQuery.data.value.pageSize),
              ),
            )
          "
          :total="ordersQuery.data.value.total"
          @update:page="page = $event" />
      </div>
    </template>

    <template v-else>
      <LoadingBlock v-if="transactionsQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="transactionsQuery.isError.value"
        :message="getApiErrorMessage(transactionsQuery.error.value)"
        @retry="transactionsQuery.refetch()" />
      <EmptyState
        v-else-if="!transactionsQuery.data.value?.items.length"
        icon="i-tabler-receipt"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="overflow-hidden rounded-xl border border-default">
          <div
            class="grid grid-cols-[84px_minmax(0,1.6fr)_64px_70px_90px_minmax(0,1fr)] items-center gap-2 border-b border-default bg-elevated/60 px-3 py-1.5 text-[10px] font-medium text-muted">
            <span>{{ t('market.status') }}</span>
            <span>Item</span>
            <span class="text-right">{{ t('market.quantity') }}</span>
            <span class="text-right">{{ t('market.price') }}</span>
            <span>{{ t('market.platform') }}</span>
            <span>{{ t('account.lastActive') }}</span>
          </div>
          <div
            v-for="tx in transactionsQuery.data.value.items"
            :key="tx.id"
            class="grid grid-cols-[84px_minmax(0,1.6fr)_64px_70px_90px_minmax(0,1fr)] items-center gap-2 border-b border-default/60 px-3 py-2 text-xs last:border-b-0">
            <UBadge size="sm" :color="tx.type === 'sell' ? 'primary' : 'success'" variant="subtle">
              {{ tx.type === 'sell' ? t('market.sell') : t('market.buy') }}
            </UBadge>
            <span class="truncate text-default">
              {{ tx.itemNameZh || tx.itemNameEn || tx.itemKey }}
            </span>
            <span class="text-right font-mono">{{ tx.quantity }}</span>
            <span class="text-right font-mono text-primary">{{ tx.platinum }}p</span>
            <span class="truncate text-[11px] text-muted">{{ tx.ownerGameName || '—' }}</span>
            <span class="truncate text-[11px] text-muted">
              {{ formatMarketDate(tx.createdAt, preferences.locale) }}
            </span>
          </div>
        </div>
        <PaginationBar
          :page="transactionsQuery.data.value.page"
          :total-pages="
            Math.max(
              1,
              Math.ceil(
                transactionsQuery.data.value.total /
                  Math.max(1, transactionsQuery.data.value.pageSize),
              ),
            )
          "
          :total="transactionsQuery.data.value.total"
          @update:page="txPage = $event" />
      </div>
    </template>
  </div>
</template>
