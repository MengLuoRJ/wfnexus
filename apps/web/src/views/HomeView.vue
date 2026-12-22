<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import { fetchFissures, type Fissure, type FissureEra, type FissureKind } from '@/api/fissures'
import { toWorldStateLang } from '@/api/worldstate'
import { FISSURE_KINDS, selectActiveFissures } from '@/lib/fissures'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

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
  const current = fissuresData.value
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

useHead({ title: computed(() => t('meta.homeTitle')) })

const availableItems = computed(() => [
  t('home.availableItems.account'),
  t('home.availableItems.globalSpace'),
  t('home.availableItems.cnSpace'),
  t('home.availableItems.worldState'),
  t('home.availableItems.fissures'),
  t('home.availableItems.database'),
  t('home.availableItems.riven'),
  t('home.availableItems.codex'),
  t('home.availableItems.todos'),
  t('home.availableItems.crafting'),
  t('home.availableItems.community'),
])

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
    route: 'world-state' as const,
  },
  {
    id: 'fissure',
    icon: moduleIcons.fissure,
    title: t('home.modules.fissure.title'),
    description: t('home.modules.fissure.description'),
    available: true,
    route: 'fissures' as const,
  },
  {
    id: 'database',
    icon: moduleIcons.database,
    title: t('home.modules.database.title'),
    description: t('home.modules.database.description'),
    available: true,
    route: 'items' as const,
  },
  {
    id: 'riven',
    icon: moduleIcons.riven,
    title: t('home.modules.riven.title'),
    description: t('home.modules.riven.description'),
    available: true,
    route: 'riven' as const,
  },
  {
    id: 'codex',
    icon: moduleIcons.codex,
    title: t('home.modules.codex.title'),
    description: t('home.modules.codex.description'),
    available: true,
    route: 'codex-enemies' as const,
  },
  {
    id: 'todo',
    icon: moduleIcons.todo,
    title: t('home.modules.todo.title'),
    description: t('home.modules.todo.description'),
    available: true,
    route: 'todos' as const,
  },
  {
    id: 'crafting',
    icon: moduleIcons.crafting,
    title: t('home.modules.crafting.title'),
    description: t('home.modules.crafting.description'),
    available: true,
    route: 'crafting' as const,
  },
  {
    id: 'community',
    icon: moduleIcons.community,
    title: t('home.modules.community.title'),
    description: t('home.modules.community.description'),
    available: true,
    route: 'community' as const,
  },
  {
    id: 'extras',
    icon: moduleIcons.extras,
    title: t('home.modules.extras.title'),
    description: t('home.modules.extras.description'),
    available: false,
    route: null,
  },
])

const stats = computed(() => [
  { icon: 'i-lucide-clock', label: t('home.stats.refresh') },
  { icon: 'i-lucide-layers', label: t('home.stats.relics') },
  { icon: 'i-lucide-languages', label: t('home.stats.languages') },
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
          >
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
            class="mt-5 text-4xl font-bold leading-[1.12] tracking-tight text-highlighted sm:text-5xl lg:text-6xl"
          >
            <span class="block">{{ t('home.title') }}</span>
            <span
              class="mt-1 block bg-gradient-to-r from-primary via-info to-primary bg-clip-text text-transparent"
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

          <div
            v-motion
            :initial="{ opacity: 0, y: 20 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 550, ease: 'easeOut', delay: 240 } }"
            class="mt-7 flex flex-wrap gap-3"
          >
            <UButton :to="{ name: 'fissures' }" size="lg">
              {{ t('home.viewFissures') }}
            </UButton>
            <UButton
              :to="{ name: 'world-state' }"
              size="lg"
              variant="outline"
              color="neutral"
            >
              {{ t('home.viewWorldState') }}
            </UButton>
          </div>

          <div
            v-motion
            :initial="{ opacity: 0, y: 16 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 500, ease: 'easeOut', delay: 300 } }"
            class="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted"
          >
            <template v-if="user">
              <span>{{ t('home.welcomeBack', { name: user.name }) }}</span>
              <UButton :to="{ name: 'account-settings' }" variant="link" size="sm" class="px-0">
                {{ t('home.goSettings') }}
              </UButton>
            </template>
            <template v-else>
              <span>{{ t('home.haveAccount') }}</span>
              <UButton :to="{ name: 'login' }" variant="link" size="sm" class="px-0">
                {{ t('home.login') }}
              </UButton>
              <span aria-hidden="true">·</span>
              <UButton :to="{ name: 'register' }" variant="link" size="sm" class="px-0">
                {{ t('home.register') }}
              </UButton>
            </template>
          </div>

          <ul
            v-motion
            :initial="{ opacity: 0, y: 16 }"
            :enter="{ opacity: 1, y: 0, transition: { duration: 500, ease: 'easeOut', delay: 360 } }"
            class="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-default/70 pt-6"
          >
            <li
              v-for="stat in stats"
              :key="stat.label"
              class="flex items-center gap-2 text-sm text-toned"
            >
              <span class="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <UIcon :name="stat.icon" class="size-4" />
              </span>
              {{ stat.label }}
            </li>
          </ul>
        </div>

        <div
          v-motion
          :initial="{ opacity: 0, x: 28, y: 12 }"
          :enter="{ opacity: 1, x: 0, y: 0, transition: { duration: 650, ease: 'easeOut', delay: 200 } }"
        >
          <div
            class="rounded-2xl border border-default bg-default/85 p-5 shadow-xl shadow-primary/5 backdrop-blur sm:p-6"
          >
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <span class="relative flex size-2">
                  <span
                    class="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60"
                  />
                  <span class="relative inline-flex size-2 rounded-full bg-success" />
                </span>
                <h2 class="text-base font-semibold text-highlighted">
                  {{ t('home.liveTitle') }}
                </h2>
                <UBadge
                  v-if="fissuresData && !fissuresError"
                  color="success"
                  variant="soft"
                  size="sm"
                >
                  {{ t('home.liveTotal', { count: activeFissures.length }) }}
                </UBadge>
              </div>
              <UButton :to="{ name: 'fissures' }" variant="link" size="sm" class="px-0">
                {{ t('home.liveViewAll') }}
              </UButton>
            </div>

            <div v-if="fissuresPending" class="mt-4 space-y-3" data-testid="home-live-loading">
              <div class="flex gap-2">
                <div v-for="index in 3" :key="index" class="h-6 w-16 animate-pulse rounded-full bg-elevated" />
              </div>
              <div v-for="index in 3" :key="index" class="h-14 animate-pulse rounded-xl bg-elevated" />
            </div>

            <div
              v-else-if="fissuresError && !fissuresData"
              class="mt-4 rounded-xl border border-dashed border-default p-4 text-sm text-muted"
              data-testid="home-live-error"
            >
              {{ t('home.liveError') }}
            </div>

            <template v-else-if="fissuresData">
              <div class="mt-4 flex flex-wrap gap-2">
                <UBadge
                  v-for="kind in FISSURE_KINDS"
                  :key="kind"
                  :color="kind === 'steelPath' ? 'warning' : kind === 'voidStorm' ? 'secondary' : 'primary'"
                  variant="soft"
                  size="sm"
                >
                  {{ t(`home.liveKinds.${kind}`, { count: kindCounts[kind] }) }}
                </UBadge>
              </div>

              <ul v-if="urgentFissures.length" class="mt-4 space-y-2">
                <li
                  v-for="fissure in urgentFissures"
                  :key="fissure.id"
                  class="flex items-center justify-between gap-3 rounded-xl border border-default/70 bg-elevated/40 px-3.5 py-3"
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
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0 tabular-nums">
                    {{ remainingLabel(fissure.expiry) }}
                  </UBadge>
                </li>
              </ul>
              <p v-else class="mt-4 rounded-xl border border-dashed border-default p-4 text-sm text-muted">
                {{ t('home.liveEmpty') }}
              </p>

              <p class="mt-4 text-right text-xs text-muted">{{ liveUpdatedLabel }}</p>
            </template>
          </div>
        </div>
      </div>
    </section>

    <section
      v-motion
      :initial="{ opacity: 0, y: 24 }"
      :enter="{ opacity: 1, y: 0, transition: { duration: 550, ease: 'easeOut', delay: 120 } }"
      class="rounded-2xl border border-default p-6 sm:p-8"
    >
      <div class="flex flex-wrap items-end justify-between gap-2">
        <h2 class="text-xl font-semibold text-highlighted">
          {{ t('home.availableTitle') }}
        </h2>
      </div>
      <ul class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li
          v-for="(item, index) in availableItems"
          :key="item"
          v-motion
          :initial="{ opacity: 0, y: 16 }"
          :enter="{
            opacity: 1,
            y: 0,
            transition: { duration: 450, ease: 'easeOut', delay: 120 + index * 60 },
          }"
          class="flex items-start gap-2.5 rounded-xl border border-default/60 bg-elevated/40 p-4 text-sm text-toned"
        >
          <UIcon name="i-lucide-circle-check" class="mt-0.5 size-4 shrink-0 text-success" />
          <span>{{ item }}</span>
        </li>
      </ul>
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
          :hovered="
            module.available
              ? { y: -4, transition: { duration: 200, ease: 'easeOut' } }
              : undefined
          "
          class="flex flex-col rounded-2xl border p-5 transition-colors"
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
          <div v-if="module.available && module.route" class="mt-4">
            <UButton :to="{ name: module.route }" size="sm" variant="soft">
              {{ t('home.openModule') }}
            </UButton>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
