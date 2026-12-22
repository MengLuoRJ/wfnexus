<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import { fetchFissures, type Fissure, type FissureEra, type FissureKind } from '@/api/fissures'
import { fetchWorldState, toWorldStateLang, type Cycle } from '@/api/worldstate'
import { FISSURE_KINDS, selectActiveFissures } from '@/lib/fissures'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

type LiveSlideId = 'fissures' | 'sortie' | 'archon' | 'arbitration' | 'cycles'

interface HomeLiveSlide {
  id: LiveSlideId
  title: string
  subtitle: string
  icon: string
  to: RouteLocationRaw
  updated: string
}

const LIVE_SLIDE_INTERVAL = 7000
const LIVE_SLIDE_ORDER: LiveSlideId[] = ['fissures', 'sortie', 'archon', 'arbitration', 'cycles']

const { t, te, locale } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const {
  data: fissuresData,
  isPending: fissuresPending,
  isError: fissuresError,
} = useQuery({
  queryKey: computed(() => ['fissures', 'global', 'pc', apiLang.value]),
  queryFn: () => fetchFissures(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const {
  data: worldStateData,
  isPending: worldStatePending,
  isError: worldStateError,
} = useQuery({
  queryKey: computed(() => ['worldstate', 'global', 'pc', apiLang.value]),
  queryFn: () => fetchWorldState(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const tick = ref(Date.now())
const slideIndex = ref(0)
let timer: number | undefined
let slideTimer: number | undefined

onMounted(() => {
  timer = window.setInterval(() => {
    tick.value = Date.now()
  }, 1000)
  slideTimer = window.setInterval(() => {
    slideIndex.value = (slideIndex.value + 1) % LIVE_SLIDE_ORDER.length
  }, LIVE_SLIDE_INTERVAL)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
  if (slideTimer !== undefined) window.clearInterval(slideTimer)
})

const clockOffset = computed(() => {
  const current = fissuresData.value ?? worldStateData.value
  if (!current) return 0
  return computeClockOffset(current.meta.serverTime, Date.now())
})

const serverNow = computed(() => tick.value + clockOffset.value)

const activeFissures = computed(() =>
  fissuresData.value ? selectActiveFissures(fissuresData.value.fissures, serverNow.value) : [],
)

const kindCounts = computed<Record<FissureKind, number>>(() => {
  const counts: Record<FissureKind, number> = { normal: 0, steelPath: 0, voidStorm: 0 }
  for (const fissure of activeFissures.value) counts[fissure.kind] += 1
  return counts
})

const urgentFissures = computed<Fissure[]>(() =>
  [...activeFissures.value]
    .sort((a, b) => Date.parse(a.expiry) - Date.parse(b.expiry))
    .slice(0, 3),
)

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

function remainingLabel(expiry: string): string {
  const remaining = remainingMs(expiry, serverNow.value)
  if (remaining === null) return ''
  if (remaining <= 0) return t('worldstate.ended')
  return t('home.liveEnding', {
    time: formatDuration(remaining, durationUnits.value),
  })
}

function formatUpdated(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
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

const liveUpdatedLabel = computed(() =>
  fissuresData.value ? t('home.liveUpdated', { time: formatUpdated(fissuresData.value.meta.generatedAt) }) : '',
)

const worldUpdatedLabel = computed(() =>
  worldStateData.value
    ? t('home.liveUpdated', { time: formatUpdated(worldStateData.value.meta.generatedAt) })
    : '',
)

const worldCycles = computed<{ key: string; cycle: Cycle }[]>(() => {
  const cycles = worldStateData.value?.cycles
  if (!cycles) return []
  return [
    { key: 'cetus', cycle: cycles.cetus },
    { key: 'vallis', cycle: cycles.vallis },
    { key: 'cambion', cycle: cycles.cambion },
    { key: 'zariman', cycle: cycles.zariman },
  ]
})

const slides = computed<HomeLiveSlide[]>(() => [
  {
    id: 'fissures',
    title: t('home.liveSlideFissures'),
    subtitle: t('home.liveSlideFissuresSubtitle'),
    icon: 'i-lucide-zap',
    to: { name: 'fissures' },
    updated: liveUpdatedLabel.value,
  },
  {
    id: 'sortie',
    title: t('worldstate.sections.sortie'),
    subtitle: t('home.liveSlideSortieSubtitle'),
    icon: 'i-lucide-swords',
    to: { name: 'world-state' },
    updated: worldUpdatedLabel.value,
  },
  {
    id: 'archon',
    title: t('worldstate.sections.archonHunt'),
    subtitle: t('home.liveSlideArchonSubtitle'),
    icon: 'i-lucide-skull',
    to: { name: 'world-state' },
    updated: worldUpdatedLabel.value,
  },
  {
    id: 'arbitration',
    title: t('worldstate.sections.arbitration'),
    subtitle: t('home.liveSlideArbitrationSubtitle'),
    icon: 'i-lucide-scale',
    to: { name: 'world-state' },
    updated: worldUpdatedLabel.value,
  },
  {
    id: 'cycles',
    title: t('worldstate.sections.cycles'),
    subtitle: t('home.liveSlideCyclesSubtitle'),
    icon: 'i-lucide-sun-moon',
    to: { name: 'world-state' },
    updated: worldUpdatedLabel.value,
  },
])

const currentSlide = computed<HomeLiveSlide>(() => slides.value[slideIndex.value] ?? slides.value[0]!)

const activeHunt = computed(() => {
  const data = worldStateData.value
  if (!data) return null
  if (currentSlide.value.id === 'archon') return data.archonHunt
  if (currentSlide.value.id === 'sortie') return data.sortie
  return null
})

function cycleStateLabel(state: string): string {
  const key = `worldstate.cycles.states.${state}`
  return te(key) ? t(key) : state
}

useHead({ title: computed(() => t('meta.homeTitle')) })

const moduleIcons: Record<string, string> = {
  worldState: 'i-lucide-globe',
  fissure: 'i-lucide-zap',
  database: 'i-lucide-database',
  riven: 'i-lucide-calculator',
  codex: 'i-lucide-book-open',
  todo: 'i-lucide-list-checks',
  crafting: 'i-lucide-hammer',
  community: 'i-lucide-users',
  extras: 'i-lucide-sparkles',
}

const modules = computed(() => [
  {
    id: 'worldState',
    icon: moduleIcons.worldState,
    title: t('home.modules.worldState.title'),
    description: t('home.modules.worldState.description'),
    available: true,
  },
  {
    id: 'fissure',
    icon: moduleIcons.fissure,
    title: t('home.modules.fissure.title'),
    description: t('home.modules.fissure.description'),
    available: true,
  },
  {
    id: 'database',
    icon: moduleIcons.database,
    title: t('home.modules.database.title'),
    description: t('home.modules.database.description'),
    available: true,
  },
  {
    id: 'riven',
    icon: moduleIcons.riven,
    title: t('home.modules.riven.title'),
    description: t('home.modules.riven.description'),
    available: true,
  },
  {
    id: 'codex',
    icon: moduleIcons.codex,
    title: t('home.modules.codex.title'),
    description: t('home.modules.codex.description'),
    available: true,
  },
  {
    id: 'todo',
    icon: moduleIcons.todo,
    title: t('home.modules.todo.title'),
    description: t('home.modules.todo.description'),
    available: true,
  },
  {
    id: 'crafting',
    icon: moduleIcons.crafting,
    title: t('home.modules.crafting.title'),
    description: t('home.modules.crafting.description'),
    available: true,
  },
  {
    id: 'community',
    icon: moduleIcons.community,
    title: t('home.modules.community.title'),
    description: t('home.modules.community.description'),
    available: true,
  },
  {
    id: 'extras',
    icon: moduleIcons.extras,
    title: t('home.modules.extras.title'),
    description: t('home.modules.extras.description'),
    available: false,
  },
])
</script>

<template>
  <div class="space-y-10" data-testid="home-page">
    <section
      class="relative isolate overflow-hidden rounded-3xl border border-default/80 bg-elevated/40 p-6 sm:p-10 lg:p-12"
    >
      <div
        class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top_right,var(--color-primary)_0%,transparent_45%)] opacity-[0.12]"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:48px_48px] opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
        aria-hidden="true"
      />
      <div
        v-motion
        :initial="{ opacity: 0, scale: 0.8 }"
        :enter="{ opacity: 1, scale: 1, transition: { duration: 900, ease: 'easeOut' } }"
        class="pointer-events-none absolute -right-28 -top-28 -z-10 size-80 rounded-full bg-primary/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        v-motion
        :initial="{ opacity: 0, scale: 0.8 }"
        :enter="{ opacity: 1, scale: 1, transition: { duration: 1100, ease: 'easeOut', delay: 120 } }"
        class="pointer-events-none absolute -bottom-32 left-1/3 -z-10 size-72 rounded-full bg-info/15 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr]">
        <div>
          <div
            v-motion
            :initial="{ opacity: 0, y: 16 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 450, ease: 'easeOut' } }"
            class="mb-5 flex items-center gap-3"
          >
            <img
              src="/wfnexus-mark.svg"
              alt=""
              width="56"
              height="56"
              class="size-12 shrink-0 drop-shadow-[0_6px_18px_rgba(17,68,104,0.35)] sm:size-14"
              data-testid="home-brand-logo"
            />
            <span
              class="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary"
            >
              <span class="relative flex size-2">
                <span
                  class="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60"
                />
                <span class="relative inline-flex size-2 rounded-full bg-primary" />
              </span>
              {{ t('home.badge') }}
            </span>
          </div>

          <h1
            v-motion
            :initial="{ opacity: 0, y: 20 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 550, ease: 'easeOut', delay: 80 } }"
            class="mt-5 text-3xl font-bold leading-[1.15] tracking-tight text-highlighted sm:text-4xl lg:text-5xl xl:text-6xl"
          >
            <span class="block">{{ t('home.title') }}</span>
            <span
              class="mt-1 block bg-gradient-to-r from-primary via-info to-primary bg-clip-text pb-1 text-transparent"
            >
              {{ t('home.titleAccent') }}
            </span>
          </h1>

          <p
            v-motion
            :initial="{ opacity: 0, y: 20 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 550, ease: 'easeOut', delay: 160 } }"
            class="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg"
          >
            {{ t('home.subtitle') }}
          </p>
        </div>

        <div
          v-motion
          :initial="{ opacity: 0, x: 28, y: 12 }"
          :enter="{ opacity: 1, x: 0, y: 0, transition: { duration: 650, ease: 'easeOut', delay: 200 } }"
        >
          <div
            class="rounded-2xl border border-default bg-default/85 p-5 shadow-xl shadow-primary/5 backdrop-blur sm:p-6"
            data-testid="home-live-card"
          >
            <div class="min-h-[336px]">
              <Transition name="live-slide" mode="out-in">
                <div
                  :key="currentSlide.id"
                  class="flex flex-col"
                  :data-testid="`home-live-slide-${currentSlide.id}`"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <span
                        class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                      >
                        <UIcon :name="currentSlide.icon" class="size-[18px]" aria-hidden="true" />
                      </span>
                      <div class="min-w-0">
                        <h3 class="truncate text-sm font-semibold text-highlighted sm:text-base">
                          {{ currentSlide.title }}
                        </h3>
                        <p class="truncate text-xs text-muted">{{ currentSlide.subtitle }}</p>
                      </div>
                    </div>
                    <UButton
                      :to="currentSlide.to"
                      variant="link"
                      size="sm"
                      class="shrink-0 px-0"
                      :data-testid="`home-live-view-all-${currentSlide.id}`"
                    >
                      {{ t('home.liveViewAll') }}
                    </UButton>
                  </div>

                  <div class="mt-4 min-h-[236px]">
                    <template v-if="currentSlide.id === 'fissures'">
                      <div
                        v-if="fissuresPending && !fissuresData"
                        class="space-y-3"
                        data-testid="home-live-loading"
                      >
                        <div class="flex gap-2">
                          <div
                            v-for="index in 3"
                            :key="index"
                            class="h-6 w-16 animate-pulse rounded-full bg-elevated"
                          />
                        </div>
                        <div
                          v-for="index in 3"
                          :key="index"
                          class="h-12 animate-pulse rounded-xl bg-elevated"
                        />
                      </div>

                      <div
                        v-else-if="fissuresError && !fissuresData"
                        class="flex h-[236px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-default text-center text-sm text-muted"
                        data-testid="home-live-error"
                      >
                        <UIcon name="i-lucide-cloud-off" class="size-6" aria-hidden="true" />
                        <p>{{ t('home.liveError') }}</p>
                      </div>

                      <template v-else-if="fissuresData">
                        <div class="flex flex-wrap items-center gap-2">
                          <UBadge
                            v-for="kind in FISSURE_KINDS"
                            :key="kind"
                            :color="
                              kind === 'steelPath'
                                ? 'warning'
                                : kind === 'voidStorm'
                                  ? 'secondary'
                                  : 'primary'
                            "
                            variant="soft"
                            size="sm"
                          >
                            {{ t(`home.liveKinds.${kind}`, { count: kindCounts[kind] }) }}
                          </UBadge>
                        </div>

                        <ul v-if="urgentFissures.length" class="mt-3 space-y-2">
                          <li
                            v-for="fissure in urgentFissures"
                            :key="fissure.id"
                            class="flex items-center justify-between gap-3 rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-2.5"
                          >
                            <div class="min-w-0">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <UBadge :color="eraColor(fissure.era)" variant="soft" size="sm">
                                  {{ fissure.tier }}
                                </UBadge>
                                <span class="text-sm font-medium leading-5 text-highlighted">
                                  {{ fissure.missionType }} · {{ fissure.node }}
                                </span>
                              </div>
                            </div>
                            <UBadge
                              color="neutral"
                              variant="soft"
                              size="sm"
                              class="shrink-0 tabular-nums"
                            >
                              {{ remainingLabel(fissure.expiry) }}
                            </UBadge>
                          </li>
                        </ul>
                        <div
                          v-else
                          class="mt-3 flex h-[168px] items-center justify-center rounded-xl border border-dashed border-default px-4 text-center text-sm text-muted"
                        >
                          {{ t('home.liveEmpty') }}
                        </div>
                      </template>
                    </template>

                    <template v-else>
                      <div
                        v-if="worldStatePending && !worldStateData"
                        class="space-y-3"
                        :data-testid="
                          currentSlide.id === 'cycles'
                            ? 'home-world-loading'
                            : 'home-live-world-loading'
                        "
                      >
                        <div class="flex gap-2">
                          <div
                            v-for="index in 2"
                            :key="index"
                            class="h-6 w-24 animate-pulse rounded-full bg-elevated"
                          />
                        </div>
                        <div
                          v-for="index in currentSlide.id === 'cycles' ? 4 : 3"
                          :key="index"
                          class="h-12 animate-pulse rounded-xl bg-elevated"
                        />
                      </div>

                      <div
                        v-else-if="worldStateError && !worldStateData"
                        class="flex h-[236px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-default text-center text-sm text-muted"
                        data-testid="home-world-error"
                      >
                        <UIcon name="i-lucide-cloud-off" class="size-6" aria-hidden="true" />
                        <p>{{ t('home.liveWorldError') }}</p>
                      </div>

                      <template v-else-if="worldStateData">
                        <template
                          v-if="currentSlide.id === 'sortie' || currentSlide.id === 'archon'"
                        >
                          <div v-if="activeHunt" class="space-y-3">
                            <div class="flex flex-wrap items-center gap-2">
                              <UBadge
                                color="warning"
                                variant="soft"
                                size="sm"
                                class="tabular-nums"
                              >
                                {{ remainingLabel(activeHunt.expiry) }}
                              </UBadge>
                              <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                                <UIcon
                                  name="i-lucide-skull"
                                  class="size-3.5"
                                  aria-hidden="true"
                                />
                                {{ activeHunt.boss ?? t('worldstate.notAvailable') }}
                              </span>
                              <span class="text-xs text-muted">· {{ activeHunt.faction }}</span>
                            </div>
                            <ol class="space-y-2">
                              <li
                                v-for="(mission, index) in activeHunt.missions"
                                :key="`${mission.nodeKey}-${index}`"
                                class="rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-2.5"
                              >
                                <div class="flex items-center gap-2">
                                  <span
                                    class="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-semibold text-primary"
                                  >
                                    {{ index + 1 }}
                                  </span>
                                  <span class="truncate text-sm font-medium text-highlighted">
                                    {{ mission.missionType }}
                                  </span>
                                  <span
                                    class="ml-auto min-w-0 max-w-[45%] truncate text-xs text-muted"
                                  >
                                    {{ mission.node }}
                                  </span>
                                </div>
                                <p
                                  v-if="mission.modifier"
                                  class="mt-1 truncate pl-7 text-xs text-muted"
                                >
                                  {{ mission.modifier }}
                                </p>
                              </li>
                            </ol>
                          </div>
                          <div
                            v-else
                            class="flex h-[236px] items-center justify-center rounded-xl border border-dashed border-default text-sm text-muted"
                          >
                            {{ t('worldstate.notAvailable') }}
                          </div>
                        </template>

                        <template v-else-if="currentSlide.id === 'arbitration'">
                          <div v-if="worldStateData.arbitration" class="space-y-3">
                            <div
                              class="flex items-center justify-between gap-3 rounded-xl border border-warning/25 bg-warning/10 px-3.5 py-3"
                            >
                              <div class="min-w-0">
                                <p class="text-xs text-muted">
                                  {{ t('worldstate.arbitration.node') }}
                                </p>
                                <p class="mt-0.5 truncate text-base font-semibold text-highlighted">
                                  {{ worldStateData.arbitration.node }}
                                </p>
                              </div>
                              <UBadge
                                color="warning"
                                variant="soft"
                                size="sm"
                                class="shrink-0 tabular-nums"
                              >
                                {{ remainingLabel(worldStateData.arbitration.expiry) }}
                              </UBadge>
                            </div>
                            <dl class="grid grid-cols-2 gap-2">
                              <div
                                class="rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-3"
                              >
                                <dt class="text-xs text-muted">
                                  {{ t('worldstate.arbitration.missionType') }}
                                </dt>
                                <dd class="mt-1 truncate text-sm font-medium text-highlighted">
                                  {{ worldStateData.arbitration.missionType }}
                                </dd>
                              </div>
                              <div
                                class="rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-3"
                              >
                                <dt class="text-xs text-muted">
                                  {{ t('worldstate.arbitration.faction') }}
                                </dt>
                                <dd class="mt-1 truncate text-sm font-medium text-highlighted">
                                  {{ worldStateData.arbitration.faction }}
                                </dd>
                              </div>
                            </dl>
                          </div>
                          <div
                            v-else
                            class="flex h-[236px] items-center justify-center rounded-xl border border-dashed border-default text-sm text-muted"
                          >
                            {{ t('worldstate.notAvailable') }}
                          </div>
                        </template>

                        <template v-else>
                          <div class="flex flex-wrap items-center gap-2">
                            <UBadge color="primary" variant="soft" size="sm" class="tabular-nums">
                              {{ t('worldstate.clock.dailyReset') }} ·
                              {{ remainingLabel(worldStateData.world.dailyReset) }}
                            </UBadge>
                            <UBadge color="neutral" variant="soft" size="sm" class="tabular-nums">
                              {{ t('worldstate.clock.weeklyReset') }} ·
                              {{ remainingLabel(worldStateData.world.weeklyReset) }}
                            </UBadge>
                          </div>
                          <ul class="mt-3 space-y-2">
                            <li
                              v-for="item in worldCycles"
                              :key="item.key"
                              class="flex items-center justify-between gap-3 rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-2.5"
                            >
                              <div class="flex min-w-0 items-center gap-1.5">
                                <UBadge color="primary" variant="soft" size="sm">
                                  {{ cycleStateLabel(item.cycle.state) }}
                                </UBadge>
                                <span class="truncate text-sm font-medium leading-5 text-highlighted">
                                  {{ t(`worldstate.cycles.${item.key}`) }}
                                </span>
                              </div>
                              <UBadge
                                color="neutral"
                                variant="soft"
                                size="sm"
                                class="shrink-0 tabular-nums"
                              >
                                {{ remainingLabel(item.cycle.expiry) }}
                              </UBadge>
                            </li>
                          </ul>
                        </template>
                      </template>
                    </template>
                  </div>

                  <div
                    class="mt-3 flex items-center justify-between gap-3 border-t border-default/60 pt-3"
                  >
                    <div class="flex items-center gap-1.5" aria-hidden="true">
                      <span
                        v-for="(slide, index) in slides"
                        :key="slide.id"
                        class="h-1.5 rounded-full transition-all duration-300"
                        :class="index === slideIndex ? 'w-5 bg-primary' : 'w-1.5 bg-primary/25'"
                      />
                    </div>
                    <p class="min-h-4 truncate text-right text-xs text-muted">
                      {{ currentSlide.updated }}
                    </p>
                  </div>
                </div>
              </Transition>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section>
      <div
        v-motion
        :initial="{ opacity: 0, y: 20 }"
        :enter="{ opacity: 1, y: 0, transition: { duration: 500, ease: 'easeOut', delay: 160 } }"
        class="mb-5"
      >
        <h2 class="text-xl font-semibold text-highlighted">
          {{ t('home.modulesTitle') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('home.modulesSubtitle') }}
        </p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="(module, index) in modules"
          :key="module.id"
          v-motion
          :initial="{ opacity: 0, y: 24 }"
          :enter="{
            opacity: 1,
            y: 0,
            transition: { duration: 500, ease: 'easeOut', delay: 180 + index * 70 },
          }"
          class="flex flex-col rounded-2xl border p-5"
          :class="
            module.available
              ? 'border-primary/30 bg-gradient-to-b from-primary/5 to-elevated/20'
              : 'border-default bg-elevated/20'
          "
        >
          <div class="flex items-start justify-between gap-3">
            <span
              class="flex size-10 items-center justify-center rounded-xl"
              :class="
                module.available
                  ? 'bg-primary/12 text-primary'
                  : 'bg-elevated text-muted'
              "
            >
              <UIcon :name="module.icon" class="size-5" />
            </span>
            <UBadge
              :color="module.available ? 'success' : 'neutral'"
              variant="soft"
              size="sm"
            >
              {{ module.available ? t('home.availableNow') : t('home.comingSoon') }}
            </UBadge>
          </div>
          <h3 class="mt-4 font-semibold text-highlighted">
            {{ module.title }}
          </h3>
          <p class="mt-2 flex-1 text-sm leading-6 text-muted">
            {{ module.description }}
          </p>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.live-slide-enter-active,
.live-slide-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.live-slide-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.live-slide-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
