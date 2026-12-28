<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchFissures, type FissureEra } from '@/api/fissures'
import { fetchRelics, fetchRelicDetail } from '@/api/relics'
import {
  countFissuresByEra,
  fissureUrgency,
  groupFissuresByKind,
  selectActiveFissures,
} from '@/lib/fissures'
import { formatChance, formatChanceList } from '@/lib/relics'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import RelicEraIcon from '@/components/RelicEraIcon.vue'

type LiveTab = 'fissures' | 'relics'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()

const tab = computed<LiveTab>(() => (route.query.tab === 'relics' ? 'relics' : 'fissures'))
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const units = computed(() => ({
  d: t('common.days'),
  h: t('common.hours'),
  m: t('common.minutes'),
  s: t('common.seconds'),
}))
const now = ref(Date.now())
let timer: number | undefined
onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

function setTab(next: LiveTab) {
  void router.replace({
    path: '/fissures-relics',
    query: { ...route.query, tab: next },
  })
}

function eraLabel(era: string | null): string {
  if (!era) return '—'
  const keys = ['lith', 'meso', 'neo', 'axi', 'requiem', 'omnia', 'vanguard'] as const
  return (keys as readonly string[]).includes(era) ? t(`live.${era}`) : era
}

function countdown(iso: string | null | undefined, serverNow: number): string {
  const remaining = remainingMs(iso, serverNow)
  if (remaining === null) return '—'
  if (remaining <= 0) return t('common.ended')
  return formatDuration(remaining, units.value)
}

// ---------- Fissures ----------
const fissureQuery = useQuery({
  queryKey: computed(() => ['fissures', preferences.realm, lang.value]),
  queryFn: () => fetchFissures(lang.value),
  refetchInterval: 30_000,
})
const fissureOffset = ref(0)
watch(
  () => fissureQuery.data.value?.meta.serverTime,
  (value) => {
    if (value) fissureOffset.value = computeClockOffset(value, Date.now())
  },
)
const fissureNow = computed(() => now.value + fissureOffset.value)
const eraFilter = ref<FissureEra | 'all'>('all')
const activeFissures = computed(() => {
  const data = fissureQuery.data.value
  return data ? selectActiveFissures(data.fissures, fissureNow.value, eraFilter.value) : []
})
const eraCounts = computed(() => countFissuresByEra(activeFissures.value))
const eraFilters = computed<Array<{ value: FissureEra | 'all'; label: string; count: number }>>(
  () => [
    { value: 'all', label: t('live.eraAll'), count: eraCounts.value.all },
    ...(['lith', 'meso', 'neo', 'axi', 'requiem', 'omnia'] as FissureEra[]).map((era) => ({
      value: era,
      label: eraLabel(era),
      count: eraCounts.value[era],
    })),
  ],
)
const fissureGroups = computed(() =>
  groupFissuresByKind(activeFissures.value).filter((group) => group.items.length > 0),
)

function urgencyClass(expiry: string): string {
  const urgency = fissureUrgency(remainingMs(expiry, fissureNow.value))
  if (urgency === 'critical') return 'text-rose-400'
  if (urgency === 'soon') return 'text-amber-400'
  return 'text-default'
}

// ---------- Relics ----------
const relicSearch = ref(typeof route.query.q === 'string' ? route.query.q : '')
const appliedRelicSearch = ref(relicSearch.value)
const relicEra = ref<'all' | 'lith' | 'meso' | 'neo' | 'axi' | 'requiem' | 'vanguard'>('all')
const relicVaulted = ref<'all' | 'unvaulted' | 'vaulted'>('all')
const relicLimit = ref(80)
const selectedRelicId = ref<string | null>(
  typeof route.query.relic === 'string' ? route.query.relic : null,
)
let relicSearchTimer: number | undefined
watch(relicSearch, (value) => {
  if (relicSearchTimer !== undefined) window.clearTimeout(relicSearchTimer)
  relicSearchTimer = window.setTimeout(() => {
    appliedRelicSearch.value = value.trim()
    relicLimit.value = 80
  }, 300)
})
watch([relicEra, relicVaulted], () => {
  relicLimit.value = 80
})
watch(
  () => route.query.tab,
  (value) => {
    if (value === 'relics' || value === 'fissures') {
      if (relicSearch.value !== (typeof route.query.q === 'string' ? route.query.q : '')) {
        relicSearch.value = typeof route.query.q === 'string' ? route.query.q : ''
      }
    }
  },
)

const relicQuery = useQuery({
  queryKey: computed(() => [
    'relics',
    preferences.realm,
    lang.value,
    appliedRelicSearch.value,
    relicEra.value,
    relicVaulted.value,
  ]),
  queryFn: () =>
    fetchRelics(lang.value, {
      q: appliedRelicSearch.value || undefined,
      era: relicEra.value === 'all' ? undefined : relicEra.value,
      vaulted: relicVaulted.value,
    }),
  enabled: computed(() => tab.value === 'relics'),
})
const relics = computed(() => relicQuery.data.value?.items ?? [])
const visibleRelics = computed(() => relics.value.slice(0, relicLimit.value))

const selectedRelicQuery = useQuery({
  queryKey: computed(() => ['relic-detail', preferences.realm, lang.value, selectedRelicId.value]),
  queryFn: () => fetchRelicDetail(lang.value, selectedRelicId.value!),
  enabled: computed(() => Boolean(selectedRelicId.value)),
})
const relicDetail = computed(() => selectedRelicQuery.data.value?.relic ?? null)

function selectRelic(id: string | null) {
  selectedRelicId.value = id
  void router.replace({
    path: '/fissures-relics',
    query: { ...route.query, tab: 'relics', ...(id ? { relic: id } : {}) },
  })
}

const relicEraFilters = [
  { value: 'all', label: 'live.vaultedAll' },
  { value: 'lith', label: 'live.lith' },
  { value: 'meso', label: 'live.meso' },
  { value: 'neo', label: 'live.neo' },
  { value: 'axi', label: 'live.axi' },
  { value: 'requiem', label: 'live.requiem' },
  { value: 'vanguard', label: 'live.vanguard' },
] as const

function refreshCurrent() {
  if (tab.value === 'fissures') void fissureQuery.refetch()
  else void relicQuery.refetch()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('nav.fissuresRelics')" :subtitle="t('live.fissuresRelicsSubtitle')">
      <UButton
        icon="i-tabler-refresh"
        size="xs"
        color="neutral"
        variant="subtle"
        :loading="fissureQuery.isFetching.value || relicQuery.isFetching.value"
        @click="refreshCurrent">
        {{ t('common.refresh') }}
      </UButton>
    </PageHeader>

    <div class="mb-3 flex shrink-0 items-center gap-2 border-b border-default pb-2">
      <button
        v-for="item in [
          { key: 'fissures', label: 'live.tabFissures', icon: 'i-tabler-flame' },
          { key: 'relics', label: 'live.tabRelics', icon: 'i-tabler-box' },
        ]"
        :key="item.key"
        type="button"
        class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors"
        :class="
          tab === item.key
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        @click="setTab(item.key as LiveTab)">
        <UIcon :name="item.icon" class="size-4" />
        {{ t(item.label) }}
      </button>
      <span class="ml-auto text-[11px] text-muted">{{ t('live.autoRefresh') }}</span>
    </div>

    <!-- Fissures -->
    <div v-if="tab === 'fissures'" class="flex min-h-0 flex-1 flex-col gap-3">
      <LoadingBlock v-if="fissureQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="fissureQuery.isError.value"
        :message="(fissureQuery.error.value as Error)?.message"
        @retry="fissureQuery.refetch()" />
      <template v-else-if="fissureQuery.data.value">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="era in eraFilters"
            :key="era.value"
            type="button"
            class="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors"
            :class="
              eraFilter === era.value
                ? 'border-primary/40 bg-primary/12 text-primary'
                : 'border-default bg-elevated/40 text-muted hover:text-default'
            "
            @click="eraFilter = era.value">
            <RelicEraIcon v-if="era.value !== 'all'" :era="era.value" class="size-4" />
            {{ era.label }}
            <span class="rounded-full bg-default/70 px-1.5 text-[10px] tabular-nums">
              {{ era.count }}
            </span>
          </button>
        </div>
        <EmptyState
          v-if="fissureGroups.length === 0"
          icon="i-tabler-flame"
          :title="t('live.noFissures')" />
        <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <div class="grid grid-cols-2 gap-4">
            <div v-for="group in fissureGroups" :key="group.kind" class="flex flex-col gap-2">
              <div
                class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                <UIcon
                  :name="
                    group.kind === 'steelPath'
                      ? 'i-tabler-steering-wheel'
                      : group.kind === 'voidStorm'
                        ? 'i-tabler-bolt'
                        : 'i-tabler-flame'
                  "
                  class="size-4" />
                <span>
                  {{
                    t(
                      `live.${group.kind === 'steelPath' ? 'steelPathKind' : group.kind === 'voidStorm' ? 'voidStorm' : 'normal'}`,
                    )
                  }}
                </span>
                <span class="rounded-full bg-elevated px-1.5 text-[10px]">
                  {{ group.items.length }}
                </span>
              </div>
              <div
                v-for="fissure in group.items"
                :key="fissure.id"
                class="flex items-center gap-3 rounded-lg border border-default bg-elevated/35 px-3 py-2.5">
                <div
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-default/60">
                  <RelicEraIcon :era="fissure.era" class="size-7" />
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="truncate text-sm font-medium text-default">
                      {{ fissure.node }}
                    </span>
                    <UBadge size="sm" color="neutral" variant="subtle">
                      {{ fissure.missionType }}
                    </UBadge>
                  </div>
                  <div class="mt-0.5 text-[11px] text-muted">
                    {{ fissure.tier }} · {{ fissure.faction }}
                  </div>
                </div>
                <div class="shrink-0 text-right">
                  <div
                    class="font-mono text-xs font-semibold"
                    :class="urgencyClass(fissure.expiry)">
                    {{ countdown(fissure.expiry, fissureNow) }}
                  </div>
                  <div
                    v-if="
                      fissureUrgency(remainingMs(fissure.expiry, fissureNow)) === 'soon' ||
                      fissureUrgency(remainingMs(fissure.expiry, fissureNow)) === 'critical'
                    "
                    class="text-[10px] text-amber-400">
                    {{ t('live.endingSoon') }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- Relics -->
    <div v-else class="flex min-h-0 flex-1 gap-4">
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
          <UInput
            v-model="relicSearch"
            icon="i-tabler-search"
            size="sm"
            :placeholder="t('live.relicSearch')"
            class="w-64" />
          <USelect
            v-model="relicEra"
            :items="relicEraFilters.map((item) => ({ value: item.value, label: t(item.label) }))"
            size="sm"
            class="w-28" />
          <div class="flex items-center gap-1">
            <button
              v-for="option in [
                { value: 'all', label: 'live.vaultedAll' },
                { value: 'unvaulted', label: 'live.unvaulted' },
                { value: 'vaulted', label: 'live.vaulted' },
              ]"
              :key="option.value"
              type="button"
              class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
              :class="
                relicVaulted === option.value
                  ? 'bg-primary/15 text-primary'
                  : 'bg-elevated/50 text-muted hover:text-default'
              "
              @click="relicVaulted = option.value as 'all' | 'unvaulted' | 'vaulted'">
              {{ t(option.label) }}
            </button>
          </div>
          <span class="ml-auto text-[11px] text-muted">
            {{ t('common.total', { total: relicQuery.data.value?.total ?? 0 }) }}
          </span>
        </div>
        <LoadingBlock v-if="relicQuery.isPending.value" :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="relicQuery.isError.value"
          :message="(relicQuery.error.value as Error)?.message"
          @retry="relicQuery.refetch()" />
        <EmptyState
          v-else-if="relics.length === 0"
          icon="i-tabler-box"
          :title="t('common.empty')" />
        <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="relic in visibleRelics"
              :key="relic.id"
              type="button"
              class="flex flex-col gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors"
              :class="
                selectedRelicId === relic.id
                  ? 'border-primary/50 bg-primary/10'
                  : 'border-default bg-elevated/35 hover:bg-elevated/70'
              "
              @click="selectRelic(relic.id)">
              <div class="flex items-center gap-2">
                <RelicEraIcon :era="relic.era" class="size-5" />
                <span class="min-w-0 flex-1 truncate text-sm font-medium text-default">
                  {{ relic.name }}
                </span>
                <UBadge v-if="relic.vaulted" size="sm" color="warning" variant="subtle">
                  {{ t('live.vaultedBadge') }}
                </UBadge>
              </div>
              <div class="flex items-center gap-1.5 text-[11px] text-muted">
                <img
                  v-for="reward in relic.rewards.slice(0, 4)"
                  :key="reward.itemId"
                  :src="reward.iconUrl"
                  alt=""
                  class="size-6 rounded bg-default/60 object-contain"
                  loading="lazy" />
                <span class="ml-1 truncate">
                  {{ relic.rewards.map((reward) => reward.name).join(' · ') }}
                </span>
              </div>
            </button>
          </div>
          <div v-if="relics.length > relicLimit" class="mt-3 flex justify-center">
            <UButton size="xs" color="neutral" variant="subtle" @click="relicLimit += 80">
              {{ t('common.viewAll') }} ({{ relics.length - relicLimit }})
            </UButton>
          </div>
        </div>
      </div>

      <div
        class="flex w-[370px] shrink-0 flex-col rounded-xl border border-default bg-elevated/30 p-3">
        <template v-if="selectedRelicId">
          <LoadingBlock
            v-if="selectedRelicQuery.isPending.value"
            :label="t('common.loading')"
            compact />
          <ErrorBlock
            v-else-if="selectedRelicQuery.isError.value"
            :message="(selectedRelicQuery.error.value as Error)?.message"
            compact
            @retry="selectedRelicQuery.refetch()" />
          <template v-else-if="relicDetail">
            <div class="flex items-start gap-2">
              <RelicEraIcon :era="relicDetail.era" class="mt-0.5 size-7" />
              <div class="min-w-0 flex-1">
                <div class="text-sm font-semibold text-default">{{ relicDetail.name }}</div>
                <div class="mt-0.5 text-[11px] text-muted">
                  {{ relicDetail.eraName }} ·
                  {{ relicDetail.vaulted ? t('live.vaultedBadge') : t('live.unvaulted') }}
                </div>
              </div>
              <UButton
                icon="i-tabler-x"
                size="xs"
                color="neutral"
                variant="ghost"
                :aria-label="t('common.close')"
                @click="selectRelic(null)" />
            </div>
            <div class="wf-scroll mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              <div class="rounded-lg border border-default bg-default/40 p-2">
                <div class="mb-1.5 flex items-center gap-1 text-[10px] text-muted">
                  <span class="flex-1">{{ t('live.rewardsLabel') }}</span>
                  <span
                    v-for="refinement in relicDetail.refinements"
                    :key="refinement.key"
                    class="w-9 text-right">
                    {{ refinement.name }}
                  </span>
                </div>
                <div
                  v-for="reward in relicDetail.rewards"
                  :key="reward.itemId"
                  class="flex items-center gap-1.5 border-t border-default/60 py-1.5 text-[11px] first:border-t-0">
                  <img
                    :src="reward.iconUrl"
                    alt=""
                    class="size-6 shrink-0 rounded object-contain"
                    loading="lazy" />
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-default">{{ reward.name }}</div>
                    <div class="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                      <img
                        v-if="
                          reward.rarityKey === 'Common' ||
                          reward.rarityKey === 'Uncommon' ||
                          reward.rarityKey === 'Rare' ||
                          reward.rarityKey === 'Legendary'
                        "
                        :src="`/worldstate/relics/rarity-${reward.rarityKey.toLowerCase()}.webp`"
                        alt=""
                        class="size-3.5 shrink-0 object-contain" />
                      {{ reward.rarity }}
                      <template v-if="reward.ducats">
                        · {{ reward.ducats }} {{ t('live.ducats') }}
                      </template>
                    </div>
                  </div>
                  <span
                    v-for="refinement in relicDetail.refinements"
                    :key="refinement.key"
                    class="w-9 shrink-0 text-right tabular-nums text-muted">
                    {{ formatChance(reward.chances[refinement.key]) }}
                  </span>
                </div>
              </div>
              <div v-if="relicDetail.locations.length">
                <div class="mb-1 text-[11px] font-medium text-muted">
                  {{ t('live.dropLocations') }} ({{ relicDetail.locationCount }})
                </div>
                <div
                  v-for="location in relicDetail.locations"
                  :key="location.location"
                  class="flex items-start justify-between gap-2 border-b border-default/50 py-1.5 text-[11px] last:border-b-0">
                  <span class="min-w-0 break-words text-default">{{ location.location }}</span>
                  <span class="shrink-0 text-right text-muted">
                    {{ formatChanceList(location.chances) }}
                  </span>
                </div>
              </div>
              <div v-else class="rounded-md bg-default/50 px-2.5 py-2 text-[11px] text-muted">
                {{ t('live.noLocations') }}
              </div>
            </div>
          </template>
        </template>
        <EmptyState v-else compact icon="i-tabler-box" :title="t('live.selectRelic')" />
      </div>
    </div>
  </div>
</template>
