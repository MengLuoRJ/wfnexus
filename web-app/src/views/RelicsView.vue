<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchRelicDetail,
  fetchRelics,
  type RelicEra,
  type RelicSummary,
  type RelicVaultedFilter,
} from '@/api/relics'
import { toWorldStateLang } from '@/api/worldstate'
import FissureRelicTabs from '@/components/FissureRelicTabs.vue'
import RelicEraIcon from '@/components/RelicEraIcon.vue'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import {
  RELIC_ERAS,
  RELIC_LOCATION_PREVIEW_LIMIT,
  RELIC_VAULTED_FILTERS,
  cardRewards,
  formatChance,
  formatChanceList,
  hiddenRewardCount,
  isMatchedReward,
  isRelicEra,
  rarityClassName,
  rarityIconUrl,
  relicEraClassName,
} from '@/lib/relics'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({ title: computed(() => t('meta.relicsTitle')) })

const selectedEra = computed<RelicEra | 'all'>(() => {
  const value = route.query.era
  return isRelicEra(value) ? value : 'all'
})

const selectedVaulted = computed<RelicVaultedFilter>(() => {
  const value = route.query.vaulted
  return value === 'vaulted' || value === 'unvaulted' ? value : 'all'
})

const queryText = computed(() => {
  const value = route.query.q
  return typeof value === 'string' ? value.trim() : ''
})

const selectedId = computed(() => {
  const value = route.query.relic
  return typeof value === 'string' && value ? value : null
})

function updateQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) {
      next[key] = value
    } else {
      delete next[key]
    }
  }
  void router.replace({ query: next })
}

function setEra(era: RelicEra | 'all') {
  updateQuery({ era: era === 'all' ? undefined : era })
}

function setVaulted(filter: RelicVaultedFilter) {
  updateQuery({ vaulted: filter === 'all' ? undefined : filter })
}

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

const { data, isPending, isError, isFetching, refetch } = useQuery({
  queryKey: computed(() => [
    'relics',
    preferences.realm,
    apiLang.value,
    queryText.value,
    selectedEra.value,
    selectedVaulted.value,
  ]),
  queryFn: () =>
    fetchRelics(apiLang.value, {
      q: queryText.value || undefined,
      era: selectedEra.value,
      vaulted: selectedVaulted.value,
    }),
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

const {
  data: detailData,
  isPending: detailPending,
  isError: detailIsError,
  error: detailError,
  refetch: refetchDetail,
} = useQuery({
  queryKey: computed(() => ['relic-detail', preferences.realm, apiLang.value, selectedId.value]),
  queryFn: () => fetchRelicDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailData.value?.relic ?? null)

function errorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('response' in error)) return null
  const response = (error as { response?: { status?: unknown } }).response
  return typeof response?.status === 'number' ? response.status : null
}

const detailNotFound = computed(() => errorStatus(detailError.value) === 404)

const detailPanel = ref<HTMLElement | null>(null)

function openRelic(id: string) {
  updateQuery({ relic: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeRelic() {
  updateQuery({ relic: undefined })
}

const locationsExpanded = ref(false)

watch(selectedId, () => {
  locationsExpanded.value = false
})

const displayedLocations = computed(() => {
  const current = detail.value
  if (!current) return []
  return locationsExpanded.value
    ? current.locations
    : current.locations.slice(0, RELIC_LOCATION_PREVIEW_LIMIT)
})

const eraOptions = computed<{ key: RelicEra | 'all'; label: string }[]>(() => [
  { key: 'all', label: t('relics.allEras') },
  ...RELIC_ERAS.map((era) => ({ key: era, label: t(`relics.eras.${era}`) })),
])

const vaultedOptions = computed<{ key: RelicVaultedFilter; label: string }[]>(() =>
  RELIC_VAULTED_FILTERS.map((key) => ({ key, label: t(`relics.vaultedFilters.${key}`) })),
)

function visibleRewards(relic: RelicSummary) {
  return cardRewards(relic, queryText.value, 3)
}

function moreRewardCount(relic: RelicSummary) {
  return hiddenRewardCount(relic, queryText.value, 3)
}

</script>

<template>
  <div class="space-y-6" data-testid="relics-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('relics.title') }}
          </h1>
          <UBadge color="primary" variant="soft" size="sm">
            {{ realmLabel + ' · PC' }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">
          {{ t('relics.subtitle') }}
        </p>
      </div>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        :loading="isFetching"
        data-testid="relics-refresh"
        @click="refetch()"
      >
        {{ isFetching ? t('relics.refreshing') : t('relics.refresh') }}
      </UButton>
    </div>

    <FissureRelicTabs />

    <UCard>
      <div class="space-y-4">
        <div class="w-full sm:max-w-md">
          <label for="relic-search" class="mb-1 block text-xs font-medium text-muted">
            {{ t('relics.searchLabel') }}
          </label>
          <UInput
            id="relic-search"
            v-model="searchInput"
            type="search"
            size="md"
            class="w-full"
            :placeholder="t('relics.searchPlaceholder')"
            :aria-label="t('relics.searchLabel')"
            data-testid="relics-search"
          />
          <p class="mt-1 text-xs text-muted">{{ t('relics.searchHint') }}</p>
        </div>

        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          :aria-label="t('relics.filterEra')"
        >
          <span class="me-1 text-xs font-medium text-muted">{{ t('relics.filterEra') }}</span>
          <UButton
            v-for="option in eraOptions"
            :key="option.key"
            size="sm"
            :variant="selectedEra === option.key ? 'solid' : 'outline'"
            :color="selectedEra === option.key ? 'primary' : 'neutral'"
            :aria-pressed="selectedEra === option.key"
            :data-testid="`relic-era-${option.key}`"
            @click="setEra(option.key)"
          >
            {{ option.label }}
          </UButton>
        </div>

        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          :aria-label="t('relics.filterVaulted')"
        >
          <span class="me-1 text-xs font-medium text-muted">{{ t('relics.filterVaulted') }}</span>
          <UButton
            v-for="option in vaultedOptions"
            :key="option.key"
            size="sm"
            :variant="selectedVaulted === option.key ? 'solid' : 'outline'"
            :color="selectedVaulted === option.key ? 'primary' : 'neutral'"
            :aria-pressed="selectedVaulted === option.key"
            :data-testid="`relic-vaulted-${option.key}`"
            @click="setVaulted(option.key)"
          >
            {{ option.label }}
          </UButton>
        </div>
      </div>
    </UCard>

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="relic-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div v-if="detail" class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="flex items-center gap-2 text-xl font-semibold text-highlighted">
                  <RelicEraIcon
                    :era="detail.era"
                    class="size-7"
                    data-testid="relic-detail-era-icon"
                  />
                  {{ detail.name }}
                </h2>
                <span class="era-tag" :class="relicEraClassName(detail.era)">{{ detail.eraName }}</span>
                <UBadge
                  :color="detail.vaulted ? 'neutral' : 'success'"
                  variant="soft"
                  size="sm"
                >
                  {{ detail.vaulted ? t('relics.vaultedBadge') : t('relics.unvaultedBadge') }}
                </UBadge>
              </div>
            </div>
            <div v-else class="text-sm font-medium text-muted">
              {{ t('relics.detail.title') }}
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <UButton
                v-if="detail && detail.era !== 'vanguard'"
                :to="{ name: 'fissures', query: { era: detail.era } }"
                variant="soft"
                color="primary"
                size="sm"
                data-testid="relic-open-fissures"
              >
                {{ t('relics.detail.openInFissures') }}
              </UButton>
              <UButton
                variant="ghost"
                color="neutral"
                size="sm"
                icon="i-tabler-x"
                :aria-label="t('relics.detail.close')"
                data-testid="relic-detail-close"
                @click="closeRelic()"
              >
                {{ t('relics.detail.close') }}
              </UButton>
            </div>
          </div>
        </template>

        <div v-if="detailPending" class="space-y-3" data-testid="relic-detail-loading">
          <p class="text-sm text-muted">{{ t('relics.detail.loading') }}</p>
          <div class="h-28 animate-pulse rounded-xl bg-elevated" />
          <div class="h-40 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="detailIsError && !detail" class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="detailNotFound ? t('relics.detail.notFound') : t('relics.detail.loadFailed')"
            :description="detailNotFound ? '' : t('relics.detail.loadFailedDescription')"
            data-testid="relic-detail-error"
          />
          <UButton
            v-if="!detailNotFound"
            variant="outline"
            color="neutral"
            size="sm"
            @click="refetchDetail()"
          >
            {{ t('common.retry') }}
          </UButton>
        </div>

        <div v-else-if="detail" class="space-y-6">
          <section>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('relics.detail.refinements') }}
            </h3>
            <div class="mt-2 overflow-x-auto rounded-xl border border-default">
              <table class="min-w-[680px] text-sm" data-testid="relic-reward-table">
                <thead>
                  <tr class="border-b border-default text-left text-xs uppercase tracking-wide text-muted">
                    <th class="px-3 py-2 font-medium">{{ t('relics.detail.item') }}</th>
                    <th class="whitespace-nowrap px-3 py-2 font-medium">
                      {{ t('relics.detail.rarity') }}
                    </th>
                    <th class="whitespace-nowrap px-3 py-2 text-right font-medium">
                      {{ t('relics.detail.ducats') }}
                    </th>
                    <th
                      v-for="refinement in detail.refinements"
                      :key="refinement.key"
                      class="whitespace-nowrap px-3 py-2 text-right font-medium"
                    >
                      {{ refinement.name }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(reward, rewardIndex) in detail.rewards"
                    :key="`${reward.itemId}-${rewardIndex}`"
                    class="border-b border-default/60 last:border-0"
                    data-testid="relic-reward-row"
                  >
                    <td class="px-3 py-2 font-medium text-highlighted">
                      <span class="flex items-center gap-2.5">
                        <WorldStateItemIcon
                          :src="reward.iconUrl"
                          :alt="reward.name"
                          data-testid="relic-reward-icon"
                        />
                        <span>{{ reward.name }}</span>
                      </span>
                    </td>
                    <td class="whitespace-nowrap px-3 py-2">
                      <span class="rarity-tag" :class="rarityClassName(reward.rarityKey)">
                        <img
                          v-if="rarityIconUrl(reward.rarityKey)"
                          :src="rarityIconUrl(reward.rarityKey) ?? undefined"
                          alt=""
                          class="size-4 shrink-0"
                          data-testid="relic-rarity-icon"
                        />
                        {{ reward.rarity }}
                      </span>
                    </td>
                    <td class="whitespace-nowrap px-3 py-2 text-right tabular-nums text-toned">
                      <span class="inline-flex items-center justify-end gap-1.5" data-testid="relic-ducats">
                        <img
                          v-if="reward.ducats !== null"
                          src="/worldstate/rewards/ducat.webp"
                          alt=""
                          class="size-4 shrink-0"
                        />
                        <span :class="reward.ducats === null ? 'text-muted' : 'font-medium'">
                          {{ reward.ducats ?? '—' }}
                        </span>
                      </span>
                    </td>
                    <td
                      v-for="refinement in detail.refinements"
                      :key="refinement.key"
                      class="whitespace-nowrap px-3 py-2 text-right tabular-nums text-toned"
                    >
                      {{ formatChance(reward.chances[refinement.key] ?? 0) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <EntityWikiCard entity-kind="relic" :entity-id="detail.id" />

          <section>
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ t('relics.detail.locations') }}
              </h3>
              <span v-if="!detail.vaulted" class="text-xs text-muted">
                {{ t('relics.detail.locationsHint') }}
              </span>
            </div>

            <div v-if="detail.vaulted" class="mt-2">
              <UAlert
                color="info"
                variant="subtle"
                icon="i-tabler-info-circle"
                :title="t('relics.detail.vaultedNoLocationsTitle')"
                :description="t('relics.detail.vaultedNoLocationsDescription')"
                data-testid="relic-no-locations"
              />
            </div>

            <template v-else>
              <ul v-if="detail.locations.length" class="mt-2 space-y-2" data-testid="relic-locations">
                <li
                  v-for="entry in displayedLocations"
                  :key="entry.location"
                  class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <span class="min-w-0 flex-1 break-words text-toned">{{ entry.location }}</span>
                  <span class="shrink-0 font-mono text-xs text-highlighted">
                    {{ formatChanceList(entry.chances) }}
                  </span>
                </li>
              </ul>
              <p v-else class="mt-2 text-sm text-muted">{{ t('relics.noLocations') }}</p>
              <UButton
                v-if="detail.locations.length > RELIC_LOCATION_PREVIEW_LIMIT"
                variant="ghost"
                color="neutral"
                size="sm"
                class="mt-2"
                data-testid="relic-locations-toggle"
                @click="locationsExpanded = !locationsExpanded"
              >
                {{
                  locationsExpanded
                    ? t('relics.detail.locationsShowLess')
                    : t('relics.detail.locationsShowAll', { count: detail.locations.length })
                }}
              </UButton>
            </template>
          </section>
        </div>
      </UCard>
    </div>

    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="relics-loading">
        <p class="text-sm text-muted">{{ t('relics.loading') }}</p>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="index in 6" :key="index" class="h-28 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="t('relics.loadFailedTitle')"
          :description="t('relics.loadFailedDescription')"
          data-testid="relics-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UCard>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="font-medium text-highlighted" data-testid="relics-total">
            {{ t('relics.total', { total: data.total }) }}
          </span>
          <UBadge color="success" variant="soft" size="sm" data-testid="relics-unvaulted-count">
            {{ t('relics.unvaultedCount', { count: data.unvaultedCount }) }}
          </UBadge>
        </div>

        <div
          v-if="data.items.length === 0"
          class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
          data-testid="relics-empty"
        >
          <p class="font-medium text-highlighted">{{ t('relics.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('relics.emptyDescription') }}</p>
        </div>

        <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <button
            v-for="relic in data.items"
            :key="relic.id"
            type="button"
            class="relic-card flex flex-col rounded-xl p-4 text-left transition-colors"
            :class="[
              relicEraClassName(relic.era),
              selectedId === relic.id ? 'relic-card--selected' : '',
            ]"
            :aria-pressed="selectedId === relic.id"
            :data-testid="`relic-card-${relic.id}`"
            @click="openRelic(relic.id)"
          >
            <span class="flex items-start justify-between gap-2">
              <span class="flex min-w-0 items-center gap-2">
                <RelicEraIcon :era="relic.era" class="size-5" data-testid="relic-era-icon" />
                <span class="font-semibold text-highlighted">{{ relic.name }}</span>
              </span>
              <UBadge
                :color="relic.vaulted ? 'neutral' : 'success'"
                variant="soft"
                size="sm"
              >
                {{ relic.vaulted ? t('relics.vaultedBadge') : t('relics.unvaultedBadge') }}
              </UBadge>
            </span>
            <span class="mt-1 block text-xs text-muted">
              <span class="era-color" :class="relicEraClassName(relic.era)">{{ relic.eraName }}</span> ·
              {{
                relic.vaulted
                  ? t('relics.noLocations')
                  : t('relics.locationCount', { count: relic.locationCount })
              }}
            </span>
            <span class="mt-3 flex flex-wrap items-center gap-1.5">
              <span
                v-for="(reward, rewardIndex) in visibleRewards(relic)"
                :key="`${reward.itemId}-${rewardIndex}`"
                class="rarity-tag"
                :class="[
                  rarityClassName(reward.rarityKey),
                  isMatchedReward(reward, queryText) ? 'rarity-tag--solid' : '',
                ]"
              >
                {{ reward.name }}
              </span>
              <span v-if="moreRewardCount(relic) > 0" class="text-xs text-muted">
                {{ t('relics.moreRewards', { count: moreRewardCount(relic) }) }}
              </span>
            </span>
          </button>
        </div>
      </UCard>
    </template>
  </div>
</template>

<style scoped>
.relic-card {
  border: 1px solid color-mix(in srgb, var(--era-color) 32%, transparent);
}

.relic-card:hover {
  border-color: color-mix(in srgb, var(--era-color) 62%, transparent);
}

.relic-card--selected {
  border-color: var(--era-color);
  background-color: color-mix(in srgb, var(--era-color) 7%, transparent);
}
</style>
