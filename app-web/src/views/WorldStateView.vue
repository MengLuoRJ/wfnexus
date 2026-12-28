<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchWorldState,
  toWorldStateLang,
  type ArbitrationScheduleEntry,
  type BountyGroup,
  type BountyHubId,
  type BountyJob,
  type CalendarEvent,
  type CalendarSeason,
  type Cycle,
  type DescendiaChallenge,
  type FlashSale,
  type Invasion,
  type NightwaveChallenge,
  type RotatingShop,
  type VoidTrader,
  type WorldEvent,
} from '@/api/worldstate'
import TodoQuickAddButton from '@/components/TodoQuickAddButton.vue'
import DamageTypeIcon from '@/components/DamageTypeIcon.vue'
import WorldStateFactionBadge from '@/components/WorldStateFactionBadge.vue'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'
import WorldStateRewardTable from '@/components/WorldStateRewardTable.vue'
import WorldStateSteelPathShop from '@/components/WorldStateSteelPathShop.vue'
import WorldStateTraderInventory from '@/components/WorldStateTraderInventory.vue'
import AcrithisShopPanel from '@/components/AcrithisShopPanel.vue'
import InvigorationView from '@/views/InvigorationView.vue'
import { buildSystemTasks, type SystemTask } from '@/lib/todos'
import { readRealmScopedItem, realmStorageKey } from '@/lib/realm-storage'
import type { AppRealm } from '@/lib/locale'
import { clampPercent, clanWeeklyRewardPercents, computeClockOffset, factionColor, formatDuration, remainingMs, resolveCalendarDate, splitInvasionProgress } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

const SHOW_STALE_NOTICE = false

const BOUNTY_HUB_ORDER: BountyHubId[] = [
  'cetus',
  'solaris',
  'entrati',
  'zariman',
  'entratiLab',
  'hex',
  'fornaxCasino',
  'fornaxDocks',
  'fornaxJunkyard',
]

const CUSTOM_PANEL_STORAGE_KEY = 'wfnexus.worldstate.panels.v2'
const LEGACY_PANEL_STORAGE_KEY = 'wfnexus.worldstate.panels'
const CUSTOM_CYCLE_STORAGE_KEY = 'wfnexus.worldstate.cycles'
const CYCLE_KEYS = ['earth', 'cetus', 'vallis', 'cambion', 'zariman', 'duviri'] as const
type CycleKey = (typeof CYCLE_KEYS)[number]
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

type ViewKey =
  | 'custom'
  | 'cycles'
  | 'sortie'
  | 'syndicates'
  | 'archonHunt'
  | 'archimedea:deep'
  | 'archimedea:temporal'
  | 'descendia'
  | 'clanWeekly'
  | 'steelPath'
  | 'nightwave'
  | 'voidTrader'
  | 'vaultTrader'
  | 'flashSales'
  | 'ergoGlast'
  | 'eleanor'
  | 'teshinShop'
  | 'acrithisShop'
  | 'darvo'
  | 'arbitration'
  | 'sentient'
  | 'alertsInvasions'
  | 'events'
  | 'operations'
  | 'conclave'
  | 'calendar'
  | 'invigoration'
  | `bounty:${BountyHubId}`

interface NavItem {
  key: ViewKey
  label: string
}

interface NavGroup {
  key: string
  label: string | null
  items: NavItem[]
}

const { t, te, locale } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)
const colon = computed(() => (locale.value.startsWith('zh') ? '：' : ':'))

useHead({ title: computed(() => t('meta.worldStateTitle')) })

const { data, isPending, isError, isFetching, refetch, dataUpdatedAt } = useQuery({
  queryKey: computed(() => ['worldstate', preferences.realm, 'pc', apiLang.value]),
  queryFn: () => fetchWorldState(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const tick = ref(Date.now())
const workspaceRef = ref<HTMLElement | null>(null)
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

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatUtcClock(ms: number): string {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())} UTC`
}

function formatUtcDateTime(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('worldstate.notAvailable')
  const currentYear = new Date(serverNow.value).getUTCFullYear()
  const datePart =
    date.getUTCFullYear() === currentYear
      ? `${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
      : `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
  return `${datePart} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())} UTC`
}

const utcNowLabel = computed(() => formatUtcClock(serverNow.value))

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

function formatClanWeeklyCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(locale.value).format(value)
}

function clanWeekHeading(week: number | null, index: number): string {
  if (index === 0) return t('worldstate.clanWeekly.currentWeek')
  if (index === 1) return t('worldstate.clanWeekly.nextWeek')
  return week === null
    ? t('worldstate.notAvailable')
    : t('worldstate.clanWeekly.weekNumber', { week })
}

function clanWeeklyPercent(
  rewards: ReadonlyArray<{ pointsRequired: number | null }>,
  index: number,
): number | null {
  return clanWeeklyRewardPercents(rewards)[index] ?? null
}

function cycleImage(key: CycleKey): string {
  return `/worldstate/cycles/${key}.webp`
}

const CYCLE_ACCENTS: Record<string, { color: string; icon?: string; image?: string }> = {
  day: { color: '#f6b64a', icon: 'i-tabler-sun' },
  night: { color: '#8da9ff', icon: 'i-tabler-moon' },
  warm: { color: '#ff9b54', icon: 'i-tabler-flame' },
  cold: { color: '#6fd3f2', icon: 'i-tabler-snowflake' },
  fass: { color: '#c39bff', image: '/worldstate/cycles/fass.webp' },
  vome: { color: '#6ddc9c', image: '/worldstate/cycles/vome.webp' },
  corpus: { color: '#5fa8ff', image: '/worldstate/cycles/corpus.webp' },
  grineer: { color: '#e26d6d', image: '/worldstate/cycles/grineer.webp' },
  sorrow: { color: '#a6b0d0' },
  fear: { color: '#b28cff' },
  joy: { color: '#f6c85f' },
  anger: { color: '#f07a5f' },
  envy: { color: '#6bd6a8' },
}

function cycleAccent(state: string): { color: string; icon?: string; image?: string } {
  return CYCLE_ACCENTS[state] ?? { color: '#a1a1aa' }
}

function cycleProgress(cycle: Cycle): number {
  const start = Date.parse(cycle.activation)
  const end = Date.parse(cycle.expiry)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return clampPercent(((serverNow.value - start) / (end - start)) * 100)
}

function matchFaction(...values: (string | null | undefined)[]): string | null {
  const text = values.filter(Boolean).join(' ').toLowerCase()
  if (/crossfire|双方/.test(text)) return 'crossfire'
  if (/grineer|克隆尼/.test(text)) return 'grineer'
  if (/corpus|科普斯/.test(text)) return 'corpus'
  if (/infestation|infested|感染体|异变体/.test(text)) return 'infested'
  if (/narmer|合一众/.test(text)) return 'narmer'
  if (/corrupted|堕落者/.test(text)) return 'corrupted'
  if (/orokin|奥罗金/.test(text)) return 'orokin'
  if (/murmur|低语|man in the wall|墙中人/.test(text)) return 'murmur'
  if (/scaldra|炽蛇军/.test(text)) return 'scaldra'
  if (/techrot|科腐者/.test(text)) return 'techrot'
  if (/forax|fornax|终绽|熔城/.test(text)) return 'forax'
  if (/sentient|tau|灵煞/.test(text)) return 'sentient'
  return null
}

function factionBadgeLabel(...values: (string | null | undefined)[]): string {
  const match = matchFaction(...values)
  if (!match) return factionDisplay(values[0], values[1])
  const key = `worldstate.factions.${match}`
  return te(key) ? t(key) : match
}

function factionIcon(...values: (string | null | undefined)[]): string {
  return `/worldstate/factions/${matchFaction(...values) ?? 'unknown'}.webp`
}

function syndicateIcon(...values: (string | null | undefined)[]): string {
  const text = values.filter(Boolean).join(' ').toLowerCase()
  const match = (() => {
    if (/arbiters of hexis|hexis|均衡仲裁者/.test(text)) return 'arbiters'
    if (/cephalon suda|suda|中枢苏达/.test(text)) return 'suda'
    if (/new loka|loka|新世间/.test(text)) return 'loka'
    if (/perrin sequence|perrin|佩兰数列/.test(text)) return 'perrin'
    if (/red veil|veil|血色面纱/.test(text)) return 'veil'
    if (/steel meridian|meridian|钢铁防线/.test(text)) return 'meridian'
    return 'neutral'
  })()
  return `/worldstate/syndicates/${match}.webp`
}

function archimedeaFactions(missions: { faction: string; factionKey: string }[]) {
  const seen = new Map<string, { faction: string; factionKey: string }>()
  for (const mission of missions) {
    const key = mission.factionKey || mission.faction
    if (key && !seen.has(key)) seen.set(key, { faction: mission.faction, factionKey: mission.factionKey })
  }
  return [...seen.values()]
}

function descendiaFactionIcon(challenge: DescendiaChallenge): string | null {
  const match = matchFaction(challenge.challengeKey, challenge.challenge)
  return match ? `/worldstate/factions/${match}.webp` : null
}

function descendiaFactionLabel(challenge: DescendiaChallenge): string {
  const match = matchFaction(challenge.challengeKey, challenge.challenge)
  if (!match) return ''
  const key = `worldstate.factions.${match}`
  return te(key) ? t(key) : match
}

function factionDisplay(faction: string | null | undefined, fallback?: string | null): string {
  const value = faction?.trim() ?? ''
  if (!value || /^[A-Z0-9_]+$/.test(value)) {
    return fallback?.trim() || value || t('worldstate.notAvailable')
  }
  return value
}

function eventProgress(event: WorldEvent): number {
  if (!event.maximumScore || event.maximumScore <= 0) return 0
  return clampPercent((event.currentScore / event.maximumScore) * 100)
}

const basicCycles = computed<{ key: CycleKey; cycle: Cycle }[]>(() => {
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

function cleanGameText(text: string | null | undefined): string {
  if (!text) return ''
  return text.replace(/\|[A-Z_]+\|/g, '').replace(/\s{2,}/g, ' ').trim()
}

function jobName(job: BountyJob): string {
  return cleanGameText(job.name)
}

function jobDescription(job: BountyJob): string | null {
  return job.description?.trim() ? cleanGameText(job.description) : null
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

function invasionColor(...values: (string | null | undefined)[]): string {
  return factionColor(matchFaction(...values))
}

function invasionAttackerPercent(invasion: Invasion): number {
  return splitInvasionProgress(invasion.completion).attacker
}

function invasionDefenderPercent(invasion: Invasion): number {
  return splitInvasionProgress(invasion.completion).defender
}

function invasionLeader(invasion: Invasion): 'attacker' | 'defender' | null {
  return splitInvasionProgress(invasion.completion).leader
}

function invasionLeaderLabel(invasion: Invasion): string {
  const leader = invasionLeader(invasion)
  if (!leader) {
    return t('worldstate.invasions.tie', { value: invasionAttackerPercent(invasion) })
  }
  const side = leader === 'attacker' ? invasion.attacker : invasion.defender
  const share = leader === 'attacker' ? invasionAttackerPercent(invasion) : invasionDefenderPercent(invasion)
  return t('worldstate.invasions.leading', {
    faction: factionBadgeLabel(side.faction, side.factionKey),
    value: share,
  })
}

function invasionLeaderColor(invasion: Invasion): string {
  const leader = invasionLeader(invasion)
  if (!leader) return factionColor('unknown')
  const side = leader === 'attacker' ? invasion.attacker : invasion.defender
  return invasionColor(side.faction, side.factionKey)
}

function invasionLeaderStyle(invasion: Invasion): Record<string, string> {
  const color = invasionLeaderColor(invasion)
  return { borderColor: `${color}66`, backgroundColor: `${color}1f`, color }
}

function rewardText(name: string, count: number): string {
  return count > 1 ? `${name} ×${count}` : name
}

function prettyKey(raw: string): string {
  return raw
    .replace(/^NC_/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleCaseKey(raw: string): string {
  return prettyKey(raw)
    .split(' ')
    .map((word) => (word ? word[0]!.toUpperCase() + word.slice(1).toLowerCase() : word))
    .join(' ')
}

function descendiaTypeLabel(typeKey: string, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim()
  const key = `worldstate.descendia.types.${typeKey}`
  if (te(key)) return t(key)
  return titleCaseKey(typeKey.replace(/^DT_/, ''))
}

function descendiaChallengeLabel(challenge: DescendiaChallenge): string {
  return challenge.challenge?.trim() || prettyKey(challenge.challengeKey)
}

function descendiaItemLabel(key: string, fallback: string): string {
  if (fallback?.trim()) return fallback.trim()
  const segment = key.split('/').filter(Boolean).at(-1) ?? ''
  const label = prettyKey(segment || fallback).replace(/\bCo H\s*/gi, '').trim()
  return label || fallback
}

interface DescendiaFloorReward {
  path: 'normal' | 'steelPath'
  tier: string
  items: string[]
  itemIcons?: (string | null)[]
}

const descendiaDifficulty = ref<'normal' | 'steelPath'>('normal')
const descendiaPathLabel = computed(() =>
  descendiaDifficulty.value === 'steelPath'
    ? t('worldstate.descendia.steelPath')
    : t('worldstate.descendia.normalPath'),
)

const descendiaRewardMap = computed(() => {
  const map = new Map<number, DescendiaFloorReward[]>()
  const rewards = data.value?.descendia?.rewards
  if (!rewards) return map
  for (const path of ['normal', 'steelPath'] as const) {
    for (const group of rewards[path] ?? []) {
      const floors = group.infernums
        .split('/')
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((floor) => Number.isFinite(floor) && floor > 0)
      for (const floor of floors) {
        const list = map.get(floor) ?? []
        list.push({ path, tier: group.tier, items: group.items, itemIcons: group.itemIcons })
        map.set(floor, list)
      }
    }
  }
  return map
})

function descendiaFloorRewards(floor: number): DescendiaFloorReward[] {
  return (descendiaRewardMap.value.get(floor) ?? []).filter(
    (reward) => reward.path === descendiaDifficulty.value,
  )
}

const selectedDescendiaRewards = computed(
  () => data.value?.descendia?.rewards?.[descendiaDifficulty.value] ?? [],
)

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

function loadSelectedPanels(realm: AppRealm = preferences.realm): PanelKey[] {
  try {
    if (typeof window === 'undefined') return [...DEFAULT_PANELS]
    const stored = readRealmScopedItem(
      window.localStorage,
      CUSTOM_PANEL_STORAGE_KEY,
      realm,
      [CUSTOM_PANEL_STORAGE_KEY, LEGACY_PANEL_STORAGE_KEY],
    )
    if (!stored) return [...DEFAULT_PANELS]
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return [...DEFAULT_PANELS]
    const migrated = parsed.map((entry) => (entry === 'news' ? 'events' : entry))
    return parseSelectedPanels(migrated)
  } catch {
    return [...DEFAULT_PANELS]
  }
}

function parseSelectedPanels(parsed: unknown): PanelKey[] {
  if (!Array.isArray(parsed)) return [...DEFAULT_PANELS]
  const valid = parsed.filter(
    (entry): entry is PanelKey =>
      typeof entry === 'string' && (PANEL_KEYS as readonly string[]).includes(entry),
  )
  if (valid.length === 0 && parsed.length > 0) return [...DEFAULT_PANELS]
  return PANEL_KEYS.filter((key) => valid.includes(key))
}

const activeView = ref<ViewKey>('custom')
const contentRef = ref<HTMLElement | null>(null)
const panelPickerOpen = ref(false)
const selectedPanels = ref<PanelKey[]>(loadSelectedPanels())

watch(activeView, async () => {
  await nextTick()
  contentRef.value?.scrollTo({ top: 0 })
  const workspace = workspaceRef.value
  if (workspace && typeof window !== 'undefined' && window.innerWidth >= 1024) {
    const top = workspace.getBoundingClientRect().top + window.scrollY - 80
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }
})

watch(
  selectedPanels,
  (value) => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          realmStorageKey(CUSTOM_PANEL_STORAGE_KEY, preferences.realm),
          JSON.stringify(value),
        )
      }
    } catch {
      // Storage can be unavailable in private browsing or embedded views.
    }
  },
  { deep: true },
)

const panelOptions = computed(() =>
  PANEL_KEYS.map((key) => ({
    key,
    label: t(`worldstate.panels.items.${key}`),
  })),
)

const orderedSelectedPanels = computed<PanelKey[]>(() =>
  PANEL_KEYS.filter((key) => selectedPanels.value.includes(key)),
)

function isPanelSelected(key: PanelKey): boolean {
  return selectedPanels.value.includes(key)
}

function togglePanel(key: PanelKey): void {
  if (selectedPanels.value.includes(key)) {
    selectedPanels.value = selectedPanels.value.filter((entry) => entry !== key)
    return
  }
  selectedPanels.value = PANEL_KEYS.filter(
    (entry) => entry === key || selectedPanels.value.includes(entry),
  )
}

function resetPanels(): void {
  selectedPanels.value = [...DEFAULT_PANELS]
}

function loadSelectedCycles(realm: AppRealm = preferences.realm): CycleKey[] {
  try {
    if (typeof window === 'undefined') return [...CYCLE_KEYS]
    const stored = readRealmScopedItem(window.localStorage, CUSTOM_CYCLE_STORAGE_KEY, realm, [
      CUSTOM_CYCLE_STORAGE_KEY,
    ])
    if (!stored) return [...CYCLE_KEYS]
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return [...CYCLE_KEYS]
    const valid = parsed.filter(
      (entry): entry is CycleKey =>
        typeof entry === 'string' && (CYCLE_KEYS as readonly string[]).includes(entry),
    )
    if (valid.length === 0 && parsed.length > 0) return [...CYCLE_KEYS]
    return CYCLE_KEYS.filter((key) => valid.includes(key))
  } catch {
    return [...CYCLE_KEYS]
  }
}

const cyclePickerOpen = ref(false)
const selectedCycles = ref<CycleKey[]>(loadSelectedCycles())

watch(
  selectedCycles,
  (value) => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          realmStorageKey(CUSTOM_CYCLE_STORAGE_KEY, preferences.realm),
          JSON.stringify(value),
        )
      }
    } catch {
      // Storage can be unavailable in private browsing or embedded views.
    }
  },
  { deep: true },
)

watch(
  () => preferences.realm,
  (realm) => {
    selectedPanels.value = loadSelectedPanels(realm)
    selectedCycles.value = loadSelectedCycles(realm)
  },
)

const selectedBasicCycles = computed(() =>
  basicCycles.value.filter((item) => selectedCycles.value.includes(item.key)),
)

const duviriSelected = computed(() => selectedCycles.value.includes('duviri'))

function toggleCycle(key: CycleKey): void {
  if (selectedCycles.value.includes(key)) {
    selectedCycles.value = selectedCycles.value.filter((entry) => entry !== key)
    return
  }
  selectedCycles.value = CYCLE_KEYS.filter(
    (entry) => entry === key || selectedCycles.value.includes(entry),
  )
}

function resetCycles(): void {
  selectedCycles.value = [...CYCLE_KEYS]
}

const navGroups = computed<NavGroup[]>(() => [
  {
    key: 'overview',
    label: t('worldstate.nav.customSection'),
    items: [{ key: 'custom', label: t('worldstate.nav.custom') }],
  },
  {
    key: 'world',
    label: t('worldstate.nav.world'),
    items: [{ key: 'cycles', label: t('worldstate.nav.cycles') }],
  },
  {
    key: 'daily',
    label: t('worldstate.nav.daily'),
    items: [
      { key: 'sortie', label: t('worldstate.nav.sortie') },
      { key: 'syndicates', label: t('worldstate.nav.syndicates') },
    ],
  },
  {
    key: 'weekly',
    label: t('worldstate.nav.weekly'),
    items: [
      { key: 'archonHunt', label: t('worldstate.nav.archonHunt') },
      { key: 'archimedea:deep', label: t('worldstate.archimedea.deep') },
      { key: 'archimedea:temporal', label: t('worldstate.archimedea.temporal') },
      { key: 'descendia', label: t('worldstate.nav.descendia') },
      { key: 'clanWeekly', label: t('worldstate.nav.clanWeekly') },
      { key: 'steelPath', label: t('worldstate.nav.steelPath') },
    ],
  },
  {
    key: 'calendar',
    label: t('worldstate.nav.calendar'),
    items: [{ key: 'calendar', label: t('worldstate.nav.calendar') }],
  },
  {
    key: 'bounties',
    label: t('worldstate.nav.bounties'),
    items: BOUNTY_HUB_ORDER.map((hubId) => ({
      key: `bounty:${hubId}` as ViewKey,
      label: t(`worldstate.bounty.hubs.${hubId}`),
    })),
  },
  {
    key: 'shops',
    label: t('worldstate.nav.shops'),
    items: [
      { key: 'voidTrader', label: t('worldstate.nav.voidTrader') },
      { key: 'vaultTrader', label: t('worldstate.nav.vaultTrader') },
      { key: 'ergoGlast', label: t('worldstate.nav.ergoGlast') },
      { key: 'eleanor', label: t('worldstate.nav.eleanor') },
      { key: 'teshinShop', label: t('worldstate.nav.teshinShop') },
      { key: 'acrithisShop', label: t('worldstate.nav.acrithisShop') },
      { key: 'darvo', label: t('worldstate.nav.darvo') },
      { key: 'flashSales', label: t('worldstate.nav.flashSales') },
    ],
  },
  {
    key: 'arbitration',
    label: t('worldstate.nav.arbitration'),
    items: [{ key: 'arbitration', label: t('worldstate.nav.arbitration') }],
  },
  {
    key: 'nightwave',
    label: t('worldstate.nav.nightwave'),
    items: [{ key: 'nightwave', label: t('worldstate.nav.nightwave') }],
  },
  {
    key: 'alertsInvasions',
    label: t('worldstate.nav.alertsInvasions'),
    items: [{ key: 'alertsInvasions', label: t('worldstate.nav.alertsInvasions') }],
  },
  {
    key: 'events',
    label: t('worldstate.nav.events'),
    items: [{ key: 'events', label: t('worldstate.nav.events') }],
  },
  {
    key: 'operations',
    label: t('worldstate.nav.operations'),
    items: [{ key: 'operations', label: t('worldstate.nav.operations') }],
  },
  {
    key: 'others',
    label: t('worldstate.nav.others'),
    items: [
      { key: 'conclave', label: t('worldstate.nav.conclave') },
      { key: 'invigoration', label: t('invigoration.title') },
      { key: 'sentient', label: t('worldstate.nav.sentient') },
    ],
  },
])

function navTestId(key: ViewKey): string {
  return key.replace(/:/g, '-')
}

function selectView(key: ViewKey): void {
  activeView.value = key
}

const activeNavItem = computed<NavItem | null>(() => {
  for (const group of navGroups.value) {
    const item = group.items.find((entry) => entry.key === activeView.value)
    if (item) return item
  }
  return null
})

const activeDescription = computed(() => {
  const view = activeView.value
  if (view === 'custom') return t('worldstate.desc.custom')
  if (view.startsWith('bounty:')) return t('worldstate.desc.bounties')
  if (view.startsWith('archimedea:')) return t('worldstate.desc.archimedea')
  switch (view) {
    case 'cycles':
      return t('worldstate.desc.cycles')
    case 'sortie':
      return t('worldstate.desc.sortie')
    case 'syndicates':
      return t('worldstate.desc.syndicates')
    case 'archonHunt':
      return t('worldstate.desc.archonHunt')
    case 'descendia':
      return t('worldstate.desc.descendia')
    case 'clanWeekly':
      return t('worldstate.desc.clanWeekly')
    case 'steelPath':
      return t('worldstate.desc.steelPath')
    case 'nightwave':
      return t('worldstate.desc.nightwave')
    case 'voidTrader':
      return t('worldstate.desc.voidTrader')
    case 'vaultTrader':
      return t('worldstate.desc.vaultTrader')
    case 'flashSales':
      return t('worldstate.desc.flashSales')
    case 'ergoGlast':
      return t('worldstate.desc.ergoGlast')
    case 'eleanor':
      return t('worldstate.desc.eleanor')
    case 'teshinShop':
      return t('worldstate.desc.teshinShop')
    case 'acrithisShop':
      return t('worldstate.desc.acrithisShop')
    case 'darvo':
      return t('worldstate.desc.darvo')
    case 'arbitration':
      return t('worldstate.desc.arbitration')
    case 'sentient':
      return t('worldstate.desc.sentient')
    case 'alertsInvasions':
      return t('worldstate.desc.alertsInvasions')
    case 'events':
      return t('worldstate.desc.events')
    case 'operations':
      return t('worldstate.desc.operations')
    case 'conclave':
      return t('worldstate.desc.conclave')
    case 'invigoration':
      return t('invigoration.subtitle')
    case 'calendar':
      return t('worldstate.desc.calendar')
    default:
      return ''
  }
})

function globalUpgradeEffect(upgrade: { upgrade: string; operationSymbol: string; value: number }): string {
  return `${upgrade.upgrade} ${upgrade.operationSymbol}${upgrade.value}`.trim()
}

function conclaveCategoryLabel(categoryKey: string, fallback: string): string {
  const key = `worldstate.conclave.categories.${categoryKey}`
  return te(key) ? t(key) : fallback
}

function bountyRotationLabel(rotation: string): string {
  if (rotation === 'all') return t('worldstate.bounty.rotationAll')
  return t('worldstate.bounty.rotation', { rotation })
}

function alertTagLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const key = `worldstate.alerts.tags.${tag}`
  return te(key) ? t(key) : null
}

function formatStanding(value: number): string {
  return value.toLocaleString(locale.value)
}

const vaultTrader = computed(() => data.value?.vaultTrader ?? null)
const activeWeaponShop = computed<RotatingShop | null>(() => {
  const id =
    activeView.value === 'ergoGlast'
      ? 'ergoGlast'
      : activeView.value === 'eleanor'
        ? 'eleanor'
        : null
  if (!id) return null
  return data.value?.weaponShops?.find((shop) => shop.id === id) ?? null
})
const flashSalesExpanded = ref(false)
const VISIBLE_FLASH_SALES = 24

const visibleFlashSales = computed<FlashSale[]>(() => {
  const sales = data.value?.flashSales ?? []
  return flashSalesExpanded.value ? sales : sales.slice(0, VISIBLE_FLASH_SALES)
})

const hasHiddenFlashSales = computed(
  () => (data.value?.flashSales?.length ?? 0) > VISIBLE_FLASH_SALES,
)

function flashSalePrice(sale: FlashSale, value: number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return sale.premiumPrice !== null
    ? t('worldstate.shops.platinum', { value })
    : t('worldstate.shops.credits', { value })
}

function flashSaleCurrencyIcon(sale: FlashSale): string {
  return sale.premiumPrice !== null
    ? '/worldstate/rewards/platinum.webp'
    : '/worldstate/rewards/credits.webp'
}

watch(activeView, () => {
  flashSalesExpanded.value = false
})

function weaponCategoryLabel(category: string): string {
  const key = `worldstate.shops.categories.${category}`
  return te(key) ? t(key) : category
}

function shopElementLabel(element: string): string {
  const key = `worldstate.shops.elements.${element}`
  return te(key) ? t(key) : element
}

function formatShopBonus(bonus: number): string {
  return t('worldstate.shops.bonusValue', { value: bonus.toFixed(1) })
}

function shopCurrencyLabel(shop: RotatingShop): string {
  const key =
    shop.currencyKey === 'liveHeartcell'
      ? 'worldstate.currencies.liveHeartcell'
      : 'worldstate.currencies.corruptedHolokey'
  return t(key)
}

function shopCurrencyIcon(shop: RotatingShop): string {
  if (shop.currencyIconUrl) return shop.currencyIconUrl
  return shop.id === 'eleanor'
    ? '/worldstate/rewards/live-heartcell.webp'
    : '/worldstate/rewards/corrupted-holokey.webp'
}

const activeBountyHubId = computed<BountyHubId | null>(() =>
  activeView.value.startsWith('bounty:')
    ? (activeView.value.slice('bounty:'.length) as BountyHubId)
    : null,
)

const activeBountyLabel = computed(() =>
  activeBountyHubId.value ? t(`worldstate.bounty.hubs.${activeBountyHubId.value}`) : '',
)

const activeBountyGroup = computed<BountyGroup | null>(() => {
  const hubId = activeBountyHubId.value
  if (!hubId) return null
  return data.value?.bounties.find((group) => group.hubId === hubId) ?? null
})

const activeArchimedeaType = computed<'deep' | 'temporal' | null>(() => {
  if (activeView.value === 'archimedea:deep') return 'deep'
  if (activeView.value === 'archimedea:temporal') return 'temporal'
  return null
})

const CALENDAR_EVENT_TYPES: CalendarEvent['type'][] = ['challenge', 'reward', 'upgrade', 'plot']

const CALENDAR_EVENT_CLASSES: Record<CalendarEvent['type'], string> = {
  challenge: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  reward: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  upgrade: 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  plot: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  other: 'border-default bg-elevated/40 text-toned',
}

function calendarEventClass(event: CalendarEvent): string {
  return CALENDAR_EVENT_CLASSES[event.type] ?? CALENDAR_EVENT_CLASSES.other
}

function calendarIsBirthday(event: CalendarEvent): boolean {
  return event.typeKey === 'CET_BIRTHDAY'
}

function calendarEventTypeLabel(event: CalendarEvent): string {
  if (calendarIsBirthday(event)) return t('worldstate.calendar.types.birthday')
  const key = `worldstate.calendar.types.${event.type}`
  return te(key) ? t(key) : event.type
}

function calendarEventTooltip(event: CalendarEvent): string {
  const label = calendarEventTypeLabel(event)
  return event.description ? `${label}: ${event.title} — ${event.description}` : `${label}: ${event.title}`
}

function calendarTypeIcon(type: CalendarEvent['type']): string {
  switch (type) {
    case 'challenge':
      return 'i-tabler-clipboard-check'
    case 'upgrade':
      return 'i-tabler-tool'
    case 'plot':
      return 'i-tabler-message'
    case 'reward':
    default:
      return 'i-tabler-gift'
  }
}

function calendarTypeBadgeColor(type: CalendarEvent['type']): 'warning' | 'success' | 'primary' | 'info' | 'neutral' {
  switch (type) {
    case 'challenge':
      return 'warning'
    case 'reward':
      return 'success'
    case 'upgrade':
      return 'primary'
    case 'plot':
      return 'info'
    default:
      return 'neutral'
  }
}

function calendarCellKey(event: CalendarEvent): string {
  if (calendarIsBirthday(event)) return 'birthday'
  if (event.type === 'plot') return 'plot'
  return event.type
}

// The calendar cell shows one icon per event type (e.g. one gift box for a
// choose-one-of-two prize day, one wrench for a choose-one-of-three override day).
function calendarCellEvents(events: CalendarEvent[]): CalendarEvent[] {
  const seen = new Set<string>()
  const result: CalendarEvent[] = []
  for (const event of events) {
    const key = calendarCellKey(event)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(event)
  }
  return result
}

function calendarChoiceLabel(count: number): string | null {
  if (count === 2) return t('worldstate.calendar.chooseTwo')
  if (count === 3) return t('worldstate.calendar.chooseThree')
  if (count > 1) return t('worldstate.calendar.chooseN', { count })
  return null
}

function calendarDetailImage(event: CalendarEvent): string | null {
  if (event.type === 'upgrade' && event.memberIconUrl) return event.memberIconUrl
  if ((event.type === 'plot' || event.type === 'reward') && event.iconUrl) return event.iconUrl
  return null
}

function calendarDetailShowsWrenchBadge(event: CalendarEvent): boolean {
  return event.type === 'upgrade' && Boolean(event.memberIconUrl)
}

interface CalendarEventGroup {
  type: CalendarEvent['type']
  label: string
  choice: string | null
  events: CalendarEvent[]
}

const calendarSeason = computed<CalendarSeason | null>(() => {
  const seasons = data.value?.calendar?.seasons ?? []
  if (!seasons.length) return null
  return seasons.find((season) => season.active) ?? seasons[0] ?? null
})

const calendarToday = computed(() => {
  const season = calendarSeason.value
  return season ? resolveCalendarDate(season, serverNow.value) : null
})

interface CalendarMonthCell {
  key: string
  dayNumber: number | null
  date: string | null
  events: CalendarEvent[]
}

interface CalendarMonthView {
  month: number
  label: string
  weeks: CalendarMonthCell[][]
}

const calendarWeekdayLabels = computed<string[]>(() => {
  const localeTag = locale.value.startsWith('zh') ? 'zh-CN' : 'en-US'
  const formatter = new Intl.DateTimeFormat(localeTag, { weekday: 'short', timeZone: 'UTC' })
  const monday = Date.UTC(1999, 0, 4)
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(monday + index * 86_400_000)),
  )
})

const calendarMonths = computed<CalendarMonthView[]>(() => {
  const season = calendarSeason.value
  if (!season) return []
  const eventsByDate = new Map<string, CalendarEvent[]>()
  for (const day of season.days) eventsByDate.set(day.date, day.events)
  const localeTag = locale.value.startsWith('zh') ? 'zh-CN' : 'en-US'
  const monthFormatter = new Intl.DateTimeFormat(localeTag, { month: 'long', timeZone: 'UTC' })
  return season.months.map((month) => {
    const first = new Date(Date.UTC(1999, month - 1, 1))
    const daysInMonth = new Date(Date.UTC(1999, month, 0)).getUTCDate()
    const leading = (first.getUTCDay() + 6) % 7
    const cells: CalendarMonthCell[] = []
    for (let index = 0; index < leading; index += 1) {
      cells.push({ key: `lead-${month}-${index}`, dayNumber: null, date: null, events: [] })
    }
    for (let dayOfMonth = 1; dayOfMonth <= daysInMonth; dayOfMonth += 1) {
      const date = `1999-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`
      cells.push({
        key: date,
        dayNumber: dayOfMonth,
        date,
        events: eventsByDate.get(date) ?? [],
      })
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `tail-${month}-${cells.length}`, dayNumber: null, date: null, events: [] })
    }
    const weeks: CalendarMonthCell[][] = []
    for (let index = 0; index < cells.length; index += 7) {
      weeks.push(cells.slice(index, index + 7))
    }
    const label = localeTag.startsWith('zh') ? `${month}月` : monthFormatter.format(first)
    return { month, label, weeks }
  })
})

const selectedCalendarMonth = ref<number | null>(null)
const selectedCalendarDate = ref<string | null>(null)

const selectedCalendarMonthView = computed<CalendarMonthView | null>(() => {
  const months = calendarMonths.value
  if (!months.length) return null
  return months.find((entry) => entry.month === selectedCalendarMonth.value) ?? months[0] ?? null
})

function calendarDefaultDate(month: number): string | null {
  const today = calendarToday.value
  if (today && today.month === month) return today.date
  const monthView = calendarMonths.value.find((entry) => entry.month === month)
  if (!monthView) return null
  const cells = monthView.weeks.flat()
  return (
    cells.find((cell) => cell.date && cell.events.length > 0)?.date ??
    cells.find((cell) => cell.date)?.date ??
    null
  )
}

function selectCalendarMonth(month: number): void {
  selectedCalendarMonth.value = month
  selectedCalendarDate.value = calendarDefaultDate(month)
}

function selectCalendarDay(date: string): void {
  selectedCalendarDate.value = date
}

const selectedCalendarCell = computed<CalendarMonthCell | null>(() => {
  const monthView = selectedCalendarMonthView.value
  if (!monthView || !selectedCalendarDate.value) return null
  return (
    monthView.weeks.flat().find((cell) => cell.date === selectedCalendarDate.value) ?? null
  )
})

const CALENDAR_GROUP_ORDER: CalendarEvent['type'][] = ['challenge', 'reward', 'upgrade', 'plot', 'other']

const selectedCalendarGroups = computed<CalendarEventGroup[]>(() => {
  const events = selectedCalendarCell.value?.events ?? []
  const groups: CalendarEventGroup[] = []
  for (const type of CALENDAR_GROUP_ORDER) {
    const items = events.filter((event) => event.type === type)
    if (!items.length) continue
    const choice = type === 'reward' || type === 'upgrade' ? calendarChoiceLabel(items.length) : null
    const onlyBirthday = items.every((event) => calendarIsBirthday(event))
    const key = `worldstate.calendar.types.${type}`
    const label =
      type === 'plot' && onlyBirthday
        ? t('worldstate.calendar.types.birthday')
        : te(key)
          ? t(key)
          : type
    groups.push({ type, label, choice, events: items })
  }
  return groups
})

const selectedCalendarDateLabel = computed(() => {
  const date = selectedCalendarDate.value
  if (!date) return ''
  const parsed = new Date(`${date}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) return date
  const localeTag = locale.value.startsWith('zh') ? 'zh-CN' : 'en-US'
  return new Intl.DateTimeFormat(localeTag, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(parsed)
})

const selectedCalendarIsToday = computed(
  () =>
    Boolean(
      selectedCalendarDate.value && selectedCalendarDate.value === calendarToday.value?.date,
    ),
)

function isCalendarToday(date: string | null): boolean {
  return Boolean(date && date === calendarToday.value?.date)
}

watch(
  calendarSeason,
  (season) => {
    if (!season) {
      selectedCalendarMonth.value = null
      selectedCalendarDate.value = null
      return
    }
    const today = calendarToday.value
    const month =
      today && season.months.includes(today.month) ? today.month : (season.months[0] ?? null)
    if (month !== null) selectCalendarMonth(month)
  },
  { immediate: true },
)

const expandedBountyJobs = ref<string[]>([])

watch(activeBountyHubId, () => {
  expandedBountyJobs.value = []
})

function isBountyJobExpanded(jobId: string): boolean {
  return expandedBountyJobs.value.includes(jobId)
}

function toggleBountyJob(jobId: string): void {
  if (expandedBountyJobs.value.includes(jobId)) {
    expandedBountyJobs.value = expandedBountyJobs.value.filter((entry) => entry !== jobId)
    return
  }
  expandedBountyJobs.value = [...expandedBountyJobs.value, jobId]
}

type ArbitrationRange = 'all' | '1d' | '3d' | '7d'

const ARBITRATION_RANGES: ArbitrationRange[] = ['all', '1d', '3d', '7d']
const ARBITRATION_RANGE_DAYS: Record<ArbitrationRange, number | null> = {
  all: null,
  '1d': 1,
  '3d': 3,
  '7d': 7,
}

const arbitrationTab = ref<'schedule' | 'exchange'>('schedule')
const arbitrationRange = ref<ArbitrationRange>('all')
const arbitrationMission = ref('all')
const arbitrationFaction = ref('all')

function arbitrationRangeLabel(range: ArbitrationRange): string {
  if (range === 'all') return t('worldstate.arbitration.all')
  return t(`worldstate.arbitration.range${range}`)
}

const arbitrationRangeOptions = computed(() =>
  ARBITRATION_RANGES.map((value) => ({ value, label: arbitrationRangeLabel(value) })),
)

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, locale.value))
}

const arbitrationMissionOptions = computed(() =>
  uniqueSorted((data.value?.arbitrationSchedule ?? []).map((entry) => entry.missionType)),
)

const arbitrationFactionOptions = computed(() =>
  uniqueSorted((data.value?.arbitrationSchedule ?? []).map((entry) => entry.faction)),
)

const arbitrationMissionFilterItems = computed(() => [
  {
    value: 'all',
    label: `${t('worldstate.arbitration.missionFilter')}${colon.value} ${t('worldstate.arbitration.all')}`,
  },
  ...arbitrationMissionOptions.value.map((mission) => ({ value: mission, label: mission })),
])

const arbitrationFactionFilterItems = computed(() => [
  {
    value: 'all',
    label: `${t('worldstate.arbitration.factionFilter')}${colon.value} ${t('worldstate.arbitration.all')}`,
  },
  ...arbitrationFactionOptions.value.map((faction) => ({ value: faction, label: faction })),
])

function onArbitrationMissionSelect(value: unknown) {
  if (typeof value === 'string') arbitrationMission.value = value
}

function onArbitrationFactionSelect(value: unknown) {
  if (typeof value === 'string') arbitrationFaction.value = value
}

const arbitrationHasFilters = computed(
  () =>
    arbitrationRange.value !== 'all' ||
    arbitrationMission.value !== 'all' ||
    arbitrationFaction.value !== 'all',
)

function resetArbitrationFilters(): void {
  arbitrationRange.value = 'all'
  arbitrationMission.value = 'all'
  arbitrationFaction.value = 'all'
}

watch(apiLang, () => {
  arbitrationMission.value = 'all'
  arbitrationFaction.value = 'all'
  expandedBountyJobs.value = []
})

const arbitrationScheduleFiltered = computed<ArbitrationScheduleEntry[]>(() => {
  const entries = data.value?.arbitrationSchedule ?? []
  const now = serverNow.value
  const days = ARBITRATION_RANGE_DAYS[arbitrationRange.value]
  const cutoff = days === null ? null : now + days * 86_400_000
  return entries.filter((entry) => {
    if (cutoff !== null) {
      const start = Date.parse(entry.activation)
      const end = Date.parse(entry.expiry)
      if (!Number.isFinite(start) || !Number.isFinite(end)) return false
      if (end <= now || start >= cutoff) return false
    }
    if (arbitrationMission.value !== 'all' && entry.missionType !== arbitrationMission.value) {
      return false
    }
    if (arbitrationFaction.value !== 'all' && entry.faction !== arbitrationFaction.value) {
      return false
    }
    return true
  })
})

interface ArbitrationDayGroup {
  key: string
  label: string
  entries: ArbitrationScheduleEntry[]
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function scheduleDayLabel(date: Date): string {
  return new Intl.DateTimeFormat(locale.value, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function formatScheduleTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--'
  return new Intl.DateTimeFormat(locale.value, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

const arbitrationDayGroups = computed<ArbitrationDayGroup[]>(() => {
  const groups: ArbitrationDayGroup[] = []
  const map = new Map<string, ArbitrationDayGroup>()
  for (const entry of arbitrationScheduleFiltered.value) {
    const date = new Date(entry.activation)
    if (Number.isNaN(date.getTime())) continue
    const key = localDayKey(date)
    let group = map.get(key)
    if (!group) {
      group = { key, label: scheduleDayLabel(date), entries: [] }
      map.set(key, group)
      groups.push(group)
    }
    group.entries.push(entry)
  }
  return groups
})
</script>

<template>
  <div class="worldstate-page space-y-6" data-testid="worldstate-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('worldstate.title') }}
          </h1>
          <UBadge color="primary" variant="soft" size="sm">
            {{ realmLabel + ' · PC' }}
          </UBadge>
          <UBadge
            v-if="SHOW_STALE_NOTICE && data?.meta.stale"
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
          :to="{ name: 'planning', query: { tab: 'todos' } }"
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-list-check"
        >
          {{ t('nav.planning') }}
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
        <div class="grid gap-3 md:grid-cols-4">
          <div v-for="index in 4" :key="index" class="h-24 animate-pulse rounded-xl bg-elevated" />
        </div>
        <div class="h-64 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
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
        v-if="SHOW_STALE_NOTICE && data.meta.stale"
        color="warning"
        variant="subtle"
        icon="i-tabler-alert-triangle"
        :title="t('worldstate.staleTitle')"
        :description="t('worldstate.staleDescription')"
      />

      <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="worldstate-top-info">
        <article
          class="rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="worldstate-utc-now"
        >
          <div class="text-xs font-medium uppercase tracking-wide text-muted">
            {{ t('worldstate.clock.utcNow') }}
          </div>
          <p class="mt-2 font-mono text-base font-semibold tabular-nums text-highlighted sm:text-lg">
            {{ utcNowLabel }}
          </p>
          <p class="mt-1 text-xs text-muted">{{ realmLabel + ' · PC' }}</p>
        </article>

        <article
          class="rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="worldstate-daily-reset"
        >
          <div class="text-xs font-medium uppercase tracking-wide text-muted">
            {{ t('worldstate.clock.dailyReset') }}
          </div>
          <p class="mt-2 text-base font-semibold tabular-nums text-highlighted sm:text-lg">
            {{ remainingLabel(data.world.dailyReset) }}
          </p>
          <p class="mt-1 text-xs text-muted">{{ formatUtcDateTime(data.world.dailyReset) }}</p>
        </article>

        <article
          class="rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="worldstate-weekly-reset"
        >
          <div class="text-xs font-medium uppercase tracking-wide text-muted">
            {{ t('worldstate.clock.weeklyReset') }}
          </div>
          <p class="mt-2 text-base font-semibold tabular-nums text-highlighted sm:text-lg">
            {{ remainingLabel(data.world.weeklyReset) }}
          </p>
          <p class="mt-1 text-xs text-muted">{{ formatUtcDateTime(data.world.weeklyReset) }}</p>
        </article>

        <article
          class="rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="worldstate-build"
        >
          <div class="text-xs font-medium uppercase tracking-wide text-muted">
            {{ t('worldstate.clock.buildLabel') }}
          </div>
          <p class="mt-2 font-mono text-xs leading-5 break-all text-highlighted">
            {{ data.world.buildLabel }}
          </p>
        </article>
      </section>

      <div
        ref="workspaceRef"
        class="grid items-start gap-6 lg:grid-cols-[236px_minmax(0,1fr)]"
      >
        <aside
          class="min-w-0 lg:sticky lg:top-16 lg:z-20 lg:max-h-[calc(100vh-5rem)] lg:self-start"
        >
          <div
            class="rounded-2xl border border-default/80 bg-elevated/30 p-2.5 shadow-sm lg:flex lg:max-h-[calc(100vh-5rem)] lg:min-h-0 lg:flex-col"
          >
            <nav
              class="worldstate-scroll flex gap-3 overflow-x-auto px-1 py-1 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain lg:px-0.5 lg:py-0.5"
              :aria-label="t('worldstate.title')"
            >
              <div v-for="group in navGroups" :key="group.key" class="shrink-0 lg:shrink">
                <p
                  v-if="group.label"
                  class="mb-1.5 hidden px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted lg:block"
                >
                  {{ group.label }}
                </p>
                <div class="flex gap-1 lg:flex-col lg:gap-1">
                  <button
                    v-for="item in group.items"
                    :key="item.key"
                    type="button"
                    class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors lg:w-full lg:whitespace-normal"
                    :class="
                      activeView === item.key
                        ? 'bg-primary/10 font-medium text-primary ring-1 ring-primary/20 ring-inset'
                        : 'text-toned hover:bg-elevated/80 hover:text-highlighted'
                    "
                    :aria-current="activeView === item.key ? 'true' : undefined"
                    :data-nav-key="item.key"
                    :data-testid="`worldstate-nav-${navTestId(item.key)}`"
                    @click="selectView(item.key)"
                  >
                    <span
                      class="hidden size-1.5 shrink-0 rounded-full transition-colors lg:block"
                      :class="activeView === item.key ? 'bg-primary' : 'bg-transparent'"
                      aria-hidden="true"
                    />
                    <span class="truncate">{{ item.label }}</span>
                  </button>
                </div>
              </div>
            </nav>
          </div>
        </aside>

        <section
          ref="contentRef"
          class="min-w-0 space-y-4"
          data-testid="worldstate-content"
        >
          <template v-if="activeView === 'custom'">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <h2 class="text-xl font-bold tracking-tight text-highlighted">
                  {{ t('worldstate.nav.custom') }}
                </h2>
                <p class="mt-1 text-sm text-muted">{{ t('worldstate.desc.custom') }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <UBadge color="neutral" variant="soft" size="sm" data-testid="worldstate-panel-count">
                  {{ t('worldstate.panels.selected', { count: selectedPanels.length }) }}
                </UBadge>
                <UButton
                  v-if="selectedPanels.length"
                  variant="ghost"
                  color="neutral"
                  size="sm"
                  data-testid="worldstate-panel-reset"
                  @click="resetPanels"
                >
                  {{ t('worldstate.panels.reset') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :aria-expanded="panelPickerOpen"
                  aria-controls="worldstate-panel-picker"
                  data-testid="worldstate-panel-toggle"
                  @click="panelPickerOpen = !panelPickerOpen"
                >
                  {{
                    panelPickerOpen
                      ? t('worldstate.panels.collapse')
                      : t('worldstate.panels.toggle')
                  }}
                </UButton>
              </div>
            </div>

            <UCard
              v-if="panelPickerOpen"
              id="worldstate-panel-picker"
              class="rounded-2xl border-default/70 bg-elevated/20"
              data-testid="worldstate-panel-picker"
            >
              <template #header>
                <div>
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.panels.title') }}</h3>
                  <p class="mt-0.5 text-xs leading-5 text-muted">
                    {{ t('worldstate.panels.hint') }}
                  </p>
                </div>
              </template>
              <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                <button
                  v-for="panel in panelOptions"
                  :key="panel.key"
                  type="button"
                  class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-all"
                  :class="
                    isPanelSelected(panel.key)
                      ? 'border-primary/40 bg-primary/10 text-primary shadow-sm'
                      : 'border-default/80 bg-default/40 text-toned hover:border-primary/30 hover:bg-elevated'
                  "
                  :aria-pressed="isPanelSelected(panel.key)"
                  :data-testid="`worldstate-panel-option-${panel.key}`"
                  @click="togglePanel(panel.key)"
                >
                  <span class="truncate">{{ panel.label }}</span>
                  <span
                    class="flex size-4 shrink-0 items-center justify-center rounded-md border text-[10px] leading-none"
                    :class="
                      isPanelSelected(panel.key)
                        ? 'border-primary bg-primary text-inverted'
                        : 'border-default'
                    "
                    aria-hidden="true"
                  >
                    {{ isPanelSelected(panel.key) ? '✓' : '' }}
                  </span>
                </button>
              </div>
            </UCard>

            <div
              v-if="orderedSelectedPanels.length"
              class="grid items-start gap-4 xl:grid-cols-2"
              data-testid="worldstate-custom-panels"
            >
              <template v-for="panel in orderedSelectedPanels" :key="panel">
                <UCard
                  v-if="panel === 'cycles'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm xl:col-span-2"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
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
                          aria-controls="worldstate-cycle-picker"
                          data-testid="worldstate-cycle-toggle"
                          @click="cyclePickerOpen = !cyclePickerOpen"
                        >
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
                          @click="selectView('cycles')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div
                    v-if="cyclePickerOpen"
                    id="worldstate-cycle-picker"
                    class="mb-4 rounded-xl border border-default/70 bg-default/40 p-3"
                    data-testid="worldstate-cycle-picker"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-xs leading-5 text-muted">
                        {{ t('worldstate.cycles.pickerHint') }}
                      </p>
                      <button
                        type="button"
                        class="text-xs font-medium text-primary hover:underline"
                        data-testid="worldstate-cycle-reset"
                        @click="resetCycles"
                      >
                        {{ t('worldstate.cycles.reset') }}
                      </button>
                    </div>
                    <div class="mt-2.5 flex flex-wrap gap-1.5">
                      <button
                        v-for="key in CYCLE_KEYS"
                        :key="key"
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors"
                        :class="
                          selectedCycles.includes(key)
                            ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                            : 'border-default/80 bg-default/50 text-toned hover:border-primary/30 hover:bg-elevated'
                        "
                        :aria-pressed="selectedCycles.includes(key)"
                        :data-testid="`worldstate-cycle-option-${key}`"
                        @click="toggleCycle(key)"
                      >
                        <span
                          class="flex size-3.5 shrink-0 items-center justify-center rounded border text-[9px] leading-none"
                          :class="
                            selectedCycles.includes(key)
                              ? 'border-primary bg-primary text-inverted'
                              : 'border-default'
                          "
                          aria-hidden="true"
                        >
                          {{ selectedCycles.includes(key) ? '✓' : '' }}
                        </span>
                        <span class="whitespace-nowrap">{{ t(`worldstate.cycles.${key}`) }}</span>
                      </button>
                    </div>
                  </div>
                  <div
                    v-if="selectedBasicCycles.length || duviriSelected"
                    class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    <div
                      v-for="item in selectedBasicCycles"
                      :key="item.key"
                      class="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-default/70 bg-default/40 px-3 py-2.5"
                      :data-testid="`worldstate-cycle-card-${item.key}`"
                    >
                      <div class="flex min-w-0 items-center gap-2.5">
                        <img
                          :src="cycleImage(item.key)"
                          alt=""
                          width="64"
                          height="44"
                          loading="lazy"
                          class="h-11 w-16 shrink-0 rounded-lg object-cover ring-1 ring-default/70"
                        />
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span class="whitespace-nowrap text-xs text-muted">
                              {{ t(`worldstate.cycles.${item.key}`) }}
                            </span>
                            <UBadge color="primary" variant="soft" size="sm">
                              {{ cycleStateLabel(item.cycle.state) }}
                            </UBadge>
                          </div>
                          <span class="mt-1 block text-[11px] tabular-nums text-muted">
                            {{ remainingLabel(item.cycle.expiry) }}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div
                      v-if="duviriSelected"
                      class="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-default/70 bg-default/40 px-3 py-2.5"
                      data-testid="worldstate-cycle-card-duviri"
                    >
                      <div class="flex min-w-0 items-center gap-2.5">
                        <img
                          :src="cycleImage('duviri')"
                          alt=""
                          width="64"
                          height="44"
                          loading="lazy"
                          class="h-11 w-16 shrink-0 rounded-lg object-cover ring-1 ring-default/70"
                        />
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span class="whitespace-nowrap text-xs text-muted">
                              {{ t('worldstate.cycles.duviri') }}
                            </span>
                            <UBadge color="primary" variant="soft" size="sm">
                              {{ cycleStateLabel(data.cycles.duviri.state) }}
                            </UBadge>
                          </div>
                          <span class="mt-1 block text-[11px] tabular-nums text-muted">
                            {{ remainingLabel(data.cycles.duviri.expiry) }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p
                    v-else
                    class="rounded-xl border border-dashed border-default/80 px-3 py-4 text-center text-sm text-muted"
                    data-testid="worldstate-cycles-empty"
                  >
                    {{ t('worldstate.cycles.empty') }}
                  </p>
                </UCard>

                <UCard
                  v-else-if="panel === 'sortie'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.sortie') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <TodoQuickAddButton :task="systemTaskBySource('sortie')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('sortie')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.sortie" class="space-y-3">
                    <div class="flex flex-wrap items-center gap-2 text-sm">
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{ remainingLabel(data.sortie.expiry) }}
                      </UBadge>
                      <span class="text-muted">
                        {{ t('worldstate.sortie.boss') }}{{ colon }}
                        <span class="text-highlighted">
                          {{ data.sortie.boss ?? t('worldstate.notAvailable') }}
                        </span>
                      </span>
                      <span v-if="data.sortie.faction" class="inline-flex items-center gap-1.5">
                        <span class="text-muted">
                          {{ t('worldstate.sortie.faction') }}{{ colon }}
                        </span>
                        <WorldStateFactionBadge
                          :icon="factionIcon(data.sortie.faction, data.sortie.factionKey)"
                          :label="factionBadgeLabel(data.sortie.faction, data.sortie.factionKey)"
                        />
                      </span>
                    </div>
                    <ol class="space-y-2">
                      <li
                        v-for="(mission, index) in data.sortie.missions"
                        :key="`${mission.nodeKey}-${index}`"
                        class="rounded-lg border border-default px-3 py-2 text-sm"
                      >
                        <div class="flex items-center gap-2">
                          <span
                            class="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-semibold text-primary"
                          >
                            {{ index + 1 }}
                          </span>
                          <span class="font-medium text-highlighted">{{ mission.missionType }}</span>
                          <span
                            v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                            class="shrink-0 rounded-full bg-elevated/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted"
                          >
                            {{ t('worldstate.bounty.levels', { min: mission.minEnemyLevel, max: mission.maxEnemyLevel }) }}
                          </span>
                          <span class="ml-auto min-w-0 truncate text-xs text-muted">
                            {{ mission.node }}
                          </span>
                        </div>
                        <p
                          v-if="mission.modifier"
                          class="mt-1 pl-7 text-xs leading-5 text-muted"
                        >
                          {{ mission.modifier }}
                        </p>
                      </li>
                    </ol>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'archonHunt'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.archonHunt') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <TodoQuickAddButton :task="systemTaskBySource('archonHunt')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('archonHunt')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.archonHunt" class="space-y-3">
                    <div class="flex flex-wrap items-center gap-2 text-sm">
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{ remainingLabel(data.archonHunt.expiry) }}
                      </UBadge>
                      <span class="text-muted">
                        {{ t('worldstate.sortie.boss') }}{{ colon }}
                        <span class="text-highlighted">
                          {{ data.archonHunt.boss ?? t('worldstate.notAvailable') }}
                        </span>
                      </span>
                      <span v-if="data.archonHunt.faction" class="inline-flex items-center gap-1.5">
                        <span class="text-muted">
                          {{ t('worldstate.sortie.faction') }}{{ colon }}
                        </span>
                        <WorldStateFactionBadge
                          :icon="factionIcon(data.archonHunt.faction, data.archonHunt.factionKey)"
                          :label="factionBadgeLabel(data.archonHunt.faction, data.archonHunt.factionKey)"
                        />
                      </span>
                    </div>
                    <ol class="space-y-2">
                      <li
                        v-for="(mission, index) in data.archonHunt.missions"
                        :key="`${mission.nodeKey}-${index}`"
                        class="flex items-center gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                      >
                        <span
                          class="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-semibold text-primary"
                        >
                          {{ index + 1 }}
                        </span>
                        <span class="font-medium text-highlighted">{{ mission.missionType }}</span>
                        <span
                          v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                          class="shrink-0 rounded-full bg-elevated/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted"
                        >
                          {{ t('worldstate.bounty.levels', { min: mission.minEnemyLevel, max: mission.maxEnemyLevel }) }}
                        </span>
                        <span class="ml-auto min-w-0 truncate text-xs text-muted">
                          {{ mission.node }}
                        </span>
                      </li>
                    </ol>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'arbitration'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.arbitration') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <TodoQuickAddButton :task="systemTaskBySource('arbitration')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('arbitration')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.arbitration" class="space-y-3 text-sm">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-highlighted">
                        {{ data.arbitration.node }}
                      </span>
                      <UBadge color="warning" variant="soft" size="sm">
                        {{ remainingLabel(data.arbitration.expiry) }}
                      </UBadge>
                    </div>
                    <dl class="grid grid-cols-2 gap-2 text-xs">
                      <div class="rounded-lg border border-default p-2.5">
                        <dt class="text-muted">{{ t('worldstate.arbitration.missionType') }}</dt>
                        <dd class="mt-1 font-medium text-highlighted">
                          {{ data.arbitration.missionType }}
                        </dd>
                      </div>
                      <div class="rounded-lg border border-default p-2.5">
                        <dt class="text-muted">{{ t('worldstate.arbitration.faction') }}</dt>
                        <dd class="mt-1 flex items-center">
                          <WorldStateFactionBadge
                            :icon="factionIcon(data.arbitration.faction)"
                            :label="factionBadgeLabel(data.arbitration.faction)"
                          />
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'bounties'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.bounties') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <UBadge
                          v-if="data.bounties[0]"
                          color="neutral"
                          variant="soft"
                          size="sm"
                        >
                          {{ remainingLabel(data.bounties[0].expiry) }}
                        </UBadge>
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('bounty:cetus')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.bounties.length" class="flex flex-wrap gap-1.5">
                    <button
                      v-for="group in data.bounties"
                      :key="group.hubId"
                      type="button"
                      class="rounded-full border border-default px-2.5 py-1 text-xs text-toned transition-colors hover:border-primary/40 hover:text-primary"
                      @click="selectView(`bounty:${group.hubId}`)"
                    >
                      {{ t(`worldstate.bounty.hubs.${group.hubId}`) }} · {{ group.jobs.length }}
                    </button>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'voidTrader'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.voidTrader') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <UBadge
                          v-if="data.voidTrader"
                          :color="data.voidTrader.active ? 'success' : 'neutral'"
                          variant="soft"
                          size="sm"
                        >
                          {{ traderStatus(data.voidTrader) }}
                        </UBadge>
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('voidTrader')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.voidTrader" class="space-y-2 text-sm">
                    <div class="font-semibold text-highlighted">
                      {{ data.voidTrader.character }}
                    </div>
                    <p class="text-toned">{{ data.voidTrader.location }}</p>
                    <dl class="grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt class="text-muted">{{ t('worldstate.voidTrader.arrival') }}</dt>
                        <dd class="mt-0.5 text-highlighted">
                          {{ formatDateTime(data.voidTrader.activation) }}
                        </dd>
                      </div>
                      <div>
                        <dt class="text-muted">{{ t('worldstate.voidTrader.departure') }}</dt>
                        <dd class="mt-0.5 text-highlighted">
                          {{ formatDateTime(data.voidTrader.expiry) }}
                        </dd>
                      </div>
                    </dl>
                    <p class="text-xs text-muted">{{ traderTimeLabel(data.voidTrader) }}</p>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'darvo'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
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
                          @click="selectView('darvo')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.darvo" class="space-y-3 text-sm">
                    <div class="flex flex-wrap items-baseline gap-3">
                      <span class="font-semibold text-highlighted">{{ data.darvo.item }}</span>
                      <span class="inline-flex items-center gap-1 text-muted">
                        <img src="/worldstate/rewards/platinum.webp" alt="" class="size-4 object-contain" />
                        <span class="line-through">
                          {{ t('worldstate.darvo.originalPrice', { price: data.darvo.originalPrice }) }}
                        </span>
                      </span>
                      <span class="inline-flex items-center gap-1 font-medium text-success">
                        <img src="/worldstate/rewards/platinum.webp" alt="" class="size-4 object-contain" />
                        <span>
                          {{ t('worldstate.darvo.salePrice', { price: data.darvo.salePrice }) }}
                        </span>
                      </span>
                    </div>
                    <div>
                      <div class="h-2 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full bg-primary"
                          :style="{ width: `${darvoSoldPercent()}%` }"
                        />
                      </div>
                      <div class="mt-1 flex justify-between text-xs text-muted">
                        <span>
                          {{ t('worldstate.darvo.sold', { sold: data.darvo.sold, total: data.darvo.total }) }}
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
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <h3 class="font-semibold text-highlighted">
                          {{ t('worldstate.panels.items.nightwave') }}
                        </h3>
                        <UBadge v-if="data.nightwave?.season" color="secondary" variant="soft" size="sm">
                          {{ t('worldstate.nightwave.season', { season: data.nightwave.season }) }}
                        </UBadge>
                        <span v-if="data.nightwave?.expiry" class="text-xs text-muted">
                          {{ t('worldstate.nightwave.seasonEnd') }}{{ colon }} {{ remainingLabel(data.nightwave.expiry) }}
                        </span>
                      </div>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('nightwave')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div v-if="data.nightwave && data.nightwave.activeChallenges.length" class="space-y-2">
                    <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{{ t('worldstate.nightwave.daily') }}{{ colon }} {{ data.nightwave.activeChallenges.filter((challenge) => nightwaveBadge(challenge) === 'daily').length }}</span>
                      <span>·</span>
                      <span>{{ t('worldstate.nightwave.weekly') }}{{ colon }} {{ data.nightwave.activeChallenges.filter((challenge) => nightwaveBadge(challenge) === 'weekly').length }}</span>
                      <span>·</span>
                      <span>{{ t('worldstate.nightwave.elite') }}{{ colon }} {{ data.nightwave.activeChallenges.filter((challenge) => nightwaveBadge(challenge) === 'elite').length }}</span>
                    </div>
                    <ul class="space-y-1.5">
                      <li
                        v-for="challenge in data.nightwave.activeChallenges.slice(0, 4)"
                        :key="challenge.id"
                        class="flex items-start justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                      >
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
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.steelPath') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <UBadge v-if="data.steelPath" color="warning" variant="soft" size="sm">
                          {{ remainingLabel(data.steelPath.expiry) }}
                        </UBadge>
                        <TodoQuickAddButton :task="systemTaskBySource('steelPathShop')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('steelPath')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.steelPath" class="space-y-3 text-sm">
                    <div v-if="data.steelPath.currentReward" class="rounded-lg border border-default p-3">
                      <div class="text-xs text-muted">
                        {{ t('worldstate.steelPath.currentReward') }}
                      </div>
                      <div class="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                        <span class="font-semibold text-highlighted">
                          {{ data.steelPath.currentReward.name }}
                        </span>
                        <span class="text-xs text-muted">
                          {{ t('worldstate.steelPath.cost', { cost: data.steelPath.currentReward.cost }) }}
                        </span>
                      </div>
                    </div>
                    <div v-if="data.steelPath.incursions?.nodes.length">
                      <div class="text-xs text-muted">{{ t('worldstate.steelPath.incursions') }}</div>
                      <ul class="mt-1.5 flex flex-wrap gap-1.5">
                        <li
                          v-for="node in data.steelPath.incursions.nodes"
                          :key="node.nodeKey"
                          class="rounded-md border border-default px-2 py-1 text-xs text-toned"
                        >
                          {{ node.missionType }} · {{ node.nodeName }}
                        </li>
                      </ul>
                    </div>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'archimedea'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.archimedea') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('archimedea:deep')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div v-if="data.archimedea.length" class="space-y-2">
                    <div
                      v-for="entry in data.archimedea"
                      :key="entry.id"
                      class="rounded-lg border border-default p-3 text-sm"
                    >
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
                        class="mt-1.5 flex flex-wrap items-center gap-1.5"
                      >
                        <WorldStateFactionBadge
                          v-for="faction in archimedeaFactions(entry.missions)"
                          :key="faction.factionKey || faction.faction"
                          :icon="factionIcon(faction.faction, faction.factionKey)"
                          :label="factionBadgeLabel(faction.faction, faction.factionKey)"
                        />
                      </div>
                      <div
                        v-if="entry.personalModifiers.length"
                        class="mt-2 rounded-md border border-default/70 bg-elevated/20 px-2.5 py-1.5 text-xs text-muted"
                      >
                        {{ t('worldstate.archimedea.personalModifiers') }}{{ colon }}
                        <span class="text-toned">
                          {{ entry.personalModifiers.map((modifier) => modifier.name).join(' · ') }}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'syndicates'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.syndicates') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('syndicates')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div v-if="data.syndicates.length" class="grid gap-2 sm:grid-cols-2">
                    <div
                      v-for="mission in data.syndicates"
                      :key="mission.id"
                      class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                    >
                      <WorldStateFactionBadge
                        :icon="syndicateIcon(mission.syndicateKey, mission.syndicate)"
                        :label="mission.syndicate"
                      />
                      <span class="shrink-0 text-xs text-muted">
                        {{ mission.nodes.length }}
                      </span>
                    </div>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.syndicates.empty') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'descendia'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.descendia') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <UBadge v-if="data.descendia" color="neutral" variant="soft" size="sm">
                          {{ remainingLabel(data.descendia.expiry) }}
                        </UBadge>
                        <TodoQuickAddButton :task="systemTaskBySource('descendia')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('descendia')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.descendia" class="space-y-3">
                    <div class="flex flex-wrap gap-1.5">
                      <UBadge
                        v-for="challenge in data.descendia.challenges.slice(0, 6)"
                        :key="challenge.index"
                        color="neutral"
                        variant="soft"
                        size="sm"
                      >
                        {{ challenge.index }} · {{ descendiaTypeLabel(challenge.typeKey, challenge.type) }}
                      </UBadge>
                      <UBadge
                        v-if="data.descendia.challenges.length > 6"
                        color="primary"
                        variant="soft"
                        size="sm"
                      >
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
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.clanWeekly') }}
                      </h3>
                      <div class="flex items-center gap-1.5">
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ remainingLabel(data.clanWeekly.expiresAt ?? data.world.weeklyReset) }}
                        </UBadge>
                        <TodoQuickAddButton :task="systemTaskBySource('clanWeekly')" />
                        <UButton
                          variant="link"
                          color="primary"
                          size="sm"
                          class="px-0"
                          @click="selectView('clanWeekly')"
                        >
                          {{ t('worldstate.panels.viewDetail') }}
                        </UButton>
                      </div>
                    </div>
                  </template>
                  <div v-if="data.clanWeekly.weeks.length" class="space-y-2">
                    <div
                      v-for="(week, weekIndex) in data.clanWeekly.weeks"
                      :key="`${week.week ?? 'week'}-${weekIndex}`"
                      class="rounded-lg border border-default p-3 text-sm"
                    >
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span class="font-medium text-highlighted">
                          {{ clanWeekHeading(week.week, weekIndex) }}
                        </span>
                        <UBadge v-if="week.week !== null" color="neutral" variant="soft" size="sm">
                          {{ t('worldstate.clanWeekly.weekNumber', { week: week.week }) }}
                        </UBadge>
                        <span class="text-xs text-muted">
                          {{ t('worldstate.clanWeekly.bonusRegion') }}{{ colon }}
                        </span>
                        <span class="text-xs font-medium text-highlighted">
                          {{ week.bonusRegion }}
                        </span>
                      </div>
                      <ul v-if="week.rewards.length" class="mt-2 space-y-1.5">
                        <li
                          v-for="(reward, rewardIndex) in week.rewards"
                          :key="`${reward.uniqueName}-${rewardIndex}`"
                          class="flex items-center justify-between gap-2 text-xs"
                        >
                          <span class="flex min-w-0 items-center gap-2">
                            <WorldStateItemIcon :src="reward.iconUrl" :alt="reward.name" size="sm" />
                            <span class="truncate text-toned">{{ reward.name }}</span>
                          </span>
                          <span class="shrink-0 text-muted">
                            ×{{ formatClanWeeklyCount(reward.count) }}
                          </span>
                        </li>
                      </ul>
                    </div>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.clanWeekly.empty') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'sentient'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.sentient') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('sentient')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div v-if="data.sentientOutpost" class="space-y-2 text-sm">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-highlighted">
                        {{ data.sentientOutpost.node }}
                      </span>
                      <UBadge
                        :color="data.sentientOutpost.active ? 'success' : 'neutral'"
                        variant="soft"
                        size="sm"
                      >
                        {{
                          data.sentientOutpost.active
                            ? t('worldstate.sentient.active')
                            : t('worldstate.sentient.inactive')
                        }}
                      </UBadge>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span>{{ data.sentientOutpost.missionType }}</span>
                      <span>·</span>
                      <WorldStateFactionBadge
                        :icon="factionIcon(data.sentientOutpost.faction)"
                        :label="factionBadgeLabel(data.sentientOutpost.faction)"
                      />
                    </div>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.sentient.empty') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'alerts'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.alerts') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('alertsInvasions')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <ul v-if="data.alerts.length" class="space-y-2">
                    <li
                      v-for="alert in data.alerts.slice(0, 3)"
                      :key="alert.id"
                      class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                    >
                      <span class="min-w-0 truncate text-highlighted">{{ alert.description }}</span>
                      <UBadge color="warning" variant="soft" size="sm" class="shrink-0">
                        {{ remainingLabel(alert.expiry) }}
                      </UBadge>
                    </li>
                  </ul>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.alerts.empty') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'invasions'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.invasions') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('alertsInvasions')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <ul v-if="data.invasions.length" class="space-y-2">
                    <li
                      v-for="invasion in data.invasions.slice(0, 3)"
                      :key="invasion.id"
                      class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                    >
                      <span class="min-w-0 truncate text-highlighted">
                        {{ invasion.description }} · {{ invasion.node }}
                      </span>
                      <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                        {{ invasionProgress(invasion.completion) }}
                      </UBadge>
                    </li>
                  </ul>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.invasions.empty') }}</p>
                </UCard>

                <UCard
                  v-else-if="panel === 'events'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.events') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('events')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div class="space-y-2">
                    <div
                      v-if="data.globalUpgrades.length"
                      class="space-y-1.5"
                      data-testid="global-upgrades-card"
                    >
                      <div class="text-xs font-medium text-muted">
                        {{ t('worldstate.events.globalUpgrades') }}
                      </div>
                      <div
                        v-for="upgrade in data.globalUpgrades"
                        :key="upgrade.id"
                        class="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
                      >
                        <span class="flex min-w-0 items-center gap-1.5">
                          <UIcon name="i-tabler-bolt" class="size-4 shrink-0 text-primary" />
                          <span class="min-w-0 truncate font-medium text-highlighted">
                            {{ globalUpgradeEffect(upgrade) }}
                          </span>
                        </span>
                        <UBadge v-if="upgrade.expiry" color="primary" variant="soft" size="sm" class="shrink-0">
                          {{ remainingLabel(upgrade.expiry) }}
                        </UBadge>
                      </div>
                    </div>
                    <div
                      v-if="data.constructionProgress"
                      class="space-y-2 rounded-lg border border-default px-3 py-2 text-sm"
                      data-testid="tactical-alerts-card"
                    >
                      <div class="text-xs font-medium text-muted">
                        {{ t('worldstate.events.tacticalAlerts') }}
                      </div>
                      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs">
                        <span class="text-toned">{{ t('worldstate.events.fomorian') }}</span>
                        <span class="tabular-nums text-muted">{{ data.constructionProgress.fomorianProgress }}%</span>
                        <div class="col-span-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div class="h-full rounded-full bg-danger" :style="{ width: `${clampPercent(data.constructionProgress.fomorianProgress)}%` }" />
                        </div>
                      </div>
                      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs">
                        <span class="text-toned">{{ t('worldstate.events.razorback') }}</span>
                        <span class="tabular-nums text-muted">{{ data.constructionProgress.razorbackProgress }}%</span>
                        <div class="col-span-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div class="h-full rounded-full bg-warning" :style="{ width: `${clampPercent(data.constructionProgress.razorbackProgress)}%` }" />
                        </div>
                      </div>
                    </div>
                    <ul v-if="data.events.length" class="space-y-2">
                      <li
                        v-for="event in data.events.slice(0, 3)"
                        :key="event.id"
                        class="rounded-lg border border-default px-3 py-2 text-sm"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="min-w-0 truncate font-medium text-highlighted">
                            {{ event.description }}
                          </span>
                          <UBadge v-if="event.expiry" color="warning" variant="soft" size="sm" class="shrink-0">
                            {{ remainingLabel(event.expiry) }}
                          </UBadge>
                        </div>
                        <div v-if="event.faction" class="mt-1.5">
                          <WorldStateFactionBadge
                            :icon="factionIcon(event.faction)"
                            :label="factionBadgeLabel(event.faction)"
                          />
                        </div>
                        <div v-if="event.maximumScore > 0" class="mt-2">
                          <div class="h-1.5 overflow-hidden rounded-full bg-elevated">
                            <div
                              class="h-full rounded-full bg-primary"
                              :style="{ width: `${eventProgress(event)}%` }"
                            />
                          </div>
                          <p class="mt-1 text-xs text-muted">
                            {{ t('worldstate.events.progress', { current: event.currentScore, max: event.maximumScore }) }}
                          </p>
                        </div>
                      </li>
                    </ul>
                    <p
                      v-if="!data.globalUpgrades.length && !data.events.length && !data.constructionProgress"
                      class="text-sm text-muted"
                    >
                      {{ t('worldstate.events.empty') }}
                    </p>
                  </div>
                </UCard>

                <UCard
                  v-else-if="panel === 'operations'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.operations') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('operations')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div class="space-y-3 text-sm">
                    <ul v-if="data.constructionProjects.length" class="space-y-1.5">
                      <li
                        v-for="project in data.constructionProjects"
                        :key="project.id"
                        class="rounded-lg border border-default px-3 py-2"
                      >
                        <div class="font-medium text-highlighted">{{ project.name }} · {{ project.node }}</div>
                        <div v-if="project.tasks.length" class="mt-1 text-xs text-muted">
                          {{ project.tasks.join(' · ') }}
                        </div>
                      </li>
                    </ul>
                    <p v-else class="text-sm text-muted">
                      {{ t('worldstate.operations.empty') }}
                    </p>
                  </div>
                </UCard>

                <UCard
                  v-else-if="panel === 'conclave'"
                  class="rounded-2xl border-default/70 bg-elevated/15 shadow-sm"
                  :data-testid="`worldstate-panel-card-${panel}`"
                >
                  <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.panels.items.conclave') }}
                      </h3>
                      <UButton
                        variant="link"
                        color="primary"
                        size="sm"
                        class="px-0"
                        @click="selectView('conclave')"
                      >
                        {{ t('worldstate.panels.viewDetail') }}
                      </UButton>
                    </div>
                  </template>
                  <div v-if="data.conclaveChallenges.length" class="space-y-2">
                    <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{{ t('worldstate.conclave.daily') }}{{ colon }} {{ data.conclaveChallenges.filter((challenge) => challenge.isDaily).length }}</span>
                      <span>·</span>
                      <span>{{ t('worldstate.conclave.weekly') }}{{ colon }} {{ data.conclaveChallenges.filter((challenge) => !challenge.isDaily && !challenge.isRoot).length }}</span>
                    </div>
                    <ul class="space-y-1.5">
                      <li
                        v-for="challenge in data.conclaveChallenges.filter((entry) => !entry.isRoot).slice(0, 3)"
                        :key="challenge.id"
                        class="flex items-start justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                      >
                        <span class="min-w-0 truncate text-toned">{{ challenge.title }}</span>
                        <span class="shrink-0 text-xs text-muted">
                          {{ conclaveCategoryLabel(challenge.categoryKey, challenge.category) }}
                        </span>
                      </li>
                    </ul>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.conclave.empty') }}</p>
                </UCard>

              </template>
            </div>

            <UCard v-else data-testid="worldstate-custom-empty">
              <p class="text-sm text-muted">{{ t('worldstate.panels.empty') }}</p>
            </UCard>
          </template>

          <template v-else>
            <div class="min-w-0">
              <h2 class="text-xl font-bold tracking-tight text-highlighted">
                {{ activeNavItem?.label ?? t('worldstate.title') }}
              </h2>
              <p class="mt-1 text-sm text-muted">{{ activeDescription }}</p>
            </div>

            <UCard v-if="activeView === 'cycles'">
              <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <article
                  v-for="item in basicCycles"
                  :key="item.key"
                  class="overflow-hidden rounded-2xl border bg-default transition-shadow hover:shadow-md"
                  :style="{
                    borderColor: `${cycleAccent(item.cycle.state).color}55`,
                    background: `radial-gradient(120% 90% at 100% 0%, ${cycleAccent(item.cycle.state).color}1c 0%, transparent 55%)`,
                  }"
                  :data-testid="`worldstate-cycle-detail-${item.key}`"
                >
                  <div class="relative h-24 overflow-hidden sm:h-28">
                    <img
                      :src="cycleImage(item.key)"
                      alt=""
                      loading="lazy"
                      class="h-full w-full object-cover"
                    />
                    <div
                      class="pointer-events-none absolute inset-0"
                      style="background: linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(8,10,14,0.78) 100%)"
                    />
                    <span
                      class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur"
                    >
                      <span
                        class="size-1.5 animate-pulse rounded-full"
                        :style="{ backgroundColor: cycleAccent(item.cycle.state).color }"
                      />
                      {{ t('worldstate.cycles.live') }}
                    </span>
                    <h3 class="absolute bottom-2 left-3 text-base font-semibold text-white drop-shadow">
                      {{ t(`worldstate.cycles.${item.key}`) }}
                    </h3>
                  </div>
                  <div class="p-4">
                    <div class="flex items-center justify-between gap-2">
                      <span
                        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold"
                        :style="{
                          backgroundColor: `${cycleAccent(item.cycle.state).color}22`,
                          color: cycleAccent(item.cycle.state).color,
                          boxShadow: `inset 0 0 0 1px ${cycleAccent(item.cycle.state).color}66`,
                        }"
                      >
                        <img
                          v-if="cycleAccent(item.cycle.state).image"
                          :src="cycleAccent(item.cycle.state).image"
                          alt=""
                          class="size-[18px] shrink-0 object-contain"
                        />
                        <UIcon
                          v-else-if="cycleAccent(item.cycle.state).icon"
                          :name="cycleAccent(item.cycle.state).icon || ''"
                          class="size-4"
                        />
                        {{ cycleStateLabel(item.cycle.state) }}
                      </span>
                      <span class="inline-flex items-center gap-1 text-xs text-muted">
                        <UIcon name="i-tabler-hourglass" class="size-3.5" />
                        {{ t('worldstate.cycles.countdown') }}
                      </span>
                    </div>
                    <div class="mt-3 text-2xl font-semibold tabular-nums text-highlighted">
                      {{ remainingLabel(item.cycle.expiry) }}
                    </div>
                    <div class="mt-1 text-xs text-muted">
                      {{ t('worldstate.cycles.nextChange') }}：{{ formatDateTime(item.cycle.expiry) }}
                    </div>
                    <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                      <div
                        class="h-full rounded-full transition-all duration-700"
                        :style="{
                          width: `${cycleProgress(item.cycle)}%`,
                          backgroundColor: cycleAccent(item.cycle.state).color,
                        }"
                      />
                    </div>
                  </div>
                </article>

                <article
                  class="overflow-hidden rounded-2xl border bg-default transition-shadow hover:shadow-md sm:col-span-2 xl:col-span-3"
                  :style="{
                    borderColor: `${cycleAccent(data.cycles.duviri.state).color}55`,
                    background: `radial-gradient(120% 90% at 100% 0%, ${cycleAccent(data.cycles.duviri.state).color}1c 0%, transparent 55%)`,
                  }"
                  data-testid="worldstate-cycle-detail-duviri"
                >
                  <div class="grid sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
                    <div class="relative h-28 overflow-hidden sm:h-auto">
                      <img
                        :src="cycleImage('duviri')"
                        alt=""
                        loading="lazy"
                        class="h-full w-full object-cover"
                      />
                      <div
                        class="pointer-events-none absolute inset-0"
                        style="background: linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(8,10,14,0.72) 100%)"
                      />
                      <span
                        class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur"
                      >
                        <span
                          class="size-1.5 animate-pulse rounded-full"
                          :style="{ backgroundColor: cycleAccent(data.cycles.duviri.state).color }"
                        />
                        {{ t('worldstate.cycles.live') }}
                      </span>
                      <h3 class="absolute bottom-2 left-3 text-base font-semibold text-white drop-shadow">
                        {{ t('worldstate.cycles.duviri') }}
                      </h3>
                    </div>
                    <div class="p-4">
                      <div class="flex flex-wrap items-center justify-between gap-3">
                        <span
                          class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold"
                          :style="{
                            backgroundColor: `${cycleAccent(data.cycles.duviri.state).color}22`,
                            color: cycleAccent(data.cycles.duviri.state).color,
                            boxShadow: `inset 0 0 0 1px ${cycleAccent(data.cycles.duviri.state).color}66`,
                          }"
                        >
                          <img
                            v-if="cycleAccent(data.cycles.duviri.state).image"
                            :src="cycleAccent(data.cycles.duviri.state).image"
                            alt=""
                            class="size-[18px] shrink-0 object-contain"
                          />
                          <UIcon
                            v-else-if="cycleAccent(data.cycles.duviri.state).icon"
                            :name="cycleAccent(data.cycles.duviri.state).icon || ''"
                            class="size-4"
                          />
                          {{ cycleStateLabel(data.cycles.duviri.state) }}
                        </span>
                        <div class="text-right">
                          <div class="inline-flex items-center gap-1 text-xs text-muted">
                            <UIcon name="i-tabler-hourglass" class="size-3.5" />
                            {{ t('worldstate.cycles.countdown') }}
                          </div>
                          <div class="text-2xl font-semibold tabular-nums text-highlighted">
                            {{ remainingLabel(data.cycles.duviri.expiry) }}
                          </div>
                          <div class="text-xs text-muted">
                            {{ t('worldstate.cycles.nextChange') }}：{{ formatDateTime(data.cycles.duviri.expiry) }}
                          </div>
                        </div>
                      </div>
                      <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full transition-all duration-700"
                          :style="{
                            width: `${cycleProgress(data.cycles.duviri)}%`,
                            backgroundColor: cycleAccent(data.cycles.duviri.state).color,
                          }"
                        />
                      </div>
                      <div class="mt-3 grid gap-2.5 sm:grid-cols-2">
                        <div
                          v-for="choice in data.cycles.duviri.choices"
                          :key="choice.categoryKey"
                          class="rounded-lg border border-default bg-elevated/25 p-3"
                        >
                          <div class="text-xs uppercase tracking-wide text-muted">
                            {{
                              choice.categoryKey === 'EXC_NORMAL'
                                ? t('worldstate.cycles.normal')
                                : t('worldstate.cycles.hard')
                            }}
                          </div>
                          <div class="mt-1 text-sm text-highlighted">
                            {{ choice.choices.join(' · ') }}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </UCard>

            <UCard v-else-if="activeBountyHubId" data-testid="bounty-hub">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ activeBountyLabel }}</h3>
                  <UBadge v-if="activeBountyGroup" color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(activeBountyGroup.expiry) }}
                  </UBadge>
                </div>
              </template>
              <ol v-if="activeBountyGroup" class="space-y-3">
                <li
                  v-for="(job, index) in activeBountyGroup.jobs"
                  :key="job.id"
                  class="rounded-lg border border-default p-3"
                  :data-testid="`bounty-job-${job.id}`"
                >
                  <button
                    type="button"
                    class="flex w-full items-start justify-between gap-3 text-left"
                    :aria-expanded="isBountyJobExpanded(job.id)"
                    :aria-controls="`bounty-job-panel-${job.id}`"
                    :data-testid="`bounty-job-toggle-${job.id}`"
                    @click="toggleBountyJob(job.id)"
                  >
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs font-medium uppercase tracking-wide text-muted">
                          {{ t('worldstate.bounty.index', { n: index + 1 }) }}
                        </span>
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ t('worldstate.bounty.levels', { min: job.minLevel, max: job.maxLevel }) }}
                        </UBadge>
                        <UBadge v-if="job.isVault" color="secondary" variant="soft" size="sm">
                          {{ t('worldstate.bounty.vault') }}
                        </UBadge>
                        <UBadge v-if="job.masteryReq" color="neutral" variant="soft" size="sm">
                          {{ t('worldstate.bounty.masteryReq', { mr: job.masteryReq }) }}
                        </UBadge>
                        <UBadge v-if="job.endless" color="primary" variant="soft" size="sm">
                          {{ t('worldstate.bounty.endless') }}
                        </UBadge>
                        <UBadge v-if="job.steelPathBonus" color="warning" variant="soft" size="sm">
                          {{ t('worldstate.bounty.steelPathBonus', { bonus: job.steelPathBonus }) }}
                        </UBadge>
                        <UBadge
                          v-if="job.stageStandings.length"
                          color="primary"
                          variant="soft"
                          size="sm"
                        >
                          {{ t('worldstate.bounty.stageCount', { count: job.stageStandings.length }) }}
                        </UBadge>
                      </div>
                      <div class="mt-1.5 font-medium text-highlighted">{{ jobName(job) }}</div>
                      <p v-if="jobDescription(job)" class="mt-1 text-xs leading-5 text-muted">
                        {{ jobDescription(job) }}
                      </p>
                      <div
                        v-if="job.nodeName || job.allyName"
                        class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-toned"
                      >
                        <span v-if="job.nodeName">
                          {{ job.nodeName
                          }}<template v-if="job.nodeMissionType"> · {{ job.nodeMissionType }}</template>
                        </span>
                        <span v-if="job.allyName">
                          {{ t('worldstate.bounty.ally', { name: job.allyName }) }}
                        </span>
                      </div>
                    </div>
                    <UIcon
                      :name="
                        isBountyJobExpanded(job.id)
                          ? 'i-tabler-chevron-up'
                          : 'i-tabler-chevron-down'
                      "
                      class="mt-1 size-4 shrink-0 text-muted"
                    />
                  </button>

                  <div
                    v-if="isBountyJobExpanded(job.id)"
                    :id="`bounty-job-panel-${job.id}`"
                    class="mt-3 space-y-4 border-t border-default pt-3"
                    :data-testid="`bounty-job-details-${job.id}`"
                  >
                    <div>
                      <div class="flex items-center justify-between gap-2">
                        <h4 class="text-xs font-semibold uppercase tracking-wide text-muted">
                          {{ t('worldstate.bounty.stages') }}
                        </h4>
                        <span v-if="job.stageStandings.length" class="text-xs text-muted">
                          {{ t('worldstate.bounty.stageCount', { count: job.stageStandings.length }) }}
                        </span>
                      </div>
                      <ol
                        v-if="job.stageStandings.length"
                        class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
                      >
                        <li
                          v-for="(standing, stageIndex) in job.stageStandings"
                          :key="stageIndex"
                          class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-xs"
                        >
                          <span class="font-medium text-highlighted">
                            {{ t('worldstate.bounty.stageNumber', { n: stageIndex + 1 }) }}
                          </span>
                          <span class="tabular-nums text-muted">
                            {{ t('worldstate.bounty.stageStanding', { value: standing }) }}
                          </span>
                        </li>
                      </ol>
                      <p v-else class="mt-2 text-xs text-muted">
                        {{ t('worldstate.bounty.noStages') }}
                      </p>
                    </div>

                    <div>
                      <h4 class="text-xs font-semibold uppercase tracking-wide text-muted">
                        {{ t('worldstate.bounty.rewards') }}
                      </h4>
                      <div v-if="job.rewards.length" class="mt-2 space-y-3">
                        <div
                          v-for="rotation in job.rewards"
                          :key="rotation.rotation"
                          class="space-y-1.5"
                        >
                          <div class="flex items-center justify-between gap-2 text-xs">
                            <span class="font-medium text-toned">
                              {{ bountyRotationLabel(rotation.rotation) }}
                            </span>
                            <span class="text-muted">{{ rotation.drops.length }}</span>
                          </div>
                          <WorldStateRewardTable
                            :rewards="rotation.drops"
                            :empty-label="t('worldstate.bounty.noRewards')"
                          />
                        </div>
                      </div>
                      <p v-else class="mt-2 text-xs text-muted">
                        {{ t('worldstate.bounty.noRewards') }}
                      </p>
                    </div>
                  </div>
                </li>
              </ol>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'sortie'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.sortie') }}</h3>
                  <TodoQuickAddButton :task="systemTaskBySource('sortie')" />
                </div>
              </template>
              <div v-if="data.sortie" class="space-y-4">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(data.sortie.expiry) }}
                  </UBadge>
                  <span class="text-muted">
                    {{ t('worldstate.sortie.boss') }}{{ colon }}
                    <span class="text-highlighted">
                      {{ data.sortie.boss ?? t('worldstate.notAvailable') }}
                    </span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="text-muted">
                      {{ t('worldstate.sortie.faction') }}{{ colon }}
                    </span>
                    <WorldStateFactionBadge
                      :icon="factionIcon(data.sortie.faction)"
                      :label="factionBadgeLabel(data.sortie.faction, data.sortie.factionKey)"
                    />
                  </span>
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
                    <div
                      v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                      class="mt-1 text-xs tabular-nums text-muted"
                    >
                      {{ t('worldstate.bounty.levels', { min: mission.minEnemyLevel, max: mission.maxEnemyLevel }) }}
                    </div>
                    <div v-if="mission.modifier" class="mt-2 text-sm text-muted">
                      <span class="font-medium text-highlighted">{{ mission.modifier }}</span>
                      <p v-if="mission.modifierDescription" class="mt-1 text-xs leading-5">
                        {{ mission.modifierDescription }}
                      </p>
                    </div>
                  </li>
                </ol>
                <div data-testid="sortie-rewards">
                  <h4 class="mb-2 text-sm font-medium text-highlighted">
                    {{ t('worldstate.rewards.pool') }}
                  </h4>
                  <WorldStateRewardTable :rewards="data.sortie.rewards" />
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'syndicates'">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.syndicates') }}</h3>
              </template>
              <div v-if="data.syndicates.length" class="space-y-3">
                <article
                  v-for="mission in data.syndicates"
                  :key="mission.id"
                  class="rounded-xl border border-default p-4"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="font-semibold text-highlighted">
                      <WorldStateFactionBadge
                        :icon="syndicateIcon(mission.syndicateKey, mission.syndicate)"
                        :label="mission.syndicate"
                      />
                    </h4>
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ remainingLabel(mission.expiry) }}
                    </UBadge>
                  </div>
                  <div class="mt-2 text-xs uppercase tracking-wide text-muted">
                    {{ t('worldstate.syndicates.missionNodes') }}
                  </div>
                  <ul class="mt-2 grid gap-2 sm:grid-cols-2">
                    <li
                      v-for="node in mission.nodes"
                      :key="node.nodeKey"
                      class="rounded-lg border border-default/70 bg-elevated/30 px-3 py-2 text-sm"
                    >
                      <WorldStateFactionBadge
                        :icon="syndicateIcon(mission.syndicateKey, mission.syndicate)"
                        :label="mission.syndicate"
                      />
                      <div class="mt-1.5 font-medium text-highlighted">{{ node.nodeName }}</div>
                      <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <span>{{ node.missionType }}</span>
                        <span
                          v-if="node.minEnemyLevel != null && node.maxEnemyLevel != null"
                          class="rounded-full bg-elevated/70 px-1.5 py-0.5 tabular-nums"
                        >
                          {{ t('worldstate.bounty.levels', { min: node.minEnemyLevel, max: node.maxEnemyLevel }) }}
                        </span>
                        <span
                          v-if="node.standing != null"
                          class="rounded-full bg-primary/10 px-1.5 py-0.5 font-medium tabular-nums text-primary"
                        >
                          {{ t('worldstate.syndicates.standing', { value: node.standing }) }}
                        </span>
                      </div>
                    </li>
                  </ul>
                </article>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.syndicates.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'archonHunt'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.archonHunt') }}</h3>
                  <TodoQuickAddButton :task="systemTaskBySource('archonHunt')" />
                </div>
              </template>
              <div v-if="data.archonHunt" class="space-y-4">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(data.archonHunt.expiry) }}
                  </UBadge>
                  <span class="text-muted">
                    {{ t('worldstate.archonHunt.boss') }}{{ colon }}
                    <span class="text-highlighted">
                      {{ data.archonHunt.boss ?? t('worldstate.notAvailable') }}
                    </span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="text-muted">
                      {{ t('worldstate.archonHunt.faction') }}{{ colon }}
                    </span>
                    <WorldStateFactionBadge
                      :icon="factionIcon(data.archonHunt.faction)"
                      :label="factionBadgeLabel(data.archonHunt.faction, data.archonHunt.factionKey)"
                    />
                  </span>
                </div>
                <div
                  v-if="data.archonHunt.archonShard"
                  class="rounded-xl border border-default bg-elevated/25 p-3.5"
                  data-testid="archon-shard"
                >
                  <div class="text-xs font-medium uppercase tracking-wide text-muted">
                    {{ t('worldstate.archonHunt.guaranteedShard') }}
                  </div>
                  <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span class="font-semibold text-highlighted">
                      {{ data.archonHunt.archonShard.name }}
                    </span>
                    <UBadge color="secondary" variant="soft" size="sm">
                      {{ t('worldstate.archonHunt.tauforgedChance', { chance: data.archonHunt.archonShard.tauforgedChance }) }}
                    </UBadge>
                  </div>
                  <p class="mt-1 text-xs text-muted">
                    {{ data.archonHunt.archonShard.tauforgedName }}
                  </p>
                </div>
                <ol class="grid gap-3 md:grid-cols-3">
                  <li
                    v-for="(mission, index) in data.archonHunt.missions"
                    :key="`${mission.nodeKey}-${index}`"
                    class="rounded-xl border border-default p-3.5"
                  >
                    <div class="text-xs font-medium uppercase tracking-wide text-muted">
                      {{ t('worldstate.sortie.stage', { n: index + 1 }) }}
                    </div>
                    <div class="mt-1 font-semibold text-highlighted">{{ mission.missionType }}</div>
                    <div class="text-sm text-toned">{{ mission.node }}</div>
                    <div
                      v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                      class="mt-1 text-xs tabular-nums text-muted"
                    >
                      {{ t('worldstate.bounty.levels', { min: mission.minEnemyLevel, max: mission.maxEnemyLevel }) }}
                    </div>
                    <div v-if="mission.modifier" class="mt-2 text-sm text-muted">
                      <span class="font-medium text-highlighted">{{ mission.modifier }}</span>
                      <p v-if="mission.modifierDescription" class="mt-1 text-xs leading-5">
                        {{ mission.modifierDescription }}
                      </p>
                    </div>
                  </li>
                </ol>
                <div data-testid="archon-rewards">
                  <h4 class="mb-2 text-sm font-medium text-highlighted">
                    {{ t('worldstate.rewards.pool') }}
                  </h4>
                  <WorldStateRewardTable :rewards="data.archonHunt.rewards" />
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <template v-else-if="activeArchimedeaType">
              <UCard>
                <template #header>
                  <h3 class="font-semibold text-highlighted">{{ activeNavItem?.label }}</h3>
                </template>
                <div v-if="data.archimedea.length" class="space-y-4">
                  <template
                    v-for="entry in data.archimedea"
                    :key="entry.id"
                  >
                    <article
                      v-if="entry.typeId === activeArchimedeaType"
                      class="rounded-xl border border-default p-4"
                    >
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="font-semibold text-highlighted">
                          {{ t(`worldstate.archimedea.${entry.typeId}`) }}
                        </h4>
                        <div class="flex flex-wrap items-center gap-1.5">
                          <UBadge color="neutral" variant="soft" size="sm">
                            {{ remainingLabel(entry.expiry) }}
                          </UBadge>
                          <TodoQuickAddButton
                            :task="systemTaskBySource(`archimedea.${entry.typeId}`)"
                          />
                        </div>
                      </div>
                      <div class="mt-3 space-y-3">
                        <div
                          v-if="entry.personalModifiers.length"
                          class="rounded-lg border border-default p-3 text-sm"
                          data-testid="archimedea-personal-modifiers"
                        >
                          <div class="text-xs font-semibold uppercase tracking-wide text-muted">
                            {{ t('worldstate.archimedea.personalModifiers') }}
                          </div>
                          <div class="mt-2 grid gap-2 sm:grid-cols-2">
                            <div
                              v-for="modifier in entry.personalModifiers"
                              :key="modifier.key"
                              class="rounded-md border border-default/70 bg-elevated/20 px-2.5 py-2 text-xs"
                            >
                              <div class="font-medium text-highlighted">{{ modifier.name }}</div>
                              <p class="mt-0.5 leading-5 text-muted">{{ modifier.description }}</p>
                            </div>
                          </div>
                        </div>
                        <div
                          v-for="(mission, index) in entry.missions"
                          :key="`${entry.id}-${index}`"
                          class="rounded-lg border border-default p-3 text-sm"
                        >
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-medium text-highlighted">
                              {{ mission.missionType }}
                            </span>
                            <WorldStateFactionBadge
                              :icon="factionIcon(mission.faction, mission.factionKey)"
                              :label="factionBadgeLabel(mission.faction, mission.factionKey)"
                            />
                          </div>
                          <div v-if="mission.deviation" class="mt-2 text-xs">
                            <span class="font-medium text-toned">
                              {{ t('worldstate.archimedea.deviation') }}{{ colon }}
                            </span>
                            <span class="text-highlighted">{{ mission.deviation.name }}</span>
                            <p class="mt-0.5 leading-5 text-muted">
                              {{ mission.deviation.description }}
                            </p>
                          </div>
                          <div v-if="mission.risks.length" class="mt-2 space-y-1.5">
                            <div class="text-xs font-medium text-toned">
                              {{ t('worldstate.archimedea.risks') }}
                            </div>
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
                      <div
                        v-if="entry.rewards.length"
                        class="mt-4 border-t border-default pt-3"
                        data-testid="archimedea-rewards"
                      >
                        <div class="flex flex-wrap items-center gap-2">
                          <h5 class="text-sm font-semibold text-highlighted">
                            {{ t('worldstate.archimedea.weeklyRewards') }}
                          </h5>
                          <span class="text-xs text-muted">
                            {{ t('worldstate.archimedea.weeklyResetNote') }}
                          </span>
                        </div>
                        <div class="mt-2 grid gap-2 sm:grid-cols-2">
                          <div
                            v-for="step in entry.rewards"
                            :key="`${step.threshold}-${step.tier}`"
                            class="rounded-lg border border-default/70 bg-elevated/20 p-2.5 text-xs"
                          >
                            <div class="flex flex-wrap items-center gap-1.5">
                              <UBadge color="primary" variant="soft" size="sm">
                                {{ step.threshold }}
                              </UBadge>
                              <span class="font-medium text-toned">{{ step.tier }}</span>
                            </div>
                            <div class="mt-1.5 flex flex-wrap gap-1">
                              <span
                                v-for="(item, itemIndex) in step.items"
                                :key="item"
                                class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pr-2.5 pl-1.5 text-xs text-toned"
                              >
                                <img
                                  v-if="step.itemIcons?.[itemIndex]"
                                  :src="step.itemIcons?.[itemIndex] || undefined"
                                  alt=""
                                  loading="lazy"
                                  class="size-5 shrink-0 object-contain"
                                />
                                <span>{{ item }}</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  </template>
                  <p
                    v-if="!data.archimedea.some((entry) => entry.typeId === activeArchimedeaType)"
                    class="text-sm text-muted"
                  >
                    {{ t('worldstate.notAvailable') }}
                  </p>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>
            </template>

            <UCard v-else-if="activeView === 'descendia'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.descendia') }}</h3>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge v-if="data.descendia" color="neutral" variant="soft" size="sm">
                      {{ remainingLabel(data.descendia.expiry) }}
                    </UBadge>
                    <TodoQuickAddButton :task="systemTaskBySource('descendia')" />
                  </div>
                </div>
              </template>
              <div v-if="data.descendia" class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-sm text-muted">
                    {{ t('worldstate.descendia.floors') }} · {{ data.descendia.challenges.length }}
                  </p>
                  <div
                    class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
                    role="group"
                    :aria-label="t('worldstate.descendia.difficultyLabel')"
                    data-testid="descendia-difficulty-switch"
                  >
                    <button
                      type="button"
                      class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                      :class="
                        descendiaDifficulty === 'normal'
                          ? 'bg-primary text-inverted shadow-sm'
                          : 'text-muted hover:text-highlighted'
                      "
                      :aria-pressed="descendiaDifficulty === 'normal'"
                      data-testid="descendia-difficulty-normal"
                      @click="descendiaDifficulty = 'normal'"
                    >
                      {{ t('worldstate.descendia.normalPath') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                      :class="
                        descendiaDifficulty === 'steelPath'
                          ? 'bg-warning text-inverted shadow-sm'
                          : 'text-muted hover:text-highlighted'
                      "
                      :aria-pressed="descendiaDifficulty === 'steelPath'"
                      data-testid="descendia-difficulty-steelPath"
                      @click="descendiaDifficulty = 'steelPath'"
                    >
                      {{ t('worldstate.descendia.steelPath') }}
                    </button>
                  </div>
                </div>
                <ol class="space-y-2" data-testid="descendia-floors">
                  <li
                    v-for="challenge in data.descendia.challenges"
                    :key="challenge.index"
                    class="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] lg:items-stretch"
                    :data-testid="`descendia-floor-${challenge.index}`"
                  >
                    <div class="h-full rounded-xl border border-default p-3.5">
                      <div class="flex flex-wrap items-center gap-2">
                        <span
                          class="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary"
                        >
                          {{ challenge.index }}
                        </span>
                        <span class="font-medium text-highlighted">
                          {{ descendiaChallengeLabel(challenge) }}
                        </span>
                        <WorldStateFactionBadge
                          v-if="descendiaFactionIcon(challenge)"
                          :icon="descendiaFactionIcon(challenge) || ''"
                          :label="descendiaFactionLabel(challenge)"
                        />
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ descendiaTypeLabel(challenge.typeKey, challenge.type) }}
                        </UBadge>
                        <UBadge
                          v-if="challenge.level"
                          color="primary"
                          variant="soft"
                          size="sm"
                        >
                          {{ challenge.level }}
                        </UBadge>
                      </div>
                      <div v-if="challenge.specs.length" class="mt-2 text-xs leading-5 text-muted">
                        <span class="font-medium text-toned">
                          {{ t('worldstate.descendia.specs') }}{{ colon }}
                        </span>
                        {{ challenge.specs.map((item) => descendiaItemLabel(item.key, item.name)).join(' · ') }}
                      </div>
                      <div v-if="challenge.auras.length" class="mt-1 text-xs leading-5 text-muted">
                        <span class="font-medium text-toned">
                          {{ t('worldstate.descendia.auras') }}{{ colon }}
                        </span>
                        {{ challenge.auras.map((item) => descendiaItemLabel(item.key, item.name)).join(' · ') }}
                      </div>
                    </div>
                    <div
                      v-if="descendiaFloorRewards(challenge.index).length"
                      class="flex items-stretch gap-2"
                      :data-testid="`descendia-floor-reward-${challenge.index}`"
                    >
                      <div
                        aria-hidden="true"
                        class="ml-1 w-3 shrink-0 rounded-r-md border-y-2 border-r-2 border-primary/50"
                      />
                      <div class="min-w-0 flex-1 space-y-1.5 rounded-xl border border-default/70 bg-elevated/20 p-2.5">
                        <div class="text-xs font-semibold text-highlighted">
                          {{ t('worldstate.descendia.floorReward', { n: challenge.index }) }}
                        </div>
                        <div
                          v-for="reward in descendiaFloorRewards(challenge.index)"
                          :key="`${reward.path}-${reward.tier}`"
                          class="space-y-1"
                        >
                          <div class="flex flex-wrap items-center gap-1.5">
                            <UBadge
                              :color="reward.path === 'steelPath' ? 'warning' : 'primary'"
                              variant="soft"
                              size="sm"
                            >
                              {{
                                reward.path === 'steelPath'
                                  ? t('worldstate.descendia.steelPath')
                                  : t('worldstate.descendia.normalPath')
                              }}
                            </UBadge>
                            <span class="text-xs font-medium text-toned">{{ reward.tier }}</span>
                          </div>
                          <div class="flex flex-wrap gap-1">
                            <span
                              v-for="(item, itemIndex) in reward.items"
                              :key="item"
                              class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pr-2.5 pl-1.5 text-xs text-toned"
                            >
                              <img
                                v-if="reward.itemIcons?.[itemIndex]"
                                :src="reward.itemIcons?.[itemIndex] || undefined"
                                alt=""
                                loading="lazy"
                                class="size-5 shrink-0 object-contain"
                              />
                              <span>{{ item }}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                </ol>
                <div
                  v-if="data.descendia.rewards"
                  class="border-t border-default pt-4"
                  data-testid="descendia-rewards"
                >
                  <div class="flex flex-wrap items-center gap-2">
                    <h4 class="text-sm font-semibold text-highlighted">
                      {{ t('worldstate.descendia.rewardsTitle') }} · {{ descendiaPathLabel }}
                    </h4>
                    <span class="text-xs text-muted">{{ t('worldstate.descendia.rewardsNote') }}</span>
                  </div>
                  <div class="mt-3 space-y-2">
                    <div
                      v-for="group in selectedDescendiaRewards"
                      :key="`${group.infernums}-${group.tier}`"
                      class="rounded-lg border border-default/70 bg-elevated/20 p-2.5 text-xs"
                      data-testid="descendia-rewards-group"
                    >
                      <div class="flex flex-wrap items-center gap-1.5">
                        <UBadge color="primary" variant="soft" size="sm">
                          {{ t('worldstate.descendia.infernums', { list: group.infernums }) }}
                        </UBadge>
                        <span class="font-medium text-toned">{{ group.tier }}</span>
                      </div>
                      <div class="mt-1.5 flex flex-wrap gap-1">
                        <span
                          v-for="(item, itemIndex) in group.items"
                          :key="item"
                          class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pr-2.5 pl-1.5 text-xs text-toned"
                        >
                          <img
                            v-if="group.itemIcons?.[itemIndex]"
                            :src="group.itemIcons?.[itemIndex] || undefined"
                            alt=""
                            loading="lazy"
                            class="size-5 shrink-0 object-contain"
                          />
                          <span>{{ item }}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.descendia.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'clanWeekly'" data-testid="clan-weekly-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.clanWeekly') }}
                  </h3>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      v-if="data.clanWeekly.expiresAt"
                      color="neutral"
                      variant="soft"
                      size="sm"
                    >
                      {{ remainingLabel(data.clanWeekly.expiresAt) }}
                    </UBadge>
                    <TodoQuickAddButton :task="systemTaskBySource('clanWeekly')" />
                  </div>
                </div>
              </template>
              <div v-if="data.clanWeekly.weeks.length" class="space-y-4">
                <p class="text-xs text-muted">
                  {{ t('worldstate.clanWeekly.note') }}
                  <template v-if="data.clanWeekly.updatedAt">
                    · {{ t('worldstate.clanWeekly.updatedAt', { time: formatDateTime(data.clanWeekly.updatedAt) }) }}
                  </template>
                </p>
                <article
                  v-for="(week, weekIndex) in data.clanWeekly.weeks"
                  :key="`${week.week ?? 'week'}-${weekIndex}`"
                  class="rounded-xl border border-default p-3 sm:p-4"
                  :data-testid="`clan-weekly-week-${weekIndex}`"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-sm font-semibold text-highlighted">
                        {{ clanWeekHeading(week.week, weekIndex) }}
                      </h4>
                      <UBadge v-if="week.week !== null" color="neutral" variant="soft" size="sm">
                        {{ t('worldstate.clanWeekly.weekNumber', { week: week.week }) }}
                      </UBadge>
                    </div>
                    <span class="text-xs text-muted">
                      {{ t('worldstate.clanWeekly.bonusRegion') }}
                    </span>
                  </div>
                  <p class="mt-1 text-base font-semibold text-highlighted">{{ week.bonusRegion }}</p>
                  <ul v-if="week.rewards.length" class="mt-3 space-y-2">
                    <li
                      v-for="(reward, rewardIndex) in week.rewards"
                      :key="`${reward.uniqueName}-${rewardIndex}`"
                      class="flex items-center gap-2.5 rounded-lg border border-default/70 bg-elevated/30 px-3 py-2"
                      :data-testid="`clan-weekly-reward-${weekIndex}-${rewardIndex}`"
                    >
                      <WorldStateItemIcon :src="reward.iconUrl" :alt="reward.name" size="md" />
                      <div class="min-w-0 flex-1">
                        <p class="text-sm font-medium text-highlighted">
                          {{
                            t('worldstate.clanWeekly.reward', {
                              count: formatClanWeeklyCount(reward.count),
                              item: reward.name,
                            })
                          }}
                        </p>
                        <p class="text-xs text-muted">
                          {{
                            t('worldstate.clanWeekly.threshold', {
                              points: formatClanWeeklyCount(reward.pointsRequired),
                            })
                          }}
                        </p>
                      </div>
                      <UBadge color="primary" variant="soft" size="sm" class="shrink-0 tabular-nums">
                        {{ clanWeeklyPercent(week.rewards, rewardIndex) != null ? `${clanWeeklyPercent(week.rewards, rewardIndex)}%` : '—' }}
                      </UBadge>
                    </li>
                  </ul>
                  <p v-else class="mt-3 text-sm text-muted">
                    {{ t('worldstate.clanWeekly.empty') }}
                  </p>
                </article>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.clanWeekly.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'steelPath'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.steelPath') }}</h3>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge v-if="data.steelPath" color="warning" variant="soft" size="sm">
                      {{ remainingLabel(data.steelPath.expiry) }}
                    </UBadge>
                    <TodoQuickAddButton :task="systemTaskBySource('steelPathIncursions')" />
                    <TodoQuickAddButton :task="systemTaskBySource('steelPathShop')" />
                  </div>
                </div>
              </template>
              <div v-if="data.steelPath" class="space-y-4">
                <div>
                  <h4 class="text-sm font-medium text-highlighted">
                    {{ t('worldstate.steelPath.incursions') }}
                  </h4>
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
                  <p v-else class="mt-2 text-sm text-muted">
                    {{ t('worldstate.steelPath.emptyIncursions') }}
                  </p>
                </div>

                <div class="border-t border-default pt-4">
                  <h4 class="mb-2 text-sm font-medium text-highlighted">
                    {{ t('worldstate.steelPath.shop') }}
                  </h4>
                  <WorldStateSteelPathShop :steel-path="data.steelPath" />
                  <p class="mt-2 text-xs text-muted">{{ t('worldstate.steelPath.shopNote') }}</p>
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'nightwave'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.nightwave') }}</h3>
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
                    <span v-if="data.nightwave?.expiry" class="text-xs text-muted">
                      {{ t('worldstate.nightwave.seasonEnd') }}{{ colon }} {{ remainingLabel(data.nightwave.expiry) }}
                    </span>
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
                        :color="
                          nightwaveBadge(challenge) === 'elite'
                            ? 'error'
                            : nightwaveBadge(challenge) === 'daily'
                              ? 'primary'
                              : 'neutral'
                        "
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

            <UCard v-else-if="activeView === 'voidTrader'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.voidTrader') }}</h3>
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
                <div class="text-lg font-semibold text-highlighted">
                  {{ data.voidTrader.character }}
                </div>
                <p class="text-toned">{{ data.voidTrader.location }}</p>
                <dl class="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.voidTrader.arrival') }}
                    </dt>
                    <dd class="text-highlighted">
                      {{ formatDateTime(data.voidTrader.activation) }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.voidTrader.departure') }}
                    </dt>
                    <dd class="text-highlighted">{{ formatDateTime(data.voidTrader.expiry) }}</dd>
                  </div>
                </dl>
                <p class="text-xs text-muted">{{ traderTimeLabel(data.voidTrader) }}</p>
                <div class="border-t border-default pt-3">
                  <WorldStateTraderInventory :items="data.voidTrader.inventory ?? []" />
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'vaultTrader'" data-testid="vault-trader-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.vaultTrader') }}</h3>
                  <UBadge
                    v-if="vaultTrader"
                    :color="vaultTrader.active ? 'success' : 'neutral'"
                    variant="soft"
                    size="sm"
                  >
                    {{ traderStatus(vaultTrader) }}
                  </UBadge>
                </div>
              </template>
              <div v-if="vaultTrader" class="space-y-3 text-sm">
                <div class="text-lg font-semibold text-highlighted">
                  {{ vaultTrader.character }}
                </div>
                <p class="text-toned">{{ vaultTrader.location }}</p>
                <dl class="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.voidTrader.arrival') }}
                    </dt>
                    <dd class="text-highlighted">{{ formatDateTime(vaultTrader.activation) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.voidTrader.departure') }}
                    </dt>
                    <dd class="text-highlighted">{{ formatDateTime(vaultTrader.expiry) }}</dd>
                  </div>
                </dl>
                <p class="text-xs text-muted">{{ traderTimeLabel(vaultTrader) }}</p>
                <p class="text-xs text-muted">{{ t('worldstate.shops.vaultCurrencyNote') }}</p>
                <div
                  v-if="vaultTrader.nextRotation"
                  class="rounded-xl border border-default bg-elevated/20 p-3.5"
                  data-testid="vault-next-rotation"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.shops.nextRotation') }}
                    </div>
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ t('worldstate.shops.nextRotationEnds', { time: formatDateTime(vaultTrader.nextRotation.expiresAt) }) }}
                    </UBadge>
                  </div>
                  <div class="mt-1.5 font-medium text-highlighted">
                    {{ vaultTrader.nextRotation.featuredName }}
                  </div>
                  <p v-if="vaultTrader.nextRotation.previewAt" class="mt-1 text-xs text-muted">
                    {{ t('worldstate.shops.nextRotationPreview', { time: formatDateTime(vaultTrader.nextRotation.previewAt) }) }}
                  </p>
                </div>
                <div class="border-t border-default pt-3">
                  <WorldStateTraderInventory
                    :items="vaultTrader.inventory ?? []"
                    :title="t('worldstate.shops.currentRotation')"
                  />
                </div>
                <div v-if="vaultTrader.primeLegendsInventory?.length" class="border-t border-default pt-3">
                  <WorldStateTraderInventory
                    :items="vaultTrader.primeLegendsInventory"
                    :title="t('worldstate.shops.primeLegends')"
                  />
                </div>
                <div v-if="vaultTrader.evergreenInventory?.length" class="border-t border-default pt-3">
                  <WorldStateTraderInventory
                    :items="vaultTrader.evergreenInventory"
                    :title="t('worldstate.shops.evergreen')"
                  />
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'flashSales'" data-testid="flash-sales-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.flashSales') }}</h3>
                  <UBadge v-if="data.flashSales?.length" color="primary" variant="soft" size="sm">
                    {{ t('worldstate.shops.itemCount', { count: data.flashSales.length }) }}
                  </UBadge>
                </div>
              </template>
              <div v-if="data.flashSales?.length" class="space-y-3">
                <ul class="grid gap-2 sm:grid-cols-2">
                  <li
                    v-for="sale in visibleFlashSales"
                    :key="sale.id"
                    class="flex items-center justify-between gap-3 rounded-xl border border-default px-3 py-2.5 text-sm"
                  >
                    <div class="min-w-0">
                      <div class="truncate font-medium text-highlighted" :title="sale.item">
                        {{ sale.item }}
                      </div>
                      <div class="mt-0.5 text-xs text-muted">
                        {{ remainingLabel(sale.expiry) }} · {{ formatDateTime(sale.expiry) }}
                      </div>
                    </div>
                    <div class="flex shrink-0 flex-col items-end gap-1">
                      <div class="flex flex-wrap items-center justify-end gap-1.5 text-xs">
                        <span
                          v-if="
                            sale.originalPrice != null &&
                            sale.originalPrice > (sale.premiumPrice ?? sale.creditsPrice ?? 0)
                          "
                          class="inline-flex items-center gap-1 text-muted"
                        >
                          <img :src="flashSaleCurrencyIcon(sale)" alt="" class="size-3.5 object-contain" />
                          <span class="line-through">
                            {{ t('worldstate.shops.originalPrice', { price: flashSalePrice(sale, sale.originalPrice) }) }}
                          </span>
                        </span>
                        <span class="inline-flex items-center gap-1 font-medium text-highlighted">
                          <img :src="flashSaleCurrencyIcon(sale)" alt="" class="size-3.5 object-contain" />
                          <span>
                            {{ t('worldstate.shops.salePrice', { price: flashSalePrice(sale, sale.premiumPrice ?? sale.creditsPrice) }) }}
                          </span>
                        </span>
                      </div>
                      <UBadge v-if="sale.discount !== null && sale.discount > 0" color="success" variant="soft" size="sm">
                        {{ t('worldstate.shops.discount', { discount: sale.discount }) }}
                      </UBadge>
                    </div>
                  </li>
                </ul>
                <div v-if="hasHiddenFlashSales" class="flex justify-center">
                  <UButton
                    variant="outline"
                    color="neutral"
                    size="sm"
                    data-testid="flash-sales-toggle"
                    @click="flashSalesExpanded = !flashSalesExpanded"
                  >
                    {{
                      flashSalesExpanded
                        ? t('worldstate.shops.showLess')
                        : t('worldstate.shops.showAll', { count: data.flashSales.length })
                    }}
                  </UButton>
                </div>
                <p class="text-xs text-muted">{{ t('worldstate.shops.flashSalesNote') }}</p>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.shops.flashSalesEmpty') }}</p>
            </UCard>

            <UCard
              v-else-if="activeView === 'ergoGlast' || activeView === 'eleanor'"
              :data-testid="activeView === 'ergoGlast' ? 'ergo-glast-view' : 'eleanor-view'"
            >
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">
                    {{
                      activeView === 'ergoGlast'
                        ? t('worldstate.sections.ergoGlast')
                        : t('worldstate.sections.eleanor')
                    }}
                  </h3>
                  <UBadge v-if="activeWeaponShop" color="warning" variant="soft" size="sm">
                    {{ remainingLabel(activeWeaponShop.expiry) }}
                  </UBadge>
                </div>
              </template>
              <div v-if="activeWeaponShop" class="space-y-3">
                <p class="text-sm text-toned">
                  {{
                    activeView === 'ergoGlast'
                      ? t('worldstate.shops.ergoGlastLocation')
                      : t('worldstate.shops.eleanorLocation')
                  }}
                </p>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>{{ t('worldstate.shops.rotationStarted') }}{{ colon }} {{ formatDateTime(activeWeaponShop.activation) }}</span>
                  <span>{{ t('worldstate.shops.rotationResets') }}{{ colon }} {{ formatDateTime(activeWeaponShop.expiry) }}</span>
                  <span>{{ t('worldstate.shops.rotationDays', { days: activeWeaponShop.rotationDays }) }}</span>
                  <UBadge v-if="activeWeaponShop.batch" color="primary" variant="soft" size="sm">
                    {{ t('worldstate.shops.batch', { batch: activeWeaponShop.batch }) }}
                  </UBadge>
                  <span>{{ t('worldstate.shops.weaponPoolCount', { count: activeWeaponShop.weapons.length }) }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-elevated/20 px-3 py-2.5 text-sm">
                  <img :src="shopCurrencyIcon(activeWeaponShop)" alt="" class="size-5 object-contain" />
                  <span class="font-medium text-highlighted">
                    {{
                      t('worldstate.shops.uniformPrice', {
                        price: activeWeaponShop.unitPrice ?? (activeView === 'eleanor' ? 10 : 40),
                        currency: shopCurrencyLabel(activeWeaponShop),
                      })
                    }}
                  </span>
                </div>
                <ul class="grid gap-2 sm:grid-cols-2">
                  <li
                    v-for="weapon in activeWeaponShop.weapons"
                    :key="weapon.uniqueName"
                    class="flex items-center gap-2.5 rounded-xl border border-default p-3"
                    :data-testid="`shop-weapon-${weapon.uniqueName}`"
                  >
                    <WorldStateItemIcon :src="weapon.iconUrl" :alt="weapon.name" size="md" />
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-medium text-highlighted" :title="weapon.name">
                        {{ weapon.name }}
                      </div>
                      <div
                        v-if="(weapon.nameEn && weapon.nameEn !== weapon.name) || (weapon.element && typeof weapon.bonus === 'number')"
                        class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"
                      >
                        <span v-if="weapon.nameEn && weapon.nameEn !== weapon.name" class="truncate">
                          {{ weapon.nameEn }}
                        </span>
                        <span
                          v-if="weapon.element && typeof weapon.bonus === 'number'"
                          class="inline-flex items-center gap-1 rounded-full border border-default bg-elevated/30 px-2 py-0.5 text-toned"
                          :data-testid="`shop-weapon-bonus-${weapon.uniqueName}`"
                        >
                          <DamageTypeIcon
                            :damage-key="weapon.element"
                            :label="shopElementLabel(weapon.element)"
                            size="sm"
                          />
                          <span>{{ shopElementLabel(weapon.element) }}</span>
                          <span class="font-mono font-medium tabular-nums text-highlighted">
                            {{ formatShopBonus(weapon.bonus) }}
                          </span>
                        </span>
                      </div>
                    </div>
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ weaponCategoryLabel(weapon.category) }}
                    </UBadge>
                  </li>
                </ul>
                <p class="text-xs text-muted">{{ t('worldstate.shops.weaponRotationNote') }}</p>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'teshinShop'" data-testid="teshin-shop-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.teshinShop') }}</h3>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge v-if="data.steelPath" color="warning" variant="soft" size="sm">
                      {{ remainingLabel(data.steelPath.expiry) }}
                    </UBadge>
                    <TodoQuickAddButton :task="systemTaskBySource('steelPathShop')" />
                  </div>
                </div>
              </template>
              <div v-if="data.steelPath" class="space-y-3">
                <p class="text-sm text-toned">{{ t('worldstate.shops.teshinLocation') }}</p>
                <WorldStateSteelPathShop :steel-path="data.steelPath" />
                <p class="text-xs text-muted">{{ t('worldstate.steelPath.shopNote') }}</p>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'darvo'">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.darvo') }}</h3>
                  <UBadge v-if="data.darvo" color="success" variant="soft" size="sm">
                    {{ t('worldstate.darvo.discount', { discount: data.darvo.discount }) }}
                  </UBadge>
                </div>
              </template>
              <div v-if="data.darvo" class="space-y-3 text-sm">
                <div class="flex flex-wrap items-baseline gap-3">
                  <span class="text-lg font-semibold text-highlighted">{{ data.darvo.item }}</span>
                  <span class="inline-flex items-center gap-1 text-muted">
                    <img src="/worldstate/rewards/platinum.webp" alt="" class="size-4 object-contain" />
                    <span class="line-through">
                      {{ t('worldstate.darvo.originalPrice', { price: data.darvo.originalPrice }) }}
                    </span>
                  </span>
                  <span class="inline-flex items-center gap-1 font-medium text-success">
                    <img src="/worldstate/rewards/platinum.webp" alt="" class="size-4 object-contain" />
                    <span>
                      {{ t('worldstate.darvo.salePrice', { price: data.darvo.salePrice }) }}
                    </span>
                  </span>
                </div>
                <div>
                  <div class="h-2 overflow-hidden rounded-full bg-elevated">
                    <div
                      class="h-full rounded-full bg-primary"
                      :style="{ width: `${darvoSoldPercent()}%` }"
                    />
                  </div>
                  <div class="mt-1 flex justify-between text-xs text-muted">
                    <span>
                      {{ t('worldstate.darvo.sold', { sold: data.darvo.sold, total: data.darvo.total }) }}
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

            <UCard v-else-if="activeView === 'arbitration'" data-testid="arbitration-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.arbitration') }}</h3>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge v-if="data.arbitration" color="warning" variant="soft" size="sm">
                      {{ remainingLabel(data.arbitration.expiry) }}
                    </UBadge>
                    <TodoQuickAddButton :task="systemTaskBySource('arbitration')" />
                  </div>
                </div>
              </template>
              <div class="space-y-5">
                <div
                  class="inline-flex flex-wrap items-center gap-1 rounded-full border border-default bg-elevated/60 p-1"
                  role="tablist"
                  :aria-label="t('worldstate.sections.arbitration')"
                >
                  <button
                    type="button"
                    role="tab"
                    class="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                    :class="
                      arbitrationTab === 'schedule'
                        ? 'bg-primary text-inverted shadow-sm'
                        : 'text-muted hover:text-highlighted'
                    "
                    :aria-selected="arbitrationTab === 'schedule'"
                    data-testid="arbitration-tab-schedule"
                    @click="arbitrationTab = 'schedule'"
                  >
                    {{ t('worldstate.arbitration.tabSchedule') }}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                    :class="
                      arbitrationTab === 'exchange'
                        ? 'bg-primary text-inverted shadow-sm'
                        : 'text-muted hover:text-highlighted'
                    "
                    :aria-selected="arbitrationTab === 'exchange'"
                    data-testid="arbitration-tab-exchange"
                    @click="arbitrationTab = 'exchange'"
                  >
                    {{ t('worldstate.arbitration.tabExchange') }}
                  </button>
                </div>

                <template v-if="arbitrationTab === 'schedule'">
                <div v-if="data.arbitration" class="space-y-3 text-sm" data-testid="arbitration-current">
                  <div class="text-xs font-medium uppercase tracking-wide text-muted">
                    {{ t('worldstate.arbitration.current') }}
                  </div>
                  <div class="text-lg font-semibold text-highlighted">{{ data.arbitration.node }}</div>
                  <dl class="grid gap-2 sm:grid-cols-2">
                    <div class="rounded-xl border border-default p-3">
                      <dt class="text-xs uppercase tracking-wide text-muted">
                        {{ t('worldstate.arbitration.missionType') }}
                      </dt>
                      <dd class="mt-1 font-medium text-highlighted">
                        {{ data.arbitration.missionType }}
                      </dd>
                    </div>
                    <div class="rounded-xl border border-default p-3">
                      <dt class="text-xs uppercase tracking-wide text-muted">
                        {{ t('worldstate.arbitration.faction') }}
                      </dt>
                      <dd class="mt-1 flex items-center">
                        <WorldStateFactionBadge
                          :icon="factionIcon(data.arbitration.faction)"
                          :label="factionBadgeLabel(data.arbitration.faction)"
                        />
                      </dd>
                    </div>
                  </dl>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>

                <div class="border-t border-default pt-4" data-testid="arbitration-forecast">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 class="font-semibold text-highlighted">
                        {{ t('worldstate.arbitration.forecast') }}
                      </h4>
                      <p class="mt-0.5 text-xs leading-5 text-muted">
                        {{ t('worldstate.arbitration.forecastHint') }}
                      </p>
                    </div>
                    <span class="shrink-0 text-xs tabular-nums text-muted">
                      {{ t('worldstate.arbitration.count', { count: arbitrationScheduleFiltered.length }) }}
                    </span>
                  </div>

                  <div class="mt-3 flex flex-wrap items-center gap-2">
                    <div
                      class="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-default bg-elevated/60 p-0.5"
                      role="group"
                      :aria-label="t('worldstate.arbitration.range')"
                    >
                      <button
                        v-for="option in arbitrationRangeOptions"
                        :key="option.value"
                        type="button"
                        class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                        :class="
                          arbitrationRange === option.value
                            ? 'bg-primary text-inverted shadow-sm'
                            : 'text-muted hover:text-highlighted'
                        "
                        :aria-pressed="arbitrationRange === option.value"
                        :data-testid="`arbitration-range-${option.value}`"
                        @click="arbitrationRange = option.value"
                      >
                        {{ option.label }}
                      </button>
                    </div>

                    <label class="sr-only" for="arbitration-mission-filter">
                      {{ t('worldstate.arbitration.missionFilter') }}
                    </label>
                    <USelect
                      id="arbitration-mission-filter"
                      :model-value="arbitrationMission"
                      :items="arbitrationMissionFilterItems"
                      value-key="value"
                      label-key="label"
                      size="sm"
                      :aria-label="t('worldstate.arbitration.missionFilter')"
                      class="w-44"
                      data-testid="arbitration-mission-filter"
                      @update:model-value="onArbitrationMissionSelect"
                    />

                    <label class="sr-only" for="arbitration-faction-filter">
                      {{ t('worldstate.arbitration.factionFilter') }}
                    </label>
                    <USelect
                      id="arbitration-faction-filter"
                      :model-value="arbitrationFaction"
                      :items="arbitrationFactionFilterItems"
                      value-key="value"
                      label-key="label"
                      size="sm"
                      :aria-label="t('worldstate.arbitration.factionFilter')"
                      class="w-44"
                      data-testid="arbitration-faction-filter"
                      @update:model-value="onArbitrationFactionSelect"
                    />

                    <UButton
                      v-if="arbitrationHasFilters"
                      variant="ghost"
                      color="neutral"
                      size="xs"
                      data-testid="arbitration-reset-filters"
                      @click="resetArbitrationFilters"
                    >
                      {{ t('worldstate.arbitration.reset') }}
                    </UButton>
                  </div>

                  <div v-if="arbitrationScheduleFiltered.length" class="mt-4 space-y-4">
                    <div v-for="group in arbitrationDayGroups" :key="group.key">
                      <div class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                        {{ group.label }}
                      </div>
                      <div class="space-y-2">
                        <div
                          v-for="entry in group.entries"
                          :key="`${entry.nodeKey}-${entry.activation}`"
                          class="flex flex-col gap-2 rounded-xl border border-default px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                          :class="entry.active ? 'border-primary/40 bg-primary/5' : ''"
                          data-testid="arbitration-schedule-entry"
                        >
                          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <span class="shrink-0 font-mono text-xs tabular-nums text-muted">
                              {{ formatScheduleTime(entry.activation) }}–{{ formatScheduleTime(entry.expiry) }}
                            </span>
                            <span class="min-w-0 font-medium text-highlighted">{{ entry.node }}</span>
                            <UBadge v-if="entry.active" color="primary" variant="soft" size="sm">
                              {{ t('worldstate.arbitration.active') }}
                            </UBadge>
                          </div>
                          <div class="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                            <UBadge color="neutral" variant="soft" size="sm">
                              {{ entry.missionType }}
                            </UBadge>
                            <WorldStateFactionBadge
                              :icon="factionIcon(entry.faction)"
                              :label="factionBadgeLabel(entry.faction)"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p
                    v-else
                    class="mt-4 rounded-xl border border-dashed border-default px-3 py-5 text-center text-sm text-muted"
                  >
                    {{ t('worldstate.arbitration.empty') }}
                  </p>
                </div>
                </template>

                <template v-else>
                  <div
                    class="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-elevated/20 px-3 py-2.5 text-sm"
                    data-testid="arbitration-exchange"
                  >
                    <img
                      src="/worldstate/rewards/vitus-essence.webp"
                      alt=""
                      class="size-5 object-contain"
                    />
                    <span class="font-medium text-highlighted">
                      {{ t('worldstate.arbitration.exchangeNote') }}
                    </span>
                  </div>
                  <div
                    v-if="data.arbitrationExchange?.items?.length"
                    class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
                  >
                    <article
                      v-for="item in data.arbitrationExchange.items"
                      :key="item.id"
                      class="flex items-center gap-3 rounded-xl border border-default p-3"
                      data-testid="arbitration-exchange-item"
                    >
                      <ModCard
                        v-if="item.mod"
                        size="sm"
                        :mod="{ ...item.mod, name: item.name }"
                      />
                      <WorldStateItemIcon
                        v-else
                        :src="item.imageUrl"
                        :alt="item.name"
                        size="lg"
                      />
                      <div class="min-w-0 flex-1">
                        <div
                          class="truncate text-sm font-medium text-highlighted"
                          :title="item.name"
                        >
                          {{ item.name }}
                        </div>
                        <div class="mt-1.5 inline-flex items-center gap-1 rounded-full bg-elevated/70 px-2 py-0.5 text-xs tabular-nums text-toned">
                          <img
                            src="/worldstate/rewards/vitus-essence.webp"
                            alt=""
                            class="size-4 object-contain"
                          />
                          <span>
                            {{ t('worldstate.arbitration.exchangeCost', { cost: item.cost }) }}
                          </span>
                        </div>
                      </div>
                    </article>
                  </div>
                  <p
                    v-else
                    class="rounded-xl border border-dashed border-default px-3 py-5 text-center text-sm text-muted"
                  >
                    {{ t('worldstate.arbitration.empty') }}
                  </p>
                  <p class="text-xs text-muted">{{ t('worldstate.arbitration.exchangeFootnote') }}</p>
                </template>
              </div>
            </UCard>

            <UCard v-else-if="activeView === 'sentient'">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.sentient') }}</h3>
              </template>
              <div v-if="data.sentientOutpost" class="space-y-2 text-sm">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-lg font-semibold text-highlighted">
                    {{ data.sentientOutpost.node }}
                  </span>
                  <UBadge
                    :color="data.sentientOutpost.active ? 'success' : 'neutral'"
                    variant="soft"
                    size="sm"
                  >
                    {{
                      data.sentientOutpost.active
                        ? t('worldstate.sentient.active')
                        : t('worldstate.sentient.inactive')
                    }}
                  </UBadge>
                </div>
                <dl class="grid gap-2 sm:grid-cols-2">
                  <div class="rounded-xl border border-default p-3">
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.sentient.faction') }}
                    </dt>
                    <dd class="mt-1 flex items-center">
                      <WorldStateFactionBadge
                        :icon="factionIcon(data.sentientOutpost.faction)"
                        :label="factionBadgeLabel(data.sentientOutpost.faction)"
                      />
                    </dd>
                  </div>
                  <div class="rounded-xl border border-default p-3">
                    <dt class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.sentient.missionType') }}
                    </dt>
                    <dd class="mt-1 text-highlighted">{{ data.sentientOutpost.missionType }}</dd>
                  </div>
                </dl>
                <p class="text-xs text-muted">{{ remainingLabel(data.sentientOutpost.expiry) }}</p>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.sentient.empty') }}</p>
            </UCard>

            <template v-else-if="activeView === 'alertsInvasions'">
              <div class="space-y-4" data-testid="worldstate-alerts-invasions">
                <UCard data-testid="worldstate-alerts-section">
                  <template #header>
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.alerts') }}
                    </h3>
                  </template>
                  <div v-if="data.alerts.length" class="space-y-3">
                    <article
                      v-for="alert in data.alerts"
                      :key="alert.id"
                      class="rounded-xl border border-default p-3.5"
                    >
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div class="font-medium text-highlighted">{{ alert.description }}</div>
                          <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-toned">
                            <WorldStateFactionBadge
                              :icon="factionIcon(alert.faction, alert.factionKey)"
                              :label="factionBadgeLabel(alert.faction, alert.factionKey)"
                            />
                            <span>· {{ alert.missionType }} · {{ alert.node }}</span>
                          </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-end gap-1.5">
                          <UBadge v-if="alertTagLabel(alert.tag)" color="secondary" variant="soft" size="sm">
                            {{ alertTagLabel(alert.tag) }}
                          </UBadge>
                          <UBadge v-if="alert.maxWaveNum" color="secondary" variant="soft" size="sm">
                            {{ t('worldstate.alerts.waves', { count: alert.maxWaveNum }) }}
                          </UBadge>
                          <UBadge color="warning" variant="soft" size="sm">
                            {{ remainingLabel(alert.expiry) }}
                          </UBadge>
                        </div>
                      </div>
                      <div class="mt-2 flex flex-wrap gap-1.5">
                        <span
                          v-for="item in alert.rewards.items"
                          :key="`${alert.id}-${item.name}`"
                          class="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-0.5 pr-2.5 pl-1.5 text-xs font-medium text-primary"
                        >
                          <img
                            v-if="item.iconUrl"
                            :src="item.iconUrl"
                            alt=""
                            class="size-4 object-contain"
                          />
                          <span>{{ rewardText(item.name, item.count) }}</span>
                        </span>
                        <UBadge v-if="alert.rewards.credits > 0" color="neutral" variant="soft" size="sm">
                          {{ t('worldstate.alerts.credits', { amount: alert.rewards.credits }) }}
                        </UBadge>
                      </div>
                    </article>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.alerts.empty') }}</p>
                </UCard>

                <UCard data-testid="worldstate-invasions-section">
                  <template #header>
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.invasions') }}
                    </h3>
                  </template>
                  <div v-if="data.invasions.length" class="space-y-3">
                    <article
                      v-for="invasion in data.invasions"
                      :key="invasion.id"
                      class="rounded-xl border border-default p-3.5"
                    >
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div class="font-medium text-highlighted">{{ invasion.description }}</div>
                          <div class="text-sm text-toned">{{ invasion.node }}</div>
                        </div>
                        <span
                          class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
                          :style="invasionLeaderStyle(invasion)"
                          :data-testid="`invasion-leader-${invasion.id}`"
                        >
                          <span
                            aria-hidden="true"
                            class="size-2 rounded-full"
                            :style="{ backgroundColor: invasionLeaderColor(invasion) }"
                          />
                          {{ invasionLeaderLabel(invasion) }}
                        </span>
                      </div>
                      <div class="mt-2" :data-testid="`invasion-bar-${invasion.id}`">
                        <div
                          class="flex h-2.5 overflow-hidden rounded-full bg-elevated"
                          role="img"
                          :aria-label="invasionLeaderLabel(invasion)"
                        >
                          <div
                            class="h-full transition-[width]"
                            :style="{
                              width: invasionProgress(invasion.completion),
                              backgroundColor: invasionColor(
                                invasion.attacker.faction,
                                invasion.attacker.factionKey,
                              ),
                            }"
                          />
                          <div
                            class="h-full flex-1 transition-all"
                            :style="{
                              backgroundColor: invasionColor(
                                invasion.defender.faction,
                                invasion.defender.factionKey,
                              ),
                            }"
                          />
                        </div>
                      </div>
                      <div class="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div>
                          <div class="flex flex-wrap items-center gap-1.5 text-muted">
                            <span
                              aria-hidden="true"
                              class="size-2 rounded-full"
                              :style="{
                                backgroundColor: invasionColor(
                                  invasion.attacker.faction,
                                  invasion.attacker.factionKey,
                                ),
                              }"
                            />
                            <span>{{ t('worldstate.invasions.attacker') }}{{ colon }}</span>
                            <WorldStateFactionBadge
                              :icon="factionIcon(invasion.attacker.faction)"
                              :label="factionBadgeLabel(invasion.attacker.faction)"
                            />
                            <span class="font-semibold text-toned">
                              {{ invasionAttackerPercent(invasion) }}%
                            </span>
                          </div>
                          <div class="mt-1 flex flex-wrap gap-1.5 text-highlighted">
                            <span
                              v-for="item in invasion.attacker.rewards.items"
                              :key="`a-${item.name}`"
                              class="inline-flex items-center gap-1.5 rounded-full bg-elevated/60 px-2 py-0.5"
                            >
                              <img
                                v-if="item.iconUrl"
                                :src="item.iconUrl"
                                alt=""
                                class="size-4 object-contain"
                              />
                              <span>{{ rewardText(item.name, item.count) }}</span>
                            </span>
                          </div>
                        </div>
                        <div>
                          <div class="flex flex-wrap items-center gap-1.5 text-muted">
                            <span
                              aria-hidden="true"
                              class="size-2 rounded-full"
                              :style="{
                                backgroundColor: invasionColor(
                                  invasion.defender.faction,
                                  invasion.defender.factionKey,
                                ),
                              }"
                            />
                            <span>{{ t('worldstate.invasions.defender') }}{{ colon }}</span>
                            <WorldStateFactionBadge
                              :icon="factionIcon(invasion.defender.faction)"
                              :label="factionBadgeLabel(invasion.defender.faction)"
                            />
                            <span class="font-semibold text-toned">
                              {{ invasionDefenderPercent(invasion) }}%
                            </span>
                          </div>
                          <div class="mt-1 flex flex-wrap gap-1.5 text-highlighted">
                            <span
                              v-for="item in invasion.defender.rewards.items"
                              :key="`d-${item.name}`"
                              class="inline-flex items-center gap-1.5 rounded-full bg-elevated/60 px-2 py-0.5"
                            >
                              <img
                                v-if="item.iconUrl"
                                :src="item.iconUrl"
                                alt=""
                                class="size-4 object-contain"
                              />
                              <span>{{ rewardText(item.name, item.count) }}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.invasions.empty') }}</p>
                </UCard>
              </div>
            </template>

            <UCard v-else-if="activeView === 'events'" data-testid="events-view">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.events') }}</h3>
              </template>
              <div
                v-if="data.globalUpgrades.length || data.events.length || data.constructionProgress"
                class="space-y-4"
              >
                <section v-if="data.globalUpgrades.length" data-testid="global-upgrades-section">
                  <h4 class="text-sm font-semibold text-highlighted">
                    {{ t('worldstate.events.globalUpgrades') }}
                  </h4>
                  <div class="mt-2 grid gap-2 sm:grid-cols-2">
                    <article
                      v-for="upgrade in data.globalUpgrades"
                      :key="upgrade.id"
                      class="rounded-xl border border-primary/30 bg-primary/5 p-4"
                    >
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <UIcon name="i-tabler-bolt" class="size-5 shrink-0 text-primary" />
                          <h5 class="font-medium text-highlighted">{{ globalUpgradeEffect(upgrade) }}</h5>
                        </div>
                        <UBadge v-if="upgrade.expiry" color="primary" variant="soft" size="sm">
                          {{ remainingLabel(upgrade.expiry) }}
                        </UBadge>
                      </div>
                      <p v-if="upgrade.activation" class="mt-2 text-xs text-muted">
                        {{ t('worldstate.events.startsAt') }}{{ colon }} {{ formatDateTime(upgrade.activation) }}
                      </p>
                      <p v-if="upgrade.expiry" class="mt-0.5 text-xs text-muted">
                        {{ t('worldstate.events.endsAt') }}{{ colon }} {{ formatDateTime(upgrade.expiry) }}
                      </p>
                    </article>
                  </div>
                </section>
                <section v-if="data.constructionProgress" data-testid="tactical-alerts-section">
                  <h4 class="text-sm font-semibold text-highlighted">
                    {{ t('worldstate.events.tacticalAlerts') }}
                  </h4>
                  <p class="mt-1 text-xs text-muted">{{ t('worldstate.events.fleetNote') }}</p>
                  <div class="mt-2 grid gap-3 sm:grid-cols-2">
                    <article class="rounded-xl border border-default p-3.5 text-sm">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-medium text-highlighted">{{ t('worldstate.events.fomorian') }}</span>
                        <span class="tabular-nums text-toned">{{ data.constructionProgress.fomorianProgress }}%</span>
                      </div>
                      <div class="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full bg-danger"
                          :style="{ width: `${clampPercent(data.constructionProgress.fomorianProgress)}%` }"
                        />
                      </div>
                    </article>
                    <article class="rounded-xl border border-default p-3.5 text-sm">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-medium text-highlighted">{{ t('worldstate.events.razorback') }}</span>
                        <span class="tabular-nums text-toned">{{ data.constructionProgress.razorbackProgress }}%</span>
                      </div>
                      <div class="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full bg-warning"
                          :style="{ width: `${clampPercent(data.constructionProgress.razorbackProgress)}%` }"
                        />
                      </div>
                    </article>
                  </div>
                </section>
                <section v-if="data.events.length" class="space-y-3">
                  <article
                    v-for="event in data.events"
                    :key="event.id"
                    class="rounded-xl border border-default p-4"
                  >
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div class="min-w-0">
                        <h4 class="font-medium text-highlighted">{{ event.description }}</h4>
                        <p v-if="event.node" class="mt-0.5 text-sm text-toned">
                          {{ event.node }}
                        </p>
                      </div>
                      <UBadge v-if="event.expiry" color="warning" variant="soft" size="sm">
                        {{ remainingLabel(event.expiry) }}
                      </UBadge>
                    </div>
                    <div v-if="event.faction" class="mt-2">
                      <WorldStateFactionBadge
                        :icon="factionIcon(event.faction)"
                        :label="factionBadgeLabel(event.faction)"
                      />
                    </div>
                    <div v-if="event.maximumScore > 0" class="mt-3">
                      <div class="h-2 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full bg-primary"
                          :style="{ width: `${eventProgress(event)}%` }"
                        />
                      </div>
                      <div class="mt-1 flex justify-between text-xs text-muted">
                        <span>
                          {{
                            t('worldstate.events.progress', {
                              current: event.currentScore,
                              max: event.maximumScore,
                            })
                          }}
                        </span>
                        <span>{{ eventProgress(event) }}%</span>
                      </div>
                    </div>
                    <div
                      v-if="event.activation || event.expiry"
                      class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
                    >
                      <span v-if="event.activation">
                        {{ t('worldstate.events.startsAt') }}{{ colon }} {{ formatDateTime(event.activation) }}
                      </span>
                      <span v-if="event.expiry">
                        {{ t('worldstate.events.endsAt') }}{{ colon }} {{ formatDateTime(event.expiry) }}
                      </span>
                    </div>
                  </article>
                </section>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.events.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'operations'" data-testid="operations-view">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.operations') }}</h3>
              </template>
              <div v-if="data.constructionProjects.length" class="space-y-4">
                <section data-testid="construction-projects-section">
                  <h4 class="text-sm font-semibold text-highlighted">
                    {{ t('worldstate.operations.projects') }}
                  </h4>
                  <div class="mt-2 space-y-3">
                    <article
                      v-for="project in data.constructionProjects"
                      :key="project.id"
                      class="rounded-xl border border-default p-4"
                    >
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h5 class="font-medium text-highlighted">{{ project.name }} · {{ project.node }}</h5>
                        <UBadge v-if="project.activation" color="neutral" variant="soft" size="sm">
                          {{ t('worldstate.operations.startedAt') }} {{ formatDateTime(project.activation) }}
                        </UBadge>
                      </div>
                      <p v-for="tooltip in project.tooltips" :key="tooltip" class="mt-2 text-sm text-toned">
                        {{ tooltip }}
                      </p>
                      <ul v-if="project.tasks.length" class="mt-3 grid gap-2 sm:grid-cols-2">
                        <li
                          v-for="task in project.tasks"
                          :key="task"
                          class="rounded-lg border border-default bg-elevated/20 px-3 py-2 text-xs text-toned"
                        >
                          {{ task }}
                        </li>
                      </ul>
                    </article>
                  </div>
                </section>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.operations.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'conclave'" data-testid="conclave-view">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.conclave') }}</h3>
              </template>
              <div v-if="data.conclaveChallenges.length" class="grid gap-3 md:grid-cols-2">
                <article
                  v-for="challenge in data.conclaveChallenges"
                  :key="challenge.id"
                  class="rounded-xl border border-default p-3.5"
                >
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="font-medium text-highlighted">{{ challenge.title }}</div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{ conclaveCategoryLabel(challenge.categoryKey, challenge.category) }}
                      </UBadge>
                      <UBadge v-if="challenge.standing > 0" color="primary" variant="soft" size="sm">
                        {{ t('worldstate.conclave.standing', { value: formatStanding(challenge.standing) }) }}
                      </UBadge>
                    </div>
                  </div>
                  <p class="mt-1.5 text-sm text-toned">{{ challenge.description }}</p>
                  <div class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <span v-if="challenge.mode">{{ t('worldstate.conclave.mode') }}{{ colon }} {{ challenge.mode }}</span>
                    <span v-if="challenge.amount > 0">{{ t('worldstate.conclave.amount') }}{{ colon }} {{ challenge.amount }}</span>
                    <span v-if="challenge.expiry">{{ remainingLabel(challenge.expiry) }}</span>
                  </div>
                </article>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.conclave.empty') }}</p>
            </UCard>

            <UCard v-else-if="activeView === 'acrithisShop'" data-testid="acrithis-shop-view">
              <template #header>
                <h3 class="font-semibold text-highlighted">{{ t('worldstate.sections.acrithisShop') }}</h3>
              </template>
              <AcrithisShopPanel :shop="data.acrithisShop" />
            </UCard>

            <div v-else-if="activeView === 'invigoration'" data-testid="invigoration-view">
              <InvigorationView embedded />
            </div>

            <UCard v-else-if="activeView === 'calendar'" data-testid="calendar-view">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{
                        calendarSeason
                          ? t('worldstate.calendar.seasonTitle', { season: calendarSeason.season })
                          : t('worldstate.sections.calendar')
                      }}
                    </h3>
                    <UBadge
                      v-if="calendarSeason?.yearIteration"
                      color="primary"
                      variant="soft"
                      size="sm"
                    >
                      {{ t('worldstate.calendar.iteration', { value: calendarSeason.yearIteration }) }}
                    </UBadge>
                    <UBadge v-if="calendarSeason?.active" color="success" variant="soft" size="sm">
                      {{ t('worldstate.calendar.activeSeason') }}
                    </UBadge>
                  </div>
                  <UBadge v-if="calendarSeason" color="neutral" variant="soft" size="sm">
                    {{ remainingLabel(calendarSeason.expiry) }}
                  </UBadge>
                </div>
              </template>
              <div v-if="calendarSeason" class="space-y-4">
                <div class="flex flex-wrap items-center gap-2">
                  <div
                    class="flex flex-wrap items-center gap-1 rounded-full border border-default bg-elevated/30 p-1"
                    role="tablist"
                  >
                    <button
                      v-for="month in calendarMonths"
                      :key="month.month"
                      type="button"
                      role="tab"
                      class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
                      :class="
                        selectedCalendarMonth === month.month
                          ? 'bg-primary text-inverted shadow-sm'
                          : 'text-toned hover:bg-elevated hover:text-highlighted'
                      "
                      :aria-selected="selectedCalendarMonth === month.month ? 'true' : 'false'"
                      :data-testid="`calendar-month-tab-${month.month}`"
                      @click="selectCalendarMonth(month.month)"
                    >
                      <span>{{ month.label }}</span>
                      <span
                        v-if="calendarToday?.month === month.month"
                        class="rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold"
                        :class="
                          selectedCalendarMonth === month.month
                            ? 'bg-default text-primary'
                            : 'bg-primary/10 text-primary'
                        "
                      >
                        {{ t('worldstate.calendar.currentMonth') }}
                      </span>
                    </button>
                  </div>
                  <span class="ml-auto text-xs text-muted">
                    {{ t('worldstate.calendar.seasonResets') }}{{ colon }} {{ formatDateTime(calendarSeason.expiry) }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <span class="text-muted">{{ t('worldstate.calendar.legendTitle') }}{{ colon }}</span>
                  <span
                    v-for="type in CALENDAR_EVENT_TYPES"
                    :key="type"
                    :class="[
                      CALENDAR_EVENT_CLASSES[type],
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium',
                    ]"
                  >
                    <UIcon :name="calendarTypeIcon(type)" class="size-3.5" />
                    {{ t(`worldstate.calendar.types.${type}`) }}
                  </span>
                </div>
                <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
                  <section
                    v-if="selectedCalendarMonthView"
                    class="rounded-xl border border-default p-3"
                    :data-testid="`calendar-month-${selectedCalendarMonthView.month}`"
                  >
                    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h4 class="text-sm font-semibold text-highlighted">
                        {{ selectedCalendarMonthView.label }}
                      </h4>
                      <span
                        v-if="calendarToday?.month === selectedCalendarMonthView.month"
                        class="text-xs font-medium text-primary"
                      >
                        {{ t('worldstate.calendar.currentMonth') }}{{ colon }} {{ selectedCalendarDateLabel }}
                      </span>
                    </div>
                    <div class="grid grid-cols-7 gap-1">
                      <div
                        v-for="weekday in calendarWeekdayLabels"
                        :key="weekday"
                        class="px-1 pb-1 text-center text-[11px] font-medium text-muted"
                      >
                        {{ weekday }}
                      </div>
                    </div>
                    <div
                      v-for="(week, weekIndex) in selectedCalendarMonthView.weeks"
                      :key="weekIndex"
                      class="mt-1 grid grid-cols-7 gap-1"
                    >
                      <template v-for="cell in week" :key="cell.key">
                        <div
                          v-if="cell.dayNumber === null"
                          class="min-h-[72px] rounded-lg border border-dashed border-default/40"
                          aria-hidden="true"
                        />
                        <button
                          v-else
                          type="button"
                          class="flex min-h-[72px] flex-col items-stretch rounded-lg border p-1.5 text-left transition-colors"
                          :class="[
                            cell.date === selectedCalendarDate
                              ? 'border-primary bg-primary/10 ring-1 ring-primary/50'
                              : cell.events.length
                                ? 'border-default bg-elevated/20 hover:border-primary/40'
                                : 'border-default/50 hover:border-default',
                          ]"
                          :aria-pressed="cell.date === selectedCalendarDate ? 'true' : 'false'"
                          :data-testid="`calendar-day-${cell.date}`"
                          @click="selectCalendarDay(cell.date || '')"
                        >
                          <span class="flex items-center justify-between gap-1">
                            <span
                              class="inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold"
                              :class="
                                isCalendarToday(cell.date)
                                  ? 'bg-primary text-inverted'
                                  : cell.events.length
                                    ? 'text-highlighted'
                                    : 'text-muted'
                              "
                            >
                              {{ cell.dayNumber }}
                            </span>
                            <span
                              v-if="isCalendarToday(cell.date)"
                              class="text-[10px] font-medium text-primary"
                            >
                              {{ t('worldstate.calendar.today') }}
                            </span>
                          </span>
                          <span v-if="cell.events.length" class="mt-1 flex flex-wrap items-center gap-1">
                            <span
                              v-for="event in calendarCellEvents(cell.events)"
                              :key="`${cell.key}-${calendarCellKey(event)}`"
                              :title="calendarEventTooltip(event)"
                              :class="[
                                calendarEventClass(event),
                                'relative flex size-6 items-center justify-center rounded-md border',
                              ]"
                              :data-testid="`calendar-day-event-${cell.date}-${calendarCellKey(event)}`"
                            >
                              <img
                                v-if="event.type === 'plot' && event.iconUrl"
                                :src="event.iconUrl"
                                alt=""
                                loading="lazy"
                                class="size-full rounded-[5px] object-cover"
                              />
                              <UIcon v-else :name="calendarTypeIcon(event.type)" class="size-3.5" />
                              <span
                                v-if="calendarIsBirthday(event)"
                                class="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-sky-600 text-white"
                              >
                                <UIcon name="i-tabler-cake" class="size-2.5" />
                              </span>
                            </span>
                          </span>
                        </button>
                      </template>
                    </div>
                  </section>
                  <aside
                    class="rounded-xl border border-default bg-elevated/20 p-3 lg:sticky lg:top-6"
                    data-testid="calendar-detail"
                    :data-selected-date="selectedCalendarDate || undefined"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h4 class="text-sm font-semibold text-highlighted">
                        {{ selectedCalendarDateLabel }}
                      </h4>
                      <UBadge
                        v-if="selectedCalendarIsToday"
                        color="primary"
                        variant="soft"
                        size="sm"
                      >
                        {{ t('worldstate.calendar.today') }}
                      </UBadge>
                    </div>
                    <div v-if="selectedCalendarGroups.length" class="mt-3 space-y-3">
                      <section
                        v-for="group in selectedCalendarGroups"
                        :key="group.type"
                        class="space-y-2"
                        :data-testid="`calendar-detail-group-${group.type}`"
                      >
                        <div class="flex flex-wrap items-center gap-1.5">
                          <UBadge
                            :color="calendarTypeBadgeColor(group.type)"
                            variant="soft"
                            size="sm"
                          >
                            {{ group.label }}
                          </UBadge>
                          <span
                            v-if="group.choice"
                            class="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
                            :data-testid="`calendar-detail-choice-${group.type}`"
                          >
                            {{ group.choice }}
                          </span>
                        </div>
                        <article
                          v-for="(event, eventIndex) in group.events"
                          :key="`detail-${group.type}-${eventIndex}`"
                          class="rounded-lg border border-default bg-default p-2.5"
                          :data-testid="`calendar-detail-event-${event.type}`"
                        >
                          <div class="flex items-start gap-2.5">
                            <div
                              :class="[
                                calendarEventClass(event),
                                'relative flex size-9 shrink-0 items-center justify-center rounded-lg border',
                              ]"
                            >
                              <img
                                v-if="calendarDetailImage(event)"
                                :src="calendarDetailImage(event) || undefined"
                                alt=""
                                loading="lazy"
                                :class="
                                  event.type === 'reward'
                                    ? 'size-6 object-contain'
                                    : 'size-full rounded-[7px] object-cover'
                                "
                              />
                              <UIcon v-else :name="calendarTypeIcon(event.type)" class="size-4" />
                              <span
                                v-if="calendarDetailShowsWrenchBadge(event)"
                                class="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-violet-600 text-white"
                              >
                                <UIcon name="i-tabler-tool" class="size-2.5" />
                              </span>
                              <span
                                v-else-if="calendarIsBirthday(event)"
                                class="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-sky-600 text-white"
                              >
                                <UIcon name="i-tabler-cake" class="size-2.5" />
                              </span>
                            </div>
                            <div class="min-w-0 flex-1">
                              <div
                                v-if="event.type === 'upgrade' && event.member"
                                class="text-xs text-muted"
                                :data-testid="`calendar-detail-member-${event.memberKey || 'unknown'}`"
                              >
                                <span>{{ t('worldstate.calendar.memberLabel') }}{{ colon }}</span><span class="font-medium text-toned">{{ event.member }}</span>
                              </div>
                              <div class="mt-1 text-sm font-medium text-highlighted">
                                {{ event.title }}
                              </div>
                              <p
                                v-if="event.description"
                                class="mt-1 whitespace-pre-line text-xs leading-5 text-toned"
                              >
                                {{ event.description }}
                              </p>
                            </div>
                          </div>
                        </article>
                      </section>
                    </div>
                    <p v-else class="mt-3 text-xs text-muted">
                      {{ t('worldstate.calendar.noEvents') }}
                    </p>
                  </aside>
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('worldstate.calendar.empty') }}</p>
            </UCard>

          </template>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.worldstate-page :deep([data-slot="root"]) {
  border: 1px solid var(--ui-border);
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.06);
}

.worldstate-page :deep(img[src^="/worldstate/factions/"]),
.worldstate-page :deep(img[src^="/worldstate/syndicates/"]) {
  padding: 1.5px;
  background-color: #1b2436;
  object-fit: contain;
}

.worldstate-scroll {
  scrollbar-width: none;
}

.worldstate-scroll::-webkit-scrollbar {
  display: none;
}

@media (min-width: 1024px) {
  .worldstate-scroll {
    scrollbar-width: thin;
    scrollbar-color: var(--ui-border-accented) transparent;
  }

  .worldstate-scroll::-webkit-scrollbar {
    display: block;
    width: 6px;
    height: 6px;
  }

  .worldstate-scroll::-webkit-scrollbar-track {
    background: transparent;
  }

  .worldstate-scroll::-webkit-scrollbar-thumb {
    border-radius: 9999px;
    background-color: var(--ui-border-accented);
  }

  .worldstate-scroll::-webkit-scrollbar-thumb:hover {
    background-color: color-mix(in oklab, var(--ui-border-accented) 65%, var(--ui-text-muted));
  }
}
</style>
