<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchWorldState,
  toWorldStateLang,
  type BountyJob,
  type Cycle,
  type NightwaveChallenge,
  type VoidTrader,
} from '@/api/worldstate'
import TodoQuickAddButton from '@/components/TodoQuickAddButton.vue'
import { buildSystemTasks, type SystemTask } from '@/lib/todos'
import { clampPercent, computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

const { t, te, locale } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.worldStateTitle')) })

const { data, isPending, isError, isFetching, refetch, dataUpdatedAt } = useQuery({
  queryKey: computed(() => ['worldstate', 'global', 'pc', apiLang.value]),
  queryFn: () => fetchWorldState(apiLang.value),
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
  if (remaining === null) return t('worldstate.notAvailable')
  if (remaining <= 0) return t('worldstate.ended')
  return t('worldstate.remaining', { time: formatDurationMs(remaining) })
}

function startsInLabel(start: string | null | undefined): string {
  const remaining = remainingMs(start, serverNow.value)
  if (remaining === null) return t('worldstate.notAvailable')
  if (remaining <= 0) return ''
  return t('worldstate.startsIn', { time: formatDurationMs(remaining) })
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('worldstate.notAvailable')
  return new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatFullDateTime(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('worldstate.notAvailable')
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

function cycleStateLabel(state: string): string {
  const key = `worldstate.cycles.states.${state}`
  return te(key) ? t(key) : state
}

const basicCycles = computed<{ key: string; cycle: Cycle }[]>(() => {
  const cycles = data.value?.cycles
  if (!cycles) return []
  return [
    { key: 'earth', cycle: cycles.earth },
    { key: 'cetus', cycle: cycles.cetus },
    { key: 'vallis', cycle: cycles.vallis },
    { key: 'cambion', cycle: cycles.cambion },
    { key: 'zariman', cycle: cycles.zariman },
  ]
})

function jobDescription(job: BountyJob): string | null {
  return job.description?.trim() ? job.description : null
}

function traderStatus(trader: VoidTrader): string {
  return trader.active ? t('worldstate.voidTrader.active') : t('worldstate.voidTrader.upcoming')
}

function traderTimeLabel(trader: VoidTrader): string {
  const now = serverNow.value
  const start = Date.parse(trader.activation)
  const end = Date.parse(trader.expiry)
  if (now >= start && now < end) return remainingLabel(trader.expiry)
  if (now < start) return startsInLabel(trader.activation)
  return t('worldstate.ended')
}

function nightwaveBadge(challenge: NightwaveChallenge): 'elite' | 'permanent' | 'daily' | 'weekly' {
  if (challenge.isElite) return 'elite'
  if (challenge.isPermanent) return 'permanent'
  if (challenge.isDaily) return 'daily'
  return 'weekly'
}

function darvoSoldPercent(): number {
  const deal = data.value?.darvo
  if (!deal || deal.total <= 0) return 0
  return clampPercent((deal.sold / deal.total) * 100)
}

function invasionProgress(value: number): string {
  return `${clampPercent(value)}%`
}

function rewardText(name: string, count: number): string {
  return count > 1 ? `${name} ×${count}` : name
}

const updatedLabel = computed(() =>
  data.value
    ? t('worldstate.updatedAt', { time: formatFullDateTime(data.value.meta.generatedAt) })
    : '',
)

const systemTaskMap = computed(() => {
  const current = data.value
  const map = new Map<string, SystemTask>()
  if (!current) return map
  for (const task of buildSystemTasks(current, (key, params) => t(key, params ?? {}))) {
    map.set(task.sourceKey, task)
  }
  return map
})

function systemTaskBySource(sourceKey: string): SystemTask | null {
  return systemTaskMap.value.get(sourceKey) ?? null
}
</script>

<template>
  <div class="space-y-6" data-testid="worldstate-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('worldstate.title') }}
          </h1>
          <UBadge color="primary" variant="soft" size="sm">
            {{ t('worldstate.badgeRealm') }}
          </UBadge>
          <UBadge
            v-if="data?.meta.stale"
            color="warning"
            variant="soft"
            size="sm"
            data-testid="worldstate-stale-badge"
          >
            {{ t('worldstate.staleTitle') }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">
          {{ t('worldstate.subtitle') }}
        </p>
        <p v-if="data" class="mt-1 text-xs text-muted" data-testid="worldstate-updated-at">
          {{ updatedLabel }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :to="{ name: 'todos' }"
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-lucide-list-checks"
        >
          {{ t('nav.todos') }}
        </UButton>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          :loading="isFetching"
          data-testid="worldstate-refresh"
          @click="refetch()"
        >
          {{ isFetching ? t('worldstate.refreshing') : t('worldstate.refresh') }}
        </UButton>
      </div>
    </div>

    <UCard v-if="isPending">
      <div class="space-y-4" data-testid="worldstate-loading">
        <p class="text-sm text-muted">{{ t('worldstate.loading') }}</p>
        <div class="grid gap-3 md:grid-cols-3">
          <div v-for="index in 3" :key="index" class="h-28 animate-pulse rounded-xl bg-elevated" />
        </div>
        <div class="h-48 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('worldstate.loadFailedTitle')"
          :description="t('worldstate.loadFailedDescription')"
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
        :title="t('worldstate.staleTitle')"
        :description="t('worldstate.staleDescription')"
      />

      <section class="grid gap-4 lg:grid-cols-3">
        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.clock') }}</h2>
          </template>
          <dl class="space-y-3 text-sm">
            <div>
              <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.clock.time') }}</dt>
              <dd class="mt-0.5 font-medium text-highlighted">{{ formatFullDateTime(data.world.time) }}</dd>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.clock.dailyReset') }}</dt>
                <dd class="mt-0.5 font-medium text-highlighted">{{ remainingLabel(data.world.dailyReset) }}</dd>
                <dd class="text-xs text-muted">{{ formatDateTime(data.world.dailyReset) }}</dd>
              </div>
              <div>
                <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.clock.weeklyReset') }}</dt>
                <dd class="mt-0.5 font-medium text-highlighted">{{ remainingLabel(data.world.weeklyReset) }}</dd>
                <dd class="text-xs text-muted">{{ formatDateTime(data.world.weeklyReset) }}</dd>
              </div>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.clock.buildLabel') }}</dt>
              <dd class="mt-0.5 font-mono text-xs break-all text-muted">{{ data.world.buildLabel }}</dd>
            </div>
          </dl>
        </UCard>

        <UCard class="lg:col-span-2">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.sortie') }}</h2>
              <TodoQuickAddButton :task="systemTaskBySource('sortie')" />
            </div>
          </template>
          <div v-if="data.sortie" class="space-y-4">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span class="text-muted">
                {{ t('worldstate.sortie.boss') }}:
                <span class="text-highlighted">{{ data.sortie.boss ?? t('worldstate.notAvailable') }}</span>
              </span>
              <span class="text-muted">
                {{ t('worldstate.sortie.faction') }}:
                <span class="text-highlighted">{{ data.sortie.faction }}</span>
              </span>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ remainingLabel(data.sortie.expiry) }}
              </UBadge>
            </div>
            <ol class="grid gap-3 md:grid-cols-3">
              <li
                v-for="(mission, index) in data.sortie.missions"
                :key="`${mission.nodeKey}-${index}`"
                class="rounded-xl border border-default p-3.5"
              >
                <div class="text-xs font-medium uppercase tracking-wide text-muted">
                  {{ t('worldstate.sortie.stage', { n: index + 1 }) }}
                </div>
                <div class="mt-1 font-semibold text-highlighted">{{ mission.missionType }}</div>
                <div class="text-sm text-toned">{{ mission.node }}</div>
                <div v-if="mission.modifier" class="mt-2 text-sm text-muted">
                  <span class="font-medium text-highlighted">{{ mission.modifier }}</span>
                  <p v-if="mission.modifierDescription" class="mt-1 text-xs leading-5">
                    {{ mission.modifierDescription }}
                  </p>
                </div>
              </li>
            </ol>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>
      </section>

      <section class="grid gap-4 lg:grid-cols-3">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.archonHunt') }}</h2>
              <TodoQuickAddButton :task="systemTaskBySource('archonHunt')" />
            </div>
          </template>
          <div v-if="data.archonHunt" class="space-y-3">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span class="text-muted">
                {{ t('worldstate.sortie.boss') }}:
                <span class="text-highlighted">{{ data.archonHunt.boss ?? t('worldstate.notAvailable') }}</span>
              </span>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ remainingLabel(data.archonHunt.expiry) }}
              </UBadge>
            </div>
            <ol class="space-y-2">
              <li
                v-for="(mission, index) in data.archonHunt.missions"
                :key="`${mission.nodeKey}-${index}`"
                class="flex items-start justify-between gap-3 rounded-lg border border-default p-3 text-sm"
              >
                <div>
                  <div class="font-medium text-highlighted">{{ mission.missionType }}</div>
                  <div class="text-xs text-muted">{{ mission.node }}</div>
                </div>
                <span class="text-xs text-muted">{{ index + 1 }}</span>
              </li>
            </ol>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.arbitration') }}</h2>
              <TodoQuickAddButton :task="systemTaskBySource('arbitration')" />
            </div>
          </template>
          <div v-if="data.arbitration" class="space-y-3 text-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-highlighted">{{ data.arbitration.node }}</span>
              <UBadge color="warning" variant="soft" size="sm">
                {{ remainingLabel(data.arbitration.expiry) }}
              </UBadge>
            </div>
            <dl class="space-y-1.5 text-sm">
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('worldstate.arbitration.missionType') }}</dt>
                <dd class="text-highlighted">{{ data.arbitration.missionType }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('worldstate.arbitration.faction') }}</dt>
                <dd class="text-highlighted">{{ data.arbitration.faction }}</dd>
              </div>
            </dl>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.sentient') }}</h2>
          </template>
          <div v-if="data.sentientOutpost" class="space-y-2 text-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-highlighted">{{ data.sentientOutpost.node }}</span>
              <UBadge :color="data.sentientOutpost.active ? 'success' : 'neutral'" variant="soft" size="sm">
                {{
                  data.sentientOutpost.active
                    ? t('worldstate.sentient.active')
                    : t('worldstate.sentient.inactive')
                }}
              </UBadge>
            </div>
            <dl class="space-y-1.5">
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('worldstate.sentient.faction') }}</dt>
                <dd class="text-highlighted">{{ data.sentientOutpost.faction }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('worldstate.sentient.missionType') }}</dt>
                <dd class="text-highlighted">{{ data.sentientOutpost.missionType }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('worldstate.clock.time') }}</dt>
                <dd class="text-highlighted">{{ remainingLabel(data.sentientOutpost.expiry) }}</dd>
              </div>
            </dl>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.sentient.empty') }}</p>
        </UCard>
      </section>

      <section class="space-y-3">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">{{ t('worldstate.sections.cycles') }}</h2>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="item in basicCycles"
            :key="item.key"
            class="rounded-xl border border-default p-4"
          >
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-medium text-highlighted">{{ t(`worldstate.cycles.${item.key}`) }}</h3>
              <UBadge color="primary" variant="soft" size="sm">
                {{ cycleStateLabel(item.cycle.state) }}
              </UBadge>
            </div>
            <p class="mt-2 text-sm text-muted">{{ remainingLabel(item.cycle.expiry) }}</p>
            <p class="mt-0.5 text-xs text-muted">{{ formatDateTime(item.cycle.expiry) }}</p>
          </article>

          <article class="rounded-xl border border-default p-4 sm:col-span-2 lg:col-span-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h3 class="font-medium text-highlighted">{{ t('worldstate.cycles.duviri') }}</h3>
                <UBadge color="primary" variant="soft" size="sm">
                  {{ cycleStateLabel(data.cycles.duviri.state) }}
                </UBadge>
              </div>
              <span class="text-sm text-muted">{{ remainingLabel(data.cycles.duviri.expiry) }}</span>
            </div>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <div
                v-for="choice in data.cycles.duviri.choices"
                :key="choice.categoryKey"
                class="rounded-lg border border-default p-3"
              >
                <div class="text-xs uppercase tracking-wide text-muted">
                  {{
                    choice.categoryKey === 'EXC_NORMAL'
                      ? t('worldstate.cycles.normal')
                      : t('worldstate.cycles.hard')
                  }}
                </div>
                <div class="mt-1 text-sm text-highlighted">{{ choice.choices.join(' · ') }}</div>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="space-y-3">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">{{ t('worldstate.sections.bounties') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('worldstate.sections.bountiesDesc') }}</p>
        </div>
        <div class="grid gap-4 lg:grid-cols-2">
          <UCard v-for="group in data.bounties" :key="group.hubId" data-testid="bounty-hub">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">{{ t(`worldstate.bounty.hubs.${group.hubId}`) }}</h3>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ remainingLabel(group.expiry) }}
                </UBadge>
              </div>
            </template>
            <ol class="space-y-3">
              <li
                v-for="(job, index) in group.jobs"
                :key="job.id"
                class="rounded-lg border border-default p-3"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-medium uppercase tracking-wide text-muted">
                    {{ t('worldstate.bounty.tier', { n: index + 1 }) }}
                  </span>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('worldstate.bounty.levels', { min: job.minLevel, max: job.maxLevel }) }}
                  </UBadge>
                  <UBadge v-if="job.isVault" color="secondary" variant="soft" size="sm">
                    {{ t('worldstate.bounty.vault') }}
                  </UBadge>
                  <UBadge v-if="job.steelPathBonus" color="warning" variant="soft" size="sm">
                    {{ t('worldstate.bounty.steelPathBonus', { bonus: job.steelPathBonus }) }}
                  </UBadge>
                </div>
                <div class="mt-1.5 font-medium text-highlighted">{{ job.name }}</div>
                <p v-if="jobDescription(job)" class="mt-1 text-xs leading-5 text-muted">
                  {{ jobDescription(job) }}
                </p>
                <div
                  v-if="job.nodeName || job.allyName"
                  class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-toned"
                >
                  <span v-if="job.nodeName">
                    {{ job.nodeName }}<template v-if="job.nodeMissionType"> · {{ job.nodeMissionType }}</template>
                  </span>
                  <span v-if="job.allyName">
                    {{ t('worldstate.bounty.ally', { name: job.allyName }) }}
                  </span>
                </div>
              </li>
            </ol>
          </UCard>
        </div>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.voidTrader') }}</h2>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge
                  v-if="data.voidTrader"
                  :color="data.voidTrader.active ? 'success' : 'neutral'"
                  variant="soft"
                  size="sm"
                >
                  {{ traderStatus(data.voidTrader) }}
                </UBadge>
                <TodoQuickAddButton :task="systemTaskBySource('voidTrader')" />
              </div>
            </div>
          </template>
          <div v-if="data.voidTrader" class="space-y-2 text-sm">
            <div class="font-semibold text-highlighted">{{ data.voidTrader.character }}</div>
            <p class="text-toned">{{ data.voidTrader.location }}</p>
            <dl class="grid gap-2 sm:grid-cols-2">
              <div>
                <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.voidTrader.arrival') }}</dt>
                <dd class="text-highlighted">{{ formatDateTime(data.voidTrader.activation) }}</dd>
              </div>
              <div>
                <dt class="text-xs uppercase tracking-wide text-muted">{{ t('worldstate.voidTrader.departure') }}</dt>
                <dd class="text-highlighted">{{ formatDateTime(data.voidTrader.expiry) }}</dd>
              </div>
            </dl>
            <p class="text-xs text-muted">{{ traderTimeLabel(data.voidTrader) }}</p>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.darvo') }}</h2>
              <UBadge v-if="data.darvo" color="success" variant="soft" size="sm">
                {{ t('worldstate.darvo.discount', { discount: data.darvo.discount }) }}
              </UBadge>
            </div>
          </template>
          <div v-if="data.darvo" class="space-y-3 text-sm">
            <div class="flex flex-wrap items-baseline gap-3">
              <span class="font-semibold text-highlighted">{{ data.darvo.item }}</span>
              <span class="text-muted line-through">
                {{ t('worldstate.darvo.originalPrice', { price: data.darvo.originalPrice }) }}
              </span>
              <span class="font-medium text-success">
                {{ t('worldstate.darvo.salePrice', { price: data.darvo.salePrice }) }}
              </span>
            </div>
            <div>
              <div class="h-2 overflow-hidden rounded-full bg-elevated">
                <div class="h-full rounded-full bg-primary" :style="{ width: `${darvoSoldPercent()}%` }" />
              </div>
              <div class="mt-1 flex justify-between text-xs text-muted">
                <span>{{ t('worldstate.darvo.sold', { sold: data.darvo.sold, total: data.darvo.total }) }}</span>
                <span>{{ t('worldstate.darvo.remaining', { remaining: data.darvo.remaining }) }}</span>
              </div>
            </div>
            <p class="text-xs text-muted">{{ remainingLabel(data.darvo.expiry) }}</p>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>
      </section>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.nightwave') }}</h2>
              <UBadge v-if="data.nightwave?.season" color="secondary" variant="soft" size="sm">
                {{ t('worldstate.nightwave.season', { season: data.nightwave.season }) }}
              </UBadge>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <TodoQuickAddButton
                :task="systemTaskBySource('nightwaveDaily')"
                :label="t('worldstate.nightwave.daily')"
              />
              <TodoQuickAddButton
                :task="systemTaskBySource('nightwaveWeekly')"
                :label="t('worldstate.nightwave.weekly')"
              />
              <span v-if="data.nightwave" class="text-xs text-muted">{{ data.nightwave.tag }}</span>
            </div>
          </div>
        </template>
        <div v-if="data.nightwave && data.nightwave.activeChallenges.length" class="grid gap-3 md:grid-cols-2">
          <article
            v-for="challenge in data.nightwave.activeChallenges"
            :key="challenge.id"
            class="rounded-xl border border-default p-3.5"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="font-medium text-highlighted">{{ challenge.title }}</div>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge
                  :color="nightwaveBadge(challenge) === 'elite' ? 'error' : nightwaveBadge(challenge) === 'daily' ? 'primary' : 'neutral'"
                  variant="soft"
                  size="sm"
                >
                  {{ t(`worldstate.nightwave.${nightwaveBadge(challenge)}`) }}
                </UBadge>
                <span class="text-xs text-muted">
                  {{ t('worldstate.nightwave.reputation', { value: challenge.reputation }) }}
                </span>
              </div>
            </div>
            <p class="mt-1.5 text-sm text-toned">{{ challenge.description }}</p>
            <p v-if="challenge.expiry" class="mt-1.5 text-xs text-muted">
              {{ remainingLabel(challenge.expiry) }}
            </p>
          </article>
        </div>
        <p v-else class="text-sm text-muted">{{ t('worldstate.nightwave.empty') }}</p>
      </UCard>

      <section class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.steelPath') }}</h2>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge v-if="data.steelPath" color="warning" variant="soft" size="sm">
                  {{ remainingLabel(data.steelPath.expiry) }}
                </UBadge>
                <TodoQuickAddButton :task="systemTaskBySource('steelPathIncursions')" />
              </div>
            </div>
          </template>
          <div v-if="data.steelPath" class="space-y-4">
            <div v-if="data.steelPath.currentReward" class="rounded-xl border border-default p-3.5">
              <div class="text-xs uppercase tracking-wide text-muted">
                {{ t('worldstate.steelPath.currentReward') }}
              </div>
              <div class="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                <span class="font-semibold text-highlighted">{{ data.steelPath.currentReward.name }}</span>
                <span class="text-sm text-muted">
                  {{ t('worldstate.steelPath.cost', { cost: data.steelPath.currentReward.cost }) }}
                </span>
              </div>
            </div>

            <div>
              <h3 class="text-sm font-medium text-highlighted">{{ t('worldstate.steelPath.incursions') }}</h3>
              <ul v-if="data.steelPath.incursions?.nodes.length" class="mt-2 grid gap-2 sm:grid-cols-2">
                <li
                  v-for="node in data.steelPath.incursions.nodes"
                  :key="node.nodeKey"
                  class="rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <div class="font-medium text-highlighted">{{ node.missionType }}</div>
                  <div class="text-xs text-muted">{{ node.nodeName }}</div>
                </li>
              </ul>
              <p v-else class="mt-2 text-sm text-muted">{{ t('worldstate.steelPath.emptyIncursions') }}</p>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <h3 class="text-sm font-medium text-highlighted">{{ t('worldstate.steelPath.rotation') }}</h3>
                <ul class="mt-2 space-y-1 text-sm text-toned">
                  <li v-for="reward in data.steelPath.rotation" :key="reward.name" class="flex justify-between gap-2">
                    <span>{{ reward.name }}</span>
                    <span class="text-xs text-muted">{{ reward.cost }}</span>
                  </li>
                </ul>
              </div>
              <div>
                <h3 class="text-sm font-medium text-highlighted">{{ t('worldstate.steelPath.evergreens') }}</h3>
                <ul class="mt-2 space-y-1 text-sm text-toned">
                  <li v-for="reward in data.steelPath.evergreens" :key="reward.name" class="flex justify-between gap-2">
                    <span>{{ reward.name }}</span>
                    <span class="text-xs text-muted">{{ reward.cost }}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.archimedea') }}</h2>
          </template>
          <div v-if="data.archimedea.length" class="space-y-4">
            <article
              v-for="entry in data.archimedea"
              :key="entry.id"
              class="rounded-xl border border-default p-4"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t(`worldstate.archimedea.${entry.typeId}`) }}
                </h3>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(entry.expiry) }}
                  </UBadge>
                  <TodoQuickAddButton :task="systemTaskBySource(`archimedea.${entry.typeId}`)" />
                </div>
              </div>
              <div class="mt-3 space-y-3">
                <div
                  v-for="(mission, index) in entry.missions"
                  :key="`${entry.id}-${index}`"
                  class="rounded-lg border border-default p-3 text-sm"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-medium text-highlighted">{{ mission.missionType }}</span>
                    <span class="text-xs text-muted">{{ mission.faction }}</span>
                  </div>
                  <div v-if="mission.deviation" class="mt-2 text-xs">
                    <span class="font-medium text-toned">
                      {{ t('worldstate.archimedea.deviation') }}:
                    </span>
                    <span class="text-highlighted">{{ mission.deviation.name }}</span>
                    <p class="mt-0.5 leading-5 text-muted">{{ mission.deviation.description }}</p>
                  </div>
                  <div v-if="mission.risks.length" class="mt-2 space-y-1.5">
                    <div class="text-xs font-medium text-toned">{{ t('worldstate.archimedea.risks') }}</div>
                    <div
                      v-for="risk in mission.risks"
                      :key="risk.key"
                      class="text-xs leading-5 text-muted"
                    >
                      <span class="text-highlighted">{{ risk.name }}</span>
                      <UBadge
                        v-if="risk.isHard"
                        color="error"
                        variant="soft"
                        size="xs"
                        class="ml-1 align-middle"
                      >
                        {{ t('worldstate.archimedea.hard') }}
                      </UBadge>
                      <span> — {{ risk.description }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
        </UCard>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.alerts') }}</h2>
          </template>
          <div v-if="data.alerts.length" class="space-y-3">
            <article v-for="alert in data.alerts" :key="alert.id" class="rounded-xl border border-default p-3.5">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="font-medium text-highlighted">{{ alert.description }}</div>
                  <div class="text-sm text-toned">{{ alert.missionType }} · {{ alert.node }}</div>
                </div>
                <UBadge color="warning" variant="soft" size="sm">
                  {{ remainingLabel(alert.expiry) }}
                </UBadge>
              </div>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <UBadge
                  v-for="item in alert.rewards.items"
                  :key="`${alert.id}-${item.name}`"
                  color="primary"
                  variant="soft"
                  size="sm"
                >
                  {{ rewardText(item.name, item.count) }}
                </UBadge>
                <UBadge v-if="alert.rewards.credits > 0" color="neutral" variant="soft" size="sm">
                  {{ t('worldstate.alerts.credits', { amount: alert.rewards.credits }) }}
                </UBadge>
              </div>
            </article>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.alerts.empty') }}</p>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.invasions') }}</h2>
          </template>
          <div v-if="data.invasions.length" class="space-y-3">
            <article v-for="invasion in data.invasions" :key="invasion.id" class="rounded-xl border border-default p-3.5">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="font-medium text-highlighted">{{ invasion.description }}</div>
                  <div class="text-sm text-toned">{{ invasion.node }}</div>
                </div>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ t('worldstate.invasions.progress', { value: Math.round(invasion.completion) }) }}
                </UBadge>
              </div>
              <div class="mt-2">
                <div class="h-2 overflow-hidden rounded-full bg-elevated">
                  <div
                    class="h-full rounded-full bg-primary"
                    :style="{ width: invasionProgress(invasion.completion) }"
                  />
                </div>
              </div>
              <div class="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <div class="text-muted">{{ t('worldstate.invasions.attacker') }} · {{ invasion.attacker.faction }}</div>
                  <div class="mt-0.5 flex flex-wrap gap-1 text-highlighted">
                    <span v-for="item in invasion.attacker.rewards.items" :key="`a-${item.name}`">
                      {{ rewardText(item.name, item.count) }}
                    </span>
                  </div>
                </div>
                <div>
                  <div class="text-muted">{{ t('worldstate.invasions.defender') }} · {{ invasion.defender.faction }}</div>
                  <div class="mt-0.5 flex flex-wrap gap-1 text-highlighted">
                    <span v-for="item in invasion.defender.rewards.items" :key="`d-${item.name}`">
                      {{ rewardText(item.name, item.count) }}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>
          <p v-else class="text-sm text-muted">{{ t('worldstate.invasions.empty') }}</p>
        </UCard>
      </section>

      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">{{ t('worldstate.sections.events') }}</h2>
        </template>
        <div v-if="data.events.length" class="space-y-3">
          <article v-for="event in data.events" :key="event.id" class="rounded-xl border border-default p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium text-highlighted">{{ event.description }}</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge v-if="event.expiry" color="warning" variant="soft" size="sm">
                  {{ remainingLabel(event.expiry) }}
                </UBadge>
                <TodoQuickAddButton
                  v-if="event.expiry"
                  :task="systemTaskBySource(`event.${event.id}`)"
                />
              </div>
            </div>
            <p v-if="event.node" class="mt-1 text-sm text-toned">{{ event.node }}</p>
          </article>
        </div>
        <p v-else class="text-sm text-muted">{{ t('worldstate.events.empty') }}</p>
      </UCard>
    </template>
  </div>
</template>
