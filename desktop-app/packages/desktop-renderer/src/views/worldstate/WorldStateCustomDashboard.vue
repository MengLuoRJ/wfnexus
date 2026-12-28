<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { NightwaveChallenge, VoidTrader, WorldStateDto } from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'
import { clampPercent, formatDuration, remainingMs } from '@/lib/worldstate'
import {
  CYCLE_KEYS,
  archimedeaFactions,
  cycleAccent,
  cycleImage,
  cycleProgress,
  factionIcon,
  syndicateIcon,
  formatLocalDateTime,
  type CycleKey,
} from '@/lib/worldstate-view'
import WorldStateFactionBadge from '@/components/WorldStateFactionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'

const props = withDefaults(
  defineProps<{ data: WorldStateDto; serverNow: number; showHeading?: boolean }>(),
  { showHeading: true },
)
const emit = defineEmits<{ open: [key: string] }>()

const { t, te } = useI18n()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const PANEL_KEYS = [
  'cycles',
  'sortie',
  'archonHunt',
  'arbitration',
  'bounties',
  'voidTrader',
  'darvo',
  'nightwave',
  'steelPath',
  'archimedea',
  'syndicates',
  'descendia',
  'clanWeekly',
  'sentient',
  'alerts',
  'invasions',
  'events',
  'operations',
  'conclave',
] as const
type PanelKey = (typeof PANEL_KEYS)[number]

const DEFAULT_PANELS: PanelKey[] = [
  'cycles',
  'sortie',
  'archonHunt',
  'arbitration',
  'bounties',
  'voidTrader',
  'nightwave',
  'clanWeekly',
]

const PANEL_STORAGE_KEY = 'wfnexus.worldstate.panels.v2'
const CYCLE_STORAGE_KEY = 'wfnexus.worldstate.cycles'

function storageKey(base: string): string {
  return `${base}.${preferences.realm}`
}

function parsePanels(parsed: unknown): PanelKey[] {
  if (!Array.isArray(parsed)) return [...DEFAULT_PANELS]
  const valid = parsed.filter(
    (entry): entry is PanelKey =>
      typeof entry === 'string' && (PANEL_KEYS as readonly string[]).includes(entry),
  )
  if (valid.length === 0 && parsed.length > 0) return [...DEFAULT_PANELS]
  return PANEL_KEYS.filter((key) => valid.includes(key))
}

function loadPanels(): PanelKey[] {
  try {
    const stored = localStorage.getItem(storageKey(PANEL_STORAGE_KEY))
    if (!stored) return [...DEFAULT_PANELS]
    return parsePanels(JSON.parse(stored))
  } catch {
    return [...DEFAULT_PANELS]
  }
}

function parseCycles(parsed: unknown): CycleKey[] {
  if (!Array.isArray(parsed)) return [...CYCLE_KEYS]
  const valid = parsed.filter(
    (entry): entry is CycleKey =>
      typeof entry === 'string' && (CYCLE_KEYS as readonly string[]).includes(entry),
  )
  if (valid.length === 0 && parsed.length > 0) return [...CYCLE_KEYS]
  return CYCLE_KEYS.filter((key) => valid.includes(key))
}

function loadCycles(): CycleKey[] {
  try {
    const stored = localStorage.getItem(storageKey(CYCLE_STORAGE_KEY))
    if (!stored) return [...CYCLE_KEYS]
    return parseCycles(JSON.parse(stored))
  } catch {
    return [...CYCLE_KEYS]
  }
}

const panelPickerOpen = ref(false)
const cyclePickerOpen = ref(false)
const selectedPanels = ref<PanelKey[]>(loadPanels())
const selectedCycles = ref<CycleKey[]>(loadCycles())

watch(
  selectedPanels,
  (value) => {
    try {
      localStorage.setItem(storageKey(PANEL_STORAGE_KEY), JSON.stringify(value))
    } catch {
      // Keep selection in memory when storage is unavailable.
    }
  },
  { deep: true },
)
watch(
  selectedCycles,
  (value) => {
    try {
      localStorage.setItem(storageKey(CYCLE_STORAGE_KEY), JSON.stringify(value))
    } catch {
      // Keep selection in memory when storage is unavailable.
    }
  },
  { deep: true },
)
watch(
  () => preferences.realm,
  () => {
    selectedPanels.value = loadPanels()
    selectedCycles.value = loadCycles()
  },
)

const panelOptions = computed(() =>
  PANEL_KEYS.map((key) => ({ key, label: t(`worldstate.panels.items.${key}`) })),
)
const orderedSelectedPanels = computed<PanelKey[]>(() =>
  PANEL_KEYS.filter((key) => selectedPanels.value.includes(key)),
)

function togglePanel(key: PanelKey) {
  if (selectedPanels.value.includes(key)) {
    selectedPanels.value = selectedPanels.value.filter((entry) => entry !== key)
    return
  }
  selectedPanels.value = PANEL_KEYS.filter(
    (entry) => entry === key || selectedPanels.value.includes(entry),
  )
}
function resetPanels() {
  selectedPanels.value = [...DEFAULT_PANELS]
}
function togglePanelPicker() {
  panelPickerOpen.value = !panelPickerOpen.value
}

defineExpose({ selectedPanels, panelPickerOpen, resetPanels, togglePanelPicker })
function toggleCycle(key: CycleKey) {
  if (selectedCycles.value.includes(key)) {
    selectedCycles.value = selectedCycles.value.filter((entry) => entry !== key)
    return
  }
  selectedCycles.value = CYCLE_KEYS.filter(
    (entry) => entry === key || selectedCycles.value.includes(entry),
  )
}
function resetCycles() {
  selectedCycles.value = [...CYCLE_KEYS]
}

const basicCycles = computed(() =>
  [
    { key: 'earth' as const, cycle: props.data.cycles.earth },
    { key: 'cetus' as const, cycle: props.data.cycles.cetus },
    { key: 'vallis' as const, cycle: props.data.cycles.vallis },
    { key: 'cambion' as const, cycle: props.data.cycles.cambion },
    { key: 'zariman' as const, cycle: props.data.cycles.zariman },
  ].filter((entry) => selectedCycles.value.includes(entry.key)),
)
const duviriSelected = computed(() => selectedCycles.value.includes('duviri'))

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

function remainingLabel(expiry: string | null | undefined): string {
  const remaining = remainingMs(expiry, props.serverNow)
  if (remaining === null) return t('worldstate.notAvailable')
  if (remaining <= 0) return t('worldstate.ended')
  return t('worldstate.remaining', { time: formatDuration(remaining, durationUnits.value) })
}

function cycleStateLabel(state: string): string {
  const key = `worldstate.cycles.states.${state}`
  return te(key) ? t(key) : state
}

function cycleStateOf(cycle: { state: string; stateKey: string }): string {
  return cycle.state || cycle.stateKey
}

function factionDisplay(faction: string | null | undefined, fallback?: string | null): string {
  const value = faction?.trim() ?? ''
  if (!value || /^[A-Z0-9_]+$/.test(value))
    return fallback?.trim() || value || t('worldstate.notAvailable')
  return value
}

function factionBadgeLabel(...values: (string | null | undefined)[]): string {
  const text = values.filter(Boolean).join(' ').toLowerCase()
  const rules: Array<[RegExp, string]> = [
    [/crossfire|双方/, 'crossfire'],
    [/grineer|克隆尼/, 'grineer'],
    [/corpus|科普斯/, 'corpus'],
    [/infestation|infested|感染体|异变体/, 'infested'],
    [/narmer|合一众/, 'narmer'],
    [/corrupted|堕落者/, 'corrupted'],
    [/orokin|奥罗金/, 'orokin'],
    [/murmur|低语|man in the wall|墙中人/, 'murmur'],
    [/scaldra|炽蛇军/, 'scaldra'],
    [/techrot|科腐者/, 'techrot'],
    [/forax|fornax|终绽|熔城/, 'forax'],
    [/sentient|tau|灵煞/, 'sentient'],
  ]
  for (const [pattern, key] of rules) {
    if (!pattern.test(text)) continue
    const i18nKey = `worldstate.factions.${key}`
    return te(i18nKey) ? t(i18nKey) : key
  }
  return factionDisplay(values[0], values[1])
}

function traderStatus(trader: VoidTrader): string {
  return trader.active ? t('worldstate.voidTrader.active') : t('worldstate.voidTrader.upcoming')
}

function nightwaveBadge(challenge: NightwaveChallenge): 'elite' | 'permanent' | 'daily' | 'weekly' {
  if (challenge.isElite) return 'elite'
  if (challenge.isPermanent) return 'permanent'
  if (challenge.isDaily) return 'daily'
  return 'weekly'
}

const nightwaveCounts = computed(() => {
  const challenges = props.data.nightwave?.activeChallenges ?? []
  return {
    daily: challenges.filter((entry) => nightwaveBadge(entry) === 'daily').length,
    weekly: challenges.filter((entry) => nightwaveBadge(entry) === 'weekly').length,
    elite: challenges.filter((entry) => nightwaveBadge(entry) === 'elite').length,
  }
})

const darvoSoldPercent = computed(() => {
  const deal = props.data.darvo
  if (!deal || deal.total <= 0) return 0
  return clampPercent((deal.sold / deal.total) * 100)
})

function clanWeekHeading(week: number | null, index: number): string {
  if (index === 0) return t('worldstate.clanWeekly.currentWeek')
  if (index === 1) return t('worldstate.clanWeekly.nextWeek')
  return week === null
    ? t('worldstate.notAvailable')
    : t('worldstate.clanWeekly.weekNumber', { week })
}

function descendiaTypeLabel(typeKey: string, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim()
  const key = `worldstate.descendia.types.${typeKey}`
  if (te(key)) return t(key)
  return typeKey
}

function alertCount(): number {
  return props.data.alerts.length
}
</script>

<template>
  <div class="min-w-0 space-y-4 px-0.5 pt-0.5">
    <div v-if="showHeading" class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-lg font-bold tracking-tight text-highlighted">
          {{ t('worldstate.nav.custom') }}
        </h2>
        <p class="mt-1 text-sm text-muted">{{ t('worldstate.desc.custom') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UBadge color="neutral" variant="soft" size="sm">
          {{ t('worldstate.panels.selected', { count: selectedPanels.length }) }}
        </UBadge>
        <UButton
          v-if="selectedPanels.length"
          variant="ghost"
          color="neutral"
          size="sm"
          @click="resetPanels">
          {{ t('worldstate.panels.reset') }}
        </UButton>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          :aria-expanded="panelPickerOpen"
          @click="togglePanelPicker">
          {{ panelPickerOpen ? t('worldstate.panels.collapse') : t('worldstate.panels.toggle') }}
        </UButton>
      </div>
    </div>

    <UCard v-if="panelPickerOpen" class="border-default/70 bg-elevated/20">
      <template #header>
        <div>
          <h3 class="font-semibold text-highlighted">{{ t('worldstate.panels.title') }}</h3>
          <p class="mt-0.5 text-xs leading-5 text-muted">{{ t('worldstate.panels.hint') }}</p>
        </div>
      </template>
      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <button
          v-for="panel in panelOptions"
          :key="panel.key"
          type="button"
          class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-all"
          :class="
            selectedPanels.includes(panel.key)
              ? 'border-primary/40 bg-primary/10 text-primary shadow-sm'
              : 'border-default/80 bg-default/40 text-toned hover:border-primary/30 hover:bg-elevated'
          "
          :aria-pressed="selectedPanels.includes(panel.key)"
          @click="togglePanel(panel.key)">
          <span class="truncate">{{ panel.label }}</span>
          <span
            class="flex size-4 shrink-0 items-center justify-center rounded-md border text-[10px] leading-none"
            :class="
              selectedPanels.includes(panel.key)
                ? 'border-primary bg-primary text-inverted'
                : 'border-default'
            "
            aria-hidden="true">
            {{ selectedPanels.includes(panel.key) ? '✓' : '' }}
          </span>
        </button>
      </div>
    </UCard>

    <div v-if="orderedSelectedPanels.length" class="columns-1 gap-4 xl:columns-2">
      <template v-for="panel in orderedSelectedPanels" :key="panel">
        <div
          class="mb-4 break-inside-avoid"
          :class="panel === 'cycles' ? 'xl:[column-span:all]' : ''">
          <UCard v-if="panel === 'cycles'" class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.cycles') }}
                </h3>
                <div class="flex items-center gap-1.5">
                  <UButton
                    variant="ghost"
                    color="neutral"
                    size="sm"
                    class="px-2"
                    :aria-expanded="cyclePickerOpen"
                    @click="cyclePickerOpen = !cyclePickerOpen">
                    {{
                      cyclePickerOpen
                        ? t('worldstate.cycles.collapse')
                        : t('worldstate.cycles.customize')
                    }}
                  </UButton>
                  <UButton
                    variant="link"
                    color="primary"
                    size="sm"
                    class="px-0"
                    @click="emit('open', 'cycles')">
                    {{ t('worldstate.panels.viewDetail') }}
                  </UButton>
                </div>
              </div>
            </template>
            <div
              v-if="cyclePickerOpen"
              class="mb-4 rounded-xl border border-default/70 bg-default/40 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs leading-5 text-muted">{{ t('worldstate.cycles.pickerHint') }}</p>
                <button
                  type="button"
                  class="text-xs font-medium text-primary hover:underline"
                  @click="resetCycles">
                  {{ t('worldstate.cycles.reset') }}
                </button>
              </div>
              <div class="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  v-for="key in CYCLE_KEYS"
                  :key="key"
                  type="button"
                  class="rounded-full border px-2.5 py-1 text-xs transition-colors"
                  :class="
                    selectedCycles.includes(key)
                      ? 'border-primary/40 bg-primary/12 text-primary'
                      : 'border-default bg-elevated/40 text-muted hover:text-default'
                  "
                  :aria-pressed="selectedCycles.includes(key)"
                  @click="toggleCycle(key)">
                  {{ t(`worldstate.cycles.${key}`) }}
                </button>
              </div>
            </div>
            <p v-if="!selectedCycles.length" class="text-sm text-muted">
              {{ t('worldstate.cycles.empty') }}
            </p>
            <div v-else class="space-y-3">
              <div
                v-if="basicCycles.length"
                class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <article
                  v-for="item in basicCycles"
                  :key="item.key"
                  class="overflow-hidden rounded-2xl border bg-default"
                  :style="{
                    borderColor: `${cycleAccent(cycleStateOf(item.cycle)).color}55`,
                    background: `radial-gradient(120% 90% at 100% 0%, ${cycleAccent(cycleStateOf(item.cycle)).color}1c 0%, transparent 55%)`,
                  }">
                  <div class="relative h-24 overflow-hidden">
                    <img :src="cycleImage(item.key)" alt="" class="size-full object-cover" />
                    <div
                      class="pointer-events-none absolute inset-0"
                      style="
                        background: linear-gradient(
                          180deg,
                          rgba(0, 0, 0, 0.05) 0%,
                          rgba(8, 10, 14, 0.78) 100%
                        );
                      " />
                    <h4
                      class="absolute bottom-2 left-3 text-sm font-semibold text-white drop-shadow">
                      {{ t(`worldstate.cycles.${item.key}`) }}
                    </h4>
                  </div>
                  <div class="p-3">
                    <div class="flex flex-nowrap items-center justify-between gap-1.5">
                      <span
                        class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none"
                        :style="{
                          backgroundColor: `${cycleAccent(cycleStateOf(item.cycle)).color}22`,
                          color: cycleAccent(cycleStateOf(item.cycle)).color,
                        }">
                        <img
                          v-if="cycleAccent(cycleStateOf(item.cycle)).image"
                          :src="cycleAccent(cycleStateOf(item.cycle)).image"
                          alt=""
                          class="size-3 shrink-0 object-contain" />
                        <UIcon
                          v-else-if="cycleAccent(cycleStateOf(item.cycle)).icon"
                          :name="cycleAccent(cycleStateOf(item.cycle)).icon || ''"
                          class="size-3 shrink-0" />
                        {{ cycleStateLabel(cycleStateOf(item.cycle)) }}
                      </span>
                      <span
                        class="shrink-0 whitespace-nowrap text-[10px] tabular-nums leading-none text-muted">
                        {{ remainingLabel(item.cycle.expiry) }}
                      </span>
                    </div>
                    <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                      <div
                        class="h-full rounded-full"
                        :style="{
                          width: `${cycleProgress(item.cycle, serverNow)}%`,
                          backgroundColor: cycleAccent(cycleStateOf(item.cycle)).color,
                        }" />
                    </div>
                  </div>
                </article>
              </div>
              <article
                v-if="duviriSelected"
                class="rounded-2xl border border-default bg-elevated/10 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h4 class="font-semibold text-highlighted">
                    {{ t('worldstate.cycles.duviri') }}
                  </h4>
                  <div class="flex items-center gap-2 text-xs text-muted">
                    {{ cycleStateLabel(cycleStateOf(data.cycles.duviri)) }} ·
                    <span class="tabular-nums">
                      {{ remainingLabel(data.cycles.duviri.expiry) }}
                    </span>
                  </div>
                </div>
                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  <div
                    v-for="choice in data.cycles.duviri.choices"
                    :key="choice.categoryKey"
                    class="rounded-lg border border-default p-2.5">
                    <div class="text-[10px] uppercase tracking-wide text-muted">
                      {{
                        choice.categoryKey === 'EXC_NORMAL'
                          ? t('worldstate.cycles.normal')
                          : t('worldstate.cycles.hard')
                      }}
                    </div>
                    <div class="mt-1 text-xs text-toned">{{ choice.choices.join(' · ') }}</div>
                  </div>
                </div>
              </article>
            </div>
          </UCard>

          <UCard v-else-if="panel === 'sortie'" class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.sortie') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'sortie')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.sortie" class="space-y-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-medium text-highlighted">
                  {{ data.sortie.boss || t('worldstate.notAvailable') }}
                </span>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ remainingLabel(data.sortie.expiry) }}
                </UBadge>
              </div>
              <ul class="space-y-1.5">
                <li
                  v-for="(mission, index) in data.sortie.missions.slice(0, 3)"
                  :key="`${mission.nodeKey}-${index}`"
                  class="flex items-center justify-between gap-2 rounded-lg border border-default px-2.5 py-1.5 text-xs">
                  <span class="truncate text-toned">
                    {{ mission.missionType }} · {{ mission.node }}
                  </span>
                  <span class="shrink-0 text-muted">{{ mission.modifier }}</span>
                </li>
              </ul>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'archonHunt'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.archonHunt') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'archonHunt')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.archonHunt" class="space-y-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-medium text-highlighted">{{ data.archonHunt.boss }}</span>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ remainingLabel(data.archonHunt.expiry) }}
                </UBadge>
              </div>
              <ul class="space-y-1.5">
                <li
                  v-for="(mission, index) in data.archonHunt.missions"
                  :key="`${mission.nodeKey}-${index}`"
                  class="rounded-lg border border-default px-2.5 py-1.5 text-xs text-toned">
                  {{ mission.missionType }} · {{ mission.node }}
                </li>
              </ul>
              <div v-if="data.archonHunt.archonShard" class="text-xs text-muted">
                {{ data.archonHunt.archonShard.name }} ·
                {{ Math.round(data.archonHunt.archonShard.tauforgedChance) }}% Tauforged
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'arbitration'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.arbitration') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'arbitration')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.arbitration" class="space-y-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-medium text-highlighted">
                  {{ data.arbitration.missionType }} · {{ data.arbitration.node }}
                </span>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ remainingLabel(data.arbitration.expiry) }}
                </UBadge>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <UBadge
                  v-for="entry in data.arbitrationSchedule.slice(0, 5)"
                  :key="`${entry.nodeKey}-${entry.activation}`"
                  size="sm"
                  :color="entry.active ? 'success' : 'neutral'"
                  variant="soft">
                  {{ entry.missionType }}
                </UBadge>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'bounties'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.bounties') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'bounty:cetus')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.bounties.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="group in data.bounties"
                :key="group.hubId"
                type="button"
                class="rounded-full border border-default px-2.5 py-1 text-xs text-toned transition-colors hover:border-primary/40 hover:text-primary"
                @click="emit('open', `bounty:${group.hubId}`)">
                {{ t(`worldstate.bounty.hubs.${group.hubId}`) }} · {{ group.jobs.length }}
              </button>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'voidTrader'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.voidTrader') }}
                </h3>
                <div class="flex items-center gap-1.5">
                  <UBadge
                    v-if="data.voidTrader"
                    :color="data.voidTrader.active ? 'success' : 'neutral'"
                    variant="soft"
                    size="sm">
                    {{ traderStatus(data.voidTrader) }}
                  </UBadge>
                  <UButton
                    variant="link"
                    color="primary"
                    size="sm"
                    class="px-0"
                    @click="emit('open', 'voidTrader')">
                    {{ t('worldstate.panels.viewDetail') }}
                  </UButton>
                </div>
              </div>
            </template>
            <div v-if="data.voidTrader" class="space-y-2 text-sm">
              <div class="font-semibold text-highlighted">{{ data.voidTrader.character }}</div>
              <p class="text-toned">{{ data.voidTrader.location }}</p>
              <dl class="grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt class="text-muted">{{ t('worldstate.voidTrader.arrival') }}</dt>
                  <dd class="mt-0.5 text-highlighted">
                    {{ formatLocalDateTime(data.voidTrader.activation, lang) }}
                  </dd>
                </div>
                <div>
                  <dt class="text-muted">{{ t('worldstate.voidTrader.departure') }}</dt>
                  <dd class="mt-0.5 text-highlighted">
                    {{ formatLocalDateTime(data.voidTrader.expiry, lang) }}
                  </dd>
                </div>
              </dl>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard v-else-if="panel === 'darvo'" class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.darvo') }}
                </h3>
                <div class="flex items-center gap-1.5">
                  <UBadge v-if="data.darvo" color="success" variant="soft" size="sm">
                    {{ t('worldstate.darvo.discount', { discount: data.darvo.discount }) }}
                  </UBadge>
                  <UButton
                    variant="link"
                    color="primary"
                    size="sm"
                    class="px-0"
                    @click="emit('open', 'darvo')">
                    {{ t('worldstate.panels.viewDetail') }}
                  </UButton>
                </div>
              </div>
            </template>
            <div v-if="data.darvo" class="space-y-3 text-sm">
              <div class="flex flex-wrap items-baseline gap-3">
                <span class="font-semibold text-highlighted">{{ data.darvo.item }}</span>
                <span class="inline-flex items-center gap-1 text-muted">
                  <img
                    src="/worldstate/rewards/platinum.webp"
                    alt=""
                    class="size-4 object-contain" />
                  <span class="line-through">
                    {{ t('worldstate.darvo.originalPrice', { price: data.darvo.originalPrice }) }}
                  </span>
                </span>
                <span class="inline-flex items-center gap-1 font-medium text-success">
                  <img
                    src="/worldstate/rewards/platinum.webp"
                    alt=""
                    class="size-4 object-contain" />
                  {{ t('worldstate.darvo.salePrice', { price: data.darvo.salePrice }) }}
                </span>
              </div>
              <div>
                <div class="h-2 overflow-hidden rounded-full bg-elevated">
                  <div
                    class="h-full rounded-full bg-primary"
                    :style="{ width: `${darvoSoldPercent}%` }" />
                </div>
                <div class="mt-1 flex justify-between text-xs text-muted">
                  <span>
                    {{
                      t('worldstate.darvo.sold', { sold: data.darvo.sold, total: data.darvo.total })
                    }}
                  </span>
                  <span>
                    {{ t('worldstate.darvo.remaining', { remaining: data.darvo.remaining }) }}
                  </span>
                </div>
              </div>
              <p class="text-xs text-muted">{{ remainingLabel(data.darvo.expiry) }}</p>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'nightwave'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.panels.items.nightwave') }}
                  </h3>
                  <UBadge v-if="data.nightwave?.season" color="secondary" variant="soft" size="sm">
                    {{ t('worldstate.nightwave.season', { season: data.nightwave.season }) }}
                  </UBadge>
                </div>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'nightwave')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.nightwave && data.nightwave.activeChallenges.length" class="space-y-2">
              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{{ t('worldstate.nightwave.daily') }}: {{ nightwaveCounts.daily }}</span>
                <span>·</span>
                <span>{{ t('worldstate.nightwave.weekly') }}: {{ nightwaveCounts.weekly }}</span>
                <span>·</span>
                <span>{{ t('worldstate.nightwave.elite') }}: {{ nightwaveCounts.elite }}</span>
              </div>
              <ul class="space-y-1.5">
                <li
                  v-for="challenge in data.nightwave.activeChallenges.slice(0, 4)"
                  :key="challenge.id"
                  class="flex items-start justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm">
                  <span class="min-w-0 truncate text-toned">{{ challenge.title }}</span>
                  <span class="shrink-0 text-xs text-muted">
                    {{ t('worldstate.nightwave.reputation', { value: challenge.reputation }) }}
                  </span>
                </li>
              </ul>
              <p v-if="data.nightwave.activeChallenges.length > 4" class="text-xs text-muted">
                +{{ data.nightwave.activeChallenges.length - 4 }}
              </p>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.nightwave.empty') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'steelPath'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.steelPath') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'steelPath')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.steelPath" class="space-y-3 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-medium text-highlighted">
                  {{ data.steelPath.currentReward?.name || t('worldstate.notAvailable') }}
                </span>
                <UBadge color="warning" variant="soft" size="sm">
                  {{ remainingLabel(data.steelPath.expiry) }}
                </UBadge>
              </div>
              <div v-if="data.steelPath.incursions?.nodes.length">
                <div class="text-xs text-muted">{{ t('worldstate.steelPath.incursions') }}</div>
                <ul class="mt-1.5 flex flex-wrap gap-1.5">
                  <li
                    v-for="node in data.steelPath.incursions.nodes"
                    :key="node.nodeKey"
                    class="rounded-md border border-default px-2 py-1 text-xs text-toned">
                    {{ node.missionType }} · {{ node.nodeName }}
                  </li>
                </ul>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'archimedea'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.archimedea') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'archimedea:deep')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.archimedea.length" class="space-y-2">
              <div
                v-for="entry in data.archimedea"
                :key="entry.id"
                class="rounded-lg border border-default p-3 text-sm">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-medium text-highlighted">
                    {{ t(`worldstate.archimedea.${entry.typeId}`) }}
                  </span>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(entry.expiry) }}
                  </UBadge>
                </div>
                <p class="mt-1 text-xs text-muted">
                  {{ entry.missions.map((mission) => mission.missionType).join(' · ') }}
                </p>
                <div
                  v-if="archimedeaFactions(entry.missions).length"
                  class="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <WorldStateFactionBadge
                    v-for="faction in archimedeaFactions(entry.missions)"
                    :key="faction.factionKey || faction.faction"
                    :icon="factionIcon(faction.faction, faction.factionKey)"
                    :label="factionBadgeLabel(faction.faction, faction.factionKey)" />
                </div>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'syndicates'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.syndicates') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'syndicates')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.syndicates.length" class="grid gap-2 sm:grid-cols-2">
              <div
                v-for="mission in data.syndicates"
                :key="mission.id"
                class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm">
                <WorldStateFactionBadge
                  :icon="syndicateIcon(mission.syndicateKey, mission.syndicate)"
                  :label="mission.syndicate" />
                <span class="shrink-0 text-xs text-muted">{{ mission.nodes.length }}</span>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.syndicates.empty') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'descendia'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.descendia') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'descendia')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.descendia" class="space-y-3">
              <div class="flex flex-wrap gap-1.5">
                <UBadge
                  v-for="challenge in data.descendia.challenges.slice(0, 6)"
                  :key="challenge.index"
                  color="neutral"
                  variant="soft"
                  size="sm">
                  {{ challenge.index }} ·
                  {{ descendiaTypeLabel(challenge.typeKey, challenge.type) }}
                </UBadge>
                <UBadge
                  v-if="data.descendia.challenges.length > 6"
                  color="primary"
                  variant="soft"
                  size="sm">
                  +{{ data.descendia.challenges.length - 6 }}
                </UBadge>
              </div>
              <p class="text-xs text-muted">
                {{ t('worldstate.descendia.floors') }} · {{ data.descendia.challenges.length }}
              </p>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.descendia.empty') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'clanWeekly'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.clanWeekly') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'clanWeekly')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.clanWeekly.weeks.length" class="grid gap-2 sm:grid-cols-2">
              <div
                v-for="(week, weekIndex) in data.clanWeekly.weeks.slice(0, 2)"
                :key="`${week.week ?? 'week'}-${weekIndex}`"
                class="rounded-lg border border-default p-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-muted">
                    {{ clanWeekHeading(week.week, weekIndex) }}
                  </span>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('worldstate.clanWeekly.weekNumber', { week: week.week ?? '—' }) }}
                  </UBadge>
                </div>
                <div class="mt-1 text-sm font-semibold text-highlighted">
                  {{ week.bonusRegion }}
                </div>
                <div class="mt-1 text-xs text-muted">
                  {{ t('worldstate.clanWeekly.bonusRegion') }}
                </div>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.clanWeekly.empty') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'sentient'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.sentient') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'sentient')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.sentientOutpost" class="space-y-2 text-sm">
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-highlighted">{{ data.sentientOutpost.node }}</span>
                <UBadge
                  :color="data.sentientOutpost.active ? 'success' : 'neutral'"
                  variant="soft"
                  size="sm">
                  {{
                    data.sentientOutpost.active
                      ? t('worldstate.voidTrader.active')
                      : t('home.notActive')
                  }}
                </UBadge>
              </div>
              <p class="text-xs text-muted">
                {{ data.sentientOutpost.faction }} · {{ data.sentientOutpost.missionType }}
              </p>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
          </UCard>

          <UCard v-else-if="panel === 'alerts'" class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.alerts') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'alertsInvasions')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <p v-if="!alertCount()" class="text-sm text-muted">
              {{ t('worldstate.alerts.empty') }}
            </p>
            <ul v-else class="space-y-1.5">
              <li
                v-for="alert in data.alerts.slice(0, 3)"
                :key="alert.id"
                class="flex items-center justify-between gap-2 rounded-lg border border-default px-2.5 py-1.5 text-sm">
                <span class="min-w-0 truncate text-toned">{{ alert.description }}</span>
                <span class="shrink-0 text-xs text-muted">{{ remainingLabel(alert.expiry) }}</span>
              </li>
            </ul>
          </UCard>

          <UCard
            v-else-if="panel === 'invasions'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.invasions') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'alertsInvasions')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <p v-if="!data.invasions.length" class="text-sm text-muted">
              {{ t('worldstate.invasions.empty') }}
            </p>
            <ul v-else class="space-y-1.5">
              <li
                v-for="invasion in data.invasions.slice(0, 3)"
                :key="invasion.id"
                class="flex items-center justify-between gap-2 rounded-lg border border-default px-2.5 py-1.5 text-sm">
                <span class="min-w-0 truncate text-toned">{{ invasion.node }}</span>
                <span class="shrink-0 text-xs text-muted">
                  {{ clampPercent(invasion.completion) }}%
                </span>
              </li>
            </ul>
          </UCard>

          <UCard v-else-if="panel === 'events'" class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.events') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'events')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <p v-if="!data.events.length && !data.globalUpgrades.length" class="text-sm text-muted">
              {{ t('worldstate.events.empty') }}
            </p>
            <ul v-else class="space-y-1.5 text-sm">
              <li
                v-for="event in data.events.slice(0, 3)"
                :key="event.id"
                class="flex items-center justify-between gap-2 rounded-lg border border-default px-2.5 py-1.5">
                <span class="min-w-0 truncate text-toned">{{ event.description }}</span>
                <span class="shrink-0 text-xs text-muted">{{ remainingLabel(event.expiry) }}</span>
              </li>
              <li
                v-for="upgrade in data.globalUpgrades.slice(0, 3)"
                :key="upgrade.id"
                class="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs text-toned">
                {{ upgrade.upgrade }} {{ upgrade.operationSymbol }}{{ upgrade.value }}
              </li>
            </ul>
          </UCard>

          <UCard
            v-else-if="panel === 'operations'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.operations') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'operations')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <div v-if="data.constructionProjects.length" class="space-y-1.5 text-sm">
              <div
                v-for="project in data.constructionProjects.slice(0, 2)"
                :key="project.id"
                class="rounded-lg border border-default px-2.5 py-1.5">
                <div class="font-medium text-highlighted">
                  {{ project.name }} · {{ project.node }}
                </div>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ t('worldstate.operations.empty') }}</p>
          </UCard>

          <UCard
            v-else-if="panel === 'conclave'"
            class="border-default/70 bg-elevated/15 shadow-sm">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-highlighted">
                  {{ t('worldstate.panels.items.conclave') }}
                </h3>
                <UButton
                  variant="link"
                  color="primary"
                  size="sm"
                  class="px-0"
                  @click="emit('open', 'conclave')">
                  {{ t('worldstate.panels.viewDetail') }}
                </UButton>
              </div>
            </template>
            <p v-if="!data.conclaveChallenges.length" class="text-sm text-muted">
              {{ t('worldstate.conclave.empty') }}
            </p>
            <ul v-else class="space-y-1.5">
              <li
                v-for="challenge in data.conclaveChallenges.slice(0, 3)"
                :key="challenge.id"
                class="rounded-lg border border-default px-2.5 py-1.5 text-sm">
                <div class="font-medium text-highlighted">{{ challenge.title }}</div>
                <div class="mt-0.5 text-xs text-muted">{{ challenge.description }}</div>
              </li>
            </ul>
          </UCard>
        </div>
      </template>
    </div>
    <EmptyState v-else icon="i-tabler-layout-dashboard" :title="t('worldstate.panels.empty')" />
  </div>
</template>
