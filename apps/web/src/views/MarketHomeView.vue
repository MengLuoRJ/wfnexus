<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  fetchMyMarketSummary,
  marketKeys,
  searchMarketItems,
  type MarketItemDto,
} from '@/api/market'
import CatalogImage from '@/components/CatalogImage.vue'
import MarketContextBar from '@/components/MarketContextBar.vue'
import { useMarketContext } from '@/composables/useMarketContext'
import { normalizeOptionalQuery } from '@/lib/database'

const { t, locale } = useI18n()
const router = useRouter()
const { route, realm, orderType, setOrderType, updateQuery } = useMarketContext()

useHead({ title: computed(() => t('meta.marketTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const searchInput = ref(queryText.value)
let searchTimer: number | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value.trim()) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) updateQuery({ q: next || undefined })
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const {
  data: results,
  isPending: searchPending,
  isError: searchError,
  refetch: refetchSearch,
} = useQuery({
  queryKey: computed(() => marketKeys.search(queryText.value, realm.value)),
  queryFn: ({ signal }) => searchMarketItems(queryText.value, realm.value, signal),
  enabled: computed(() => queryText.value.length > 0),
  placeholderData: keepPreviousData,
  staleTime: 60_000,
})

const { data: summary } = useQuery({
  queryKey: computed(() => marketKeys.meSummary(realm.value)),
  queryFn: () => fetchMyMarketSummary(realm.value),
  enabled: computed(() => Boolean(user.value)),
  staleTime: 15_000,
})

function goItem(item: MarketItemDto) {
  void router.push({
    name: 'market-item',
    params: { slug: item.slug },
    query: {
      ...(orderType.value === 'buy' ? { type: 'buy' } : {}),
    },
  })
}

function goMyMarket() {
  void router.push({ name: 'market-me' })
}

function groupLabel(group: MarketItemDto['group']): string {
  const key = `market.groups.${group}`
  const label = t(key)
  return label === key ? group : label
}
</script>

<template>
  <div class="space-y-6" data-testid="market-home-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('market.title') }}
        </h1>
        <p class="mt-1 text-sm text-muted">{{ t('market.subtitle') }}</p>
      </div>
      <MarketContextBar :show-source="false" />
    </div>

    <UCard>
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <div
            class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
            role="group"
            :aria-label="t('market.switchOrderTypeLabel')"
            data-testid="market-home-order-type"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-medium transition-colors"
              :class="
                orderType === 'sell'
                  ? 'bg-primary text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              :aria-pressed="orderType === 'sell'"
              :title="t('market.browseSellHint')"
              data-testid="market-home-intent-sell"
              @click="setOrderType('sell')"
            >
              <UIcon name="i-lucide-upload" class="size-3.5" />
              {{ t('market.browseSell') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-medium transition-colors"
              :class="
                orderType === 'buy'
                  ? 'bg-primary text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              :aria-pressed="orderType === 'buy'"
              :title="t('market.browseBuyHint')"
              data-testid="market-home-intent-buy"
              @click="setOrderType('buy')"
            >
              <UIcon name="i-lucide-download" class="size-3.5" />
              {{ t('market.browseBuy') }}
            </button>
          </div>
          <span class="text-xs text-muted">
            {{ orderType === 'sell' ? t('market.browseSellHint') : t('market.browseBuyHint') }}
          </span>
        </div>

        <div class="flex items-center gap-2 rounded-2xl border border-default bg-elevated/30 p-2">
          <UIcon name="i-lucide-search" class="ms-2 size-6 shrink-0 text-muted" />
          <input
            v-model="searchInput"
            type="search"
            class="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-base text-highlighted outline-none placeholder:text-muted sm:text-lg"
            :placeholder="t('market.searchPlaceholder')"
            data-testid="market-search-input"
          />
          <UButton v-if="searchInput" variant="ghost" color="neutral" size="sm" @click="searchInput = ''">
            {{ t('market.clear') }}
          </UButton>
        </div>

        <div v-if="queryText">
          <div v-if="searchPending" class="space-y-2">
            <div v-for="index in 4" :key="index" class="h-14 animate-pulse rounded-xl bg-elevated" />
          </div>
          <UAlert
            v-else-if="searchError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('market.searchFailed')"
          >
            <template #actions>
              <UButton size="xs" variant="outline" color="neutral" @click="refetchSearch()">
                {{ t('common.retry') }}
              </UButton>
            </template>
          </UAlert>
          <div v-else-if="results?.length" class="space-y-1.5" data-testid="market-search-results">
            <button
              v-for="item in results"
              :key="item.slug"
              type="button"
              class="flex w-full items-center gap-3 rounded-xl border border-transparent px-2 py-2 text-left transition-colors hover:border-default hover:bg-elevated/50"
              @click="goItem(item)"
            >
              <CatalogImage :src="item.iconUrl" :alt="item.nameZh" class="size-11 shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">
                  {{ locale.startsWith('zh') ? item.nameZh : item.nameEn }}
                </span>
                <span class="block truncate text-xs text-muted">
                  {{ locale.startsWith('zh') ? item.nameEn : item.nameZh }}
                </span>
              </span>
              <UBadge color="neutral" variant="soft" size="sm" class="hidden sm:inline-flex">
                {{ groupLabel(item.group) }}
              </UBadge>
              <UBadge v-if="item.vaulted" color="warning" variant="soft" size="sm" class="hidden sm:inline-flex">
                {{ t('market.vaulted') }}
              </UBadge>
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
            </button>
          </div>
          <p v-else class="py-6 text-center text-sm text-muted">{{ t('market.noItems') }}</p>
        </div>

        <p v-else class="text-xs text-muted">{{ t('market.home.searchHint') }}</p>
      </div>
    </UCard>

    <UCard v-if="user && summary" data-testid="market-home-summary">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-semibold text-highlighted">{{ t('market.home.myMarketTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">
              {{
                summary.profile.gameName
                  ? t('market.home.boundName', { name: summary.profile.gameName })
                  : t('market.home.unboundName', {
                      realm: realm === 'cn' ? t('market.realmCn') : t('market.realmGlobal'),
                    })
              }}
            </p>
          </div>
          <UButton size="sm" variant="outline" color="neutral" @click="goMyMarket">
            {{ t('market.home.goMyMarket') }}
          </UButton>
        </div>
      </template>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-xl border border-default px-3 py-2.5">
          <p class="text-xs text-muted">{{ t('market.stats.credit') }}</p>
          <p class="mt-1 text-lg font-semibold text-highlighted">{{ summary.stats.credit }}</p>
        </div>
        <div class="rounded-xl border border-default px-3 py-2.5">
          <p class="text-xs text-muted">{{ t('market.stats.activeOrders') }}</p>
          <p class="mt-1 text-lg font-semibold text-highlighted">
            {{ summary.stats.activeOrders }} / {{ summary.limits.maxActiveOrders }}
          </p>
        </div>
        <div class="rounded-xl border border-default px-3 py-2.5">
          <p class="text-xs text-muted">{{ t('market.stats.completedOrders') }}</p>
          <p class="mt-1 text-lg font-semibold text-highlighted">{{ summary.stats.completedOrders }}</p>
        </div>
        <div class="rounded-xl border border-default px-3 py-2.5">
          <p class="text-xs text-muted">{{ t('market.stats.boughtVolume') }}</p>
          <p class="mt-1 text-lg font-semibold text-highlighted">{{ summary.stats.boughtVolume }}</p>
        </div>
      </div>
    </UCard>
  </div>
</template>
