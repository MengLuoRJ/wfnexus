<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchFissures, type Fissure, type FissureEra, type FissureKind } from '@/api/fissures'
import { toWorldStateLang } from '@/api/worldstate'
import FissureRelicTabs from '@/components/FissureRelicTabs.vue'
import {
  FISSURE_ERAS,
  countFissuresByEra,
  fissureUrgency,
  groupFissuresByKind,
  isFissureEra,
  predictionIsActive,
  selectActiveFissures,
  selectActivePredictions,
  type FissureUrgency,
} from '@/lib/fissures'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.fissuresTitle')) })

const selectedEra = computed<FissureEra | 'all'>(() => {
  const value = route.query.era
  return isFissureEra(value) ? value : 'all'
})

function setEra(era: FissureEra | 'all') {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string') next[key] = value
  }
  if (era === 'all') {
    delete next.era
  } else {
    next.era = era
  }
  void router.replace({ query: next })
}

const { data, isPending, isError, isFetching, refetch, dataUpdatedAt } = useQuery({
  queryKey: computed(() => ['fissures', 'global', 'pc', apiLang.value]),
  queryFn: () => fetchFissures(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const tick = ref(Date.now())
let timer: number | undefined

onMounted(() => {
  timer = window.setInterval(() => {
    tick.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

const clockOffset = computed(() => {
  const current = data.value
  if (!current) return 0
  void dataUpdatedAt.value
  return computeClockOffset(current.meta.serverTime, Date.now())
})

const serverNow = computed(() => tick.value + clockOffset.value)

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

function formatDurationMs(ms: number): string {
  return formatDuration(ms, durationUnits.value)
}

function remainingLabel(expiry: string | null | undefined): string {
  const remaining = remainingMs(expiry, serverNow.value)
  if (remaining === null) return t('fissures.notAvailable')
  if (remaining <= 0) return t('fissures.ended')
  return t('fissures.remaining', { time: formatDurationMs(remaining) })
}

function startsInLabel(activation: string | null | undefined): string {
  const remaining = remainingMs(activation, serverNow.value)
  if (remaining === null || remaining <= 0) return ''
  return t('fissures.predictionStartsIn', { time: formatDurationMs(remaining) })
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return t('fissures.notAvailable')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('fissures.notAvailable')
  return new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatFullDateTime(iso: string | null | undefined): string {
  if (!iso) return t('fissures.notAvailable')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('fissures.notAvailable')
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

type BadgeColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'

function eraColor(era: FissureEra | null): BadgeColor {
  switch (era) {
    case 'lith':
      return 'info'
    case 'meso':
      return 'primary'
    case 'neo':
      return 'success'
    case 'axi':
      return 'warning'
    case 'requiem':
      return 'error'
    case 'omnia':
      return 'secondary'
    default:
      return 'neutral'
  }
}

function kindColor(kind: FissureKind): BadgeColor {
  switch (kind) {
    case 'steelPath':
      return 'warning'
    case 'voidStorm':
      return 'secondary'
    default:
      return 'primary'
  }
}

function kindLabel(kind: FissureKind): string {
  return t(`fissures.kinds.${kind}`)
}

function urgencyOf(fissure: Fissure): FissureUrgency {
  return fissureUrgency(remainingMs(fissure.expiry, serverNow.value))
}

const allActiveFissures = computed(() =>
  data.value ? selectActiveFissures(data.value.fissures, serverNow.value, 'all') : [],
)

const eraCounts = computed(() => countFissuresByEra(allActiveFissures.value))

const eraOptions = computed<{ key: FissureEra | 'all'; label: string }[]>(() => [
  { key: 'all', label: t('fissures.allEras') },
  ...FISSURE_ERAS.map((era) => ({ key: era, label: t(`fissures.eras.${era}`) })),
])

const visibleFissures = computed(() =>
  data.value ? selectActiveFissures(data.value.fissures, serverNow.value, selectedEra.value) : [],
)

const fissureGroups = computed(() => groupFissuresByKind(visibleFissures.value))

const activePredictions = computed(() =>
  data.value ? selectActivePredictions(data.value.predictions, serverNow.value) : [],
)

const predictionSource = computed(() => data.value?.predictionSource ?? null)

const predictionEmptyKey = computed(() => {
  switch (predictionSource.value?.status) {
    case 'unconfigured':
      return 'Unconfigured'
    case 'unavailable':
      return 'Unavailable'
    case 'invalid':
      return 'Invalid'
    default:
      return 'Empty'
  }
})

const predictionEmptyTitle = computed(() => t(`fissures.prediction${predictionEmptyKey.value}Title`))
const predictionEmptyDescription = computed(() =>
  t(`fissures.prediction${predictionEmptyKey.value}Description`),
)

const predictionMetaLabel = computed(() => {
  const source = predictionSource.value
  if (!source) return ''
  const parts: string[] = []
  if (source.source) parts.push(t('fissures.predictionSource', { source: source.source }))
  if (source.updatedAt) {
    parts.push(t('fissures.predictionUpdatedAt', { time: formatDateTime(source.updatedAt) }))
  }
  return parts.join(' · ')
})

const updatedLabel = computed(() =>
  data.value
    ? t('fissures.updatedAt', { time: formatFullDateTime(data.value.meta.generatedAt) })
    : '',
)
</script>

<template>
  <div class="space-y-6" data-testid="fissures-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('fissures.title') }}
          </h1>
          <UBadge color="primary" variant="soft" size="sm">
            {{ t('fissures.badgeRealm') }}
          </UBadge>
          <UBadge
            v-if="data?.meta.stale"
            color="warning"
            variant="soft"
            size="sm"
            data-testid="fissures-stale-badge"
          >
            {{ t('fissures.staleBadge') }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">
          {{ t('fissures.subtitle') }}
        </p>
        <p v-if="data" class="mt-1 text-xs text-muted" data-testid="fissures-updated-at">
          {{ updatedLabel }}
        </p>
      </div>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        :loading="isFetching"
        data-testid="fissures-refresh"
        @click="refetch()"
      >
        {{ isFetching ? t('fissures.refreshing') : t('fissures.refresh') }}
      </UButton>
    </div>

    <FissureRelicTabs />

    <UCard v-if="isPending">
      <div class="space-y-4" data-testid="fissures-loading">
        <p class="text-sm text-muted">{{ t('fissures.loading') }}</p>
        <div class="flex flex-wrap gap-2">
          <div v-for="index in 7" :key="index" class="h-8 w-16 animate-pulse rounded-md bg-elevated" />
        </div>
        <div class="grid gap-3 md:grid-cols-3">
          <div v-for="index in 6" :key="index" class="h-28 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('fissures.loadFailedTitle')"
          :description="t('fissures.loadFailedDescription')"
          data-testid="fissures-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UAlert
        v-if="data.meta.stale"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="t('fissures.staleTitle')"
        :description="t('fissures.staleDescription')"
        data-testid="fissures-stale-alert"
      />

      <section class="space-y-4" data-testid="fissures-official">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">{{ t('fissures.officialTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('fissures.officialDescription') }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('fissures.filterEra')">
          <UButton
            v-for="option in eraOptions"
            :key="option.key"
            size="sm"
            :variant="selectedEra === option.key ? 'solid' : 'outline'"
            :color="selectedEra === option.key ? 'primary' : 'neutral'"
            :aria-pressed="selectedEra === option.key"
            :data-testid="`fissure-era-${option.key}`"
            @click="setEra(option.key)"
          >
            {{ option.label }}
            <span class="ml-1 text-xs opacity-70">{{ eraCounts[option.key] }}</span>
          </UButton>
        </div>

        <p
          v-if="visibleFissures.length === 0"
          class="rounded-xl border border-default p-4 text-sm text-muted"
          data-testid="fissures-empty"
        >
          {{ t('fissures.empty') }}
        </p>

        <div v-else class="space-y-6">
          <section
            v-for="group in fissureGroups"
            :key="group.kind"
            :data-testid="`fissure-group-${group.kind}`"
          >
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-semibold text-highlighted">{{ kindLabel(group.kind) }}</h3>
              <UBadge :color="kindColor(group.kind)" variant="soft" size="sm">
                {{ group.items.length }}
              </UBadge>
            </div>
            <div
              v-if="group.items.length"
              class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
              <article
                v-for="fissure in group.items"
                :key="fissure.id"
                class="rounded-xl border p-4"
                :class="
                  urgencyOf(fissure) === 'critical'
                    ? 'border-error/60'
                    : urgencyOf(fissure) === 'soon'
                      ? 'border-warning/60'
                      : 'border-default'
                "
                :data-testid="`fissure-card-${fissure.id}`"
                :data-era="fissure.era ?? undefined"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <RouterLink
                      v-if="fissure.era && fissure.era !== 'omnia'"
                      :to="{ name: 'relics', query: { era: fissure.era } }"
                      :title="t('fissures.eraLinkLabel', { era: fissure.tier })"
                      class="transition-opacity hover:opacity-80"
                    >
                      <UBadge :color="eraColor(fissure.era)" variant="soft" size="sm">
                        {{ fissure.tier }}
                      </UBadge>
                    </RouterLink>
                    <UBadge v-else :color="eraColor(fissure.era)" variant="soft" size="sm">
                      {{ fissure.tier }}
                    </UBadge>
                    <span class="font-semibold text-highlighted">{{ fissure.missionType }}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      v-if="urgencyOf(fissure) === 'soon'"
                      color="warning"
                      variant="soft"
                      size="sm"
                      data-testid="fissure-soon"
                    >
                      {{ t('fissures.soonEnding') }}
                    </UBadge>
                    <UBadge
                      v-else-if="urgencyOf(fissure) === 'critical'"
                      color="error"
                      variant="soft"
                      size="sm"
                      data-testid="fissure-critical"
                    >
                      {{ t('fissures.endingSoon') }}
                    </UBadge>
                    <UBadge
                      :color="
                        urgencyOf(fissure) === 'critical'
                          ? 'error'
                          : urgencyOf(fissure) === 'soon'
                            ? 'warning'
                            : 'neutral'
                      "
                      variant="soft"
                      size="sm"
                      :title="formatDateTime(fissure.expiry)"
                      data-testid="fissure-countdown"
                    >
                      {{ remainingLabel(fissure.expiry) }}
                    </UBadge>
                  </div>
                </div>
                <div class="mt-2 text-sm text-toned">{{ fissure.node }}</div>
                <div class="mt-1 text-xs text-muted">{{ fissure.faction }}</div>
              </article>
            </div>
            <p v-else class="mt-2 text-sm text-muted">{{ t('fissures.kindEmpty') }}</p>
          </section>
        </div>
      </section>

      <section class="space-y-4" data-testid="fissures-predictions">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-semibold text-highlighted">{{ t('fissures.predictionTitle') }}</h2>
          <UBadge color="warning" variant="soft" size="sm">
            {{ t('fissures.predictionBadge') }}
          </UBadge>
        </div>

        <UAlert
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('fissures.predictionDisclaimerTitle')"
          :description="t('fissures.predictionDisclaimer')"
          data-testid="prediction-disclaimer"
        />

        <div
          v-if="activePredictions.length === 0"
          class="rounded-xl border border-dashed border-default p-4"
          data-testid="prediction-empty"
        >
          <p class="font-medium text-highlighted">{{ predictionEmptyTitle }}</p>
          <p class="mt-1 text-sm text-muted">{{ predictionEmptyDescription }}</p>
        </div>

        <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <article
            v-for="prediction in activePredictions"
            :key="prediction.id"
            class="rounded-xl border border-dashed border-warning/50 bg-elevated/30 p-4"
            data-testid="prediction-card"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <RouterLink
                  v-if="prediction.era && prediction.era !== 'omnia'"
                  :to="{ name: 'relics', query: { era: prediction.era } }"
                  :title="t('fissures.eraLinkLabel', { era: prediction.tier })"
                  class="transition-opacity hover:opacity-80"
                >
                  <UBadge :color="eraColor(prediction.era)" variant="soft" size="sm">
                    {{ prediction.tier }}
                  </UBadge>
                </RouterLink>
                <UBadge v-else :color="eraColor(prediction.era)" variant="soft" size="sm">
                  {{ prediction.tier }}
                </UBadge>
                <span class="font-semibold text-highlighted">{{ prediction.missionType }}</span>
              </div>
              <UBadge :color="kindColor(prediction.kind)" variant="soft" size="sm">
                {{ kindLabel(prediction.kind) }}
              </UBadge>
            </div>
            <div class="mt-2 text-sm text-toned">{{ prediction.node }}</div>
            <div class="mt-1 text-xs text-muted">{{ prediction.faction }}</div>
            <div class="mt-3 flex flex-wrap items-center gap-1.5">
              <UBadge
                v-if="predictionIsActive(prediction, serverNow)"
                color="info"
                variant="soft"
                size="sm"
              >
                {{ t('fissures.predictionInProgress') }}
              </UBadge>
              <UBadge
                v-if="prediction.confidence !== null"
                color="neutral"
                variant="soft"
                size="sm"
              >
                {{ t('fissures.predictionConfidence', { value: Math.round(prediction.confidence * 100) }) }}
              </UBadge>
              <UBadge color="warning" variant="soft" size="sm">
                {{ remainingLabel(prediction.expiry) }}
              </UBadge>
            </div>
            <dl class="mt-3 space-y-1 text-xs text-muted">
              <div>
                <dt class="inline me-1">{{ t('fissures.predictionActivation') }}:</dt>
                <dd class="inline text-toned">{{ formatDateTime(prediction.activation) }}</dd>
                <span v-if="startsInLabel(prediction.activation)" class="ms-1">
                  ({{ startsInLabel(prediction.activation) }})
                </span>
              </div>
              <div>
                <dt class="inline me-1">{{ t('fissures.predictionExpiry') }}:</dt>
                <dd class="inline text-toned">{{ formatDateTime(prediction.expiry) }}</dd>
              </div>
              <div v-if="prediction.note">
                <dt class="inline me-1">{{ t('fissures.predictionNote') }}:</dt>
                <dd class="inline text-toned">{{ prediction.note }}</dd>
              </div>
            </dl>
          </article>
        </div>

        <p
          v-if="predictionMetaLabel"
          class="text-xs text-muted"
          data-testid="prediction-source"
        >
          {{ predictionMetaLabel }}
        </p>
      </section>
    </template>
  </div>
</template>
