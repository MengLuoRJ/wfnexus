<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  fetchWorldState,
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
  type WorldStateDto,
} from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'
import {
  clampPercent,
  clanWeeklyRewardPercents,
  computeClockOffset,
  factionColor,
  formatDuration,
  remainingMs,
  resolveCalendarDate,
  splitInvasionProgress,
} from '@/lib/worldstate'
import {
  BOUNTY_HUB_ORDER,
  cleanGameText,
  cycleAccent,
  cycleImage,
  cycleProgress,
  descendiaChallengeLabel,
  descendiaItemLabel,
  factionIcon,
  formatFullDateTime,
  formatLocalDateTime,
  formatUtcClock,
  formatUtcDateTime,
  localizeArchimedeaText,
  matchFaction,
  syndicateIcon,
  titleCaseKey,
  type CycleKey,
} from '@/lib/worldstate-view'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import WorldStateFactionBadge from '@/components/WorldStateFactionBadge.vue'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'
import WorldStateRewardTable from '@/components/WorldStateRewardTable.vue'
import WorldStateSteelPathShop from '@/components/WorldStateSteelPathShop.vue'
import WorldStateTraderInventory from '@/components/WorldStateTraderInventory.vue'
import DamageTypeIcon from '@/components/DamageTypeIcon.vue'
import AcrithisShopPanel from '@/components/AcrithisShopPanel.vue'
import WorldStateCustomDashboard from './worldstate/WorldStateCustomDashboard.vue'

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

const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const colon = computed(() => (lang.value === 'zh-CN' ? '：' : ':'))

const worldQuery = useQuery({
  queryKey: computed(() => ['worldstate', preferences.realm, lang.value]),
  queryFn: () => fetchWorldState(lang.value),
  refetchInterval: 30_000,
})
const world = computed<WorldStateDto | null>(() => worldQuery.data.value ?? null)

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

const clockOffset = ref(0)
watch(
  () => world.value?.meta.serverTime,
  (value) => {
    if (value) clockOffset.value = computeClockOffset(value, Date.now())
  },
)
const serverNow = computed(() => now.value + clockOffset.value)

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

function remainingLabel(expiry: string | null | undefined): string {
  const remaining = remainingMs(expiry, serverNow.value)
  if (remaining === null) return t('worldstate.notAvailable')
  if (remaining <= 0) return t('worldstate.ended')
  return t('worldstate.remaining', { time: formatDuration(remaining, durationUnits.value) })
}

function startsInLabel(start: string | null | undefined): string {
  const remaining = remainingMs(start, serverNow.value)
  if (remaining === null) return t('worldstate.notAvailable')
  if (remaining <= 0) return ''
  return t('worldstate.startsIn', { time: formatDuration(remaining, durationUnits.value) })
}

function formatDateTime(iso: string | null | undefined): string {
  return fmtLocal(iso)
}
function fmtLocal(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  return formatLocalDateTime(iso, lang.value)
}
function formatFull(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  return formatFullDateTime(iso, lang.value)
}
const utcNowLabel = computed(() => formatUtcClock(serverNow.value))
const localTimeLabel = computed(() =>
  new Intl.DateTimeFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(serverNow.value)),
)
const localTimeZone = computed(() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
})
const gameBuildVersion = computed(() => {
  const label = world.value?.world.buildLabel ?? ''
  return label.split('/')[0] || label
})
function formatReset(iso: string | null | undefined): string {
  if (!iso) return t('worldstate.notAvailable')
  return formatUtcDateTime(iso, serverNow.value)
}

function cycleStateLabel(state: string): string {
  const key = `worldstate.cycles.states.${state}`
  return te(key) ? t(key) : state
}
function cycleStateOf(cycle: { state: string; stateKey: string }): string {
  return cycle.state || cycle.stateKey
}

function matchFactionLabel(...values: (string | null | undefined)[]): string {
  const key = matchFaction(...values)
  if (!key) return factionDisplay(values[0], values[1])
  const i18nKey = `worldstate.factions.${key}`
  return te(i18nKey) ? t(i18nKey) : key
}
function factionDisplay(faction: string | null | undefined, fallback?: string | null): string {
  const value = faction?.trim() ?? ''
  if (!value || /^[A-Z0-9_]+$/.test(value)) {
    return fallback?.trim() || value || t('worldstate.notAvailable')
  }
  return value
}

const basicCycles = computed<Array<{ key: CycleKey; cycle: Cycle }>>(() => {
  const cycles = world.value?.cycles
  if (!cycles) return []
  return [
    { key: 'earth', cycle: cycles.earth },
    { key: 'cetus', cycle: cycles.cetus },
    { key: 'vallis', cycle: cycles.vallis },
    { key: 'cambion', cycle: cycles.cambion },
    { key: 'zariman', cycle: cycles.zariman },
  ]
})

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
  const current = serverNow.value
  const start = Date.parse(trader.activation)
  const end = Date.parse(trader.expiry)
  if (current >= start && current < end) return remainingLabel(trader.expiry)
  if (current < start) return startsInLabel(trader.activation)
  return t('worldstate.ended')
}

function nightwaveBadge(challenge: NightwaveChallenge): 'elite' | 'permanent' | 'daily' | 'weekly' {
  if (challenge.isElite) return 'elite'
  if (challenge.isPermanent) return 'permanent'
  if (challenge.isDaily) return 'daily'
  return 'weekly'
}

const darvoSoldPercent = computed(() => {
  const deal = world.value?.darvo
  if (!deal || deal.total <= 0) return 0
  return clampPercent((deal.sold / deal.total) * 100)
})

function invasionProgress(value: number): string {
  return `${clampPercent(value)}%`
}
function invasionColor(...values: (string | null | undefined)[]): string {
  return factionColor(matchFaction(...values))
}
function invasionPercent(invasion: Invasion, side: 'attacker' | 'defender'): number {
  const split = splitInvasionProgress(invasion.completion)
  return side === 'attacker' ? split.attacker : split.defender
}
function invasionLeaderLabel(invasion: Invasion): string {
  const split = splitInvasionProgress(invasion.completion)
  if (!split.leader) {
    return t('worldstate.invasions.tie', { value: split.attacker })
  }
  const side = split.leader === 'attacker' ? invasion.attacker : invasion.defender
  const share = split.leader === 'attacker' ? split.attacker : split.defender
  return t('worldstate.invasions.leading', {
    faction: matchFactionLabel(side.faction, side.factionKey),
    value: share,
  })
}
function invasionLeaderColor(invasion: Invasion): string {
  const split = splitInvasionProgress(invasion.completion)
  if (!split.leader) return factionColor('unknown')
  const side = split.leader === 'attacker' ? invasion.attacker : invasion.defender
  return invasionColor(side.faction, side.factionKey)
}
function invasionLeaderStyle(invasion: Invasion): Record<string, string> {
  const color = invasionLeaderColor(invasion)
  return { borderColor: `${color}66`, backgroundColor: `${color}1f`, color }
}

function rewardText(name: string, count: number): string {
  return count > 1 ? `${name} ×${count}` : name
}
function eventProgress(event: WorldEvent): number {
  if (!event.maximumScore || event.maximumScore <= 0) return 0
  return clampPercent((event.currentScore / event.maximumScore) * 100)
}
function globalUpgradeEffect(upgrade: {
  upgrade: string
  operationSymbol: string
  value: number
}): string {
  return `${upgrade.upgrade} ${upgrade.operationSymbol}${upgrade.value}`.trim()
}
function alertTagLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const key = `worldstate.alerts.tags.${tag}`
  return te(key) ? t(key) : null
}
function formatStanding(value: number): string {
  return value.toLocaleString(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US')
}

function descendiaTypeLabel(typeKey: string, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim()
  const key = `worldstate.descendia.types.${typeKey}`
  if (te(key)) return t(key)
  return titleCaseKey(typeKey.replace(/^DT_/, ''))
}
function descendiaFactionLabel(challenge: DescendiaChallenge): string {
  const match = matchFaction(challenge.challengeKey, challenge.challenge)
  if (!match) return ''
  const key = `worldstate.factions.${match}`
  return te(key) ? t(key) : match
}
function descendiaFactionIcon(challenge: DescendiaChallenge): string | null {
  const match = matchFaction(challenge.challengeKey, challenge.challenge)
  return match ? `/worldstate/factions/${match}.webp` : null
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
  const rewards = world.value?.descendia?.rewards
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
  () => world.value?.descendia?.rewards?.[descendiaDifficulty.value] ?? [],
)

// ---------- Navigation ----------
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
      { key: 'sentient', label: t('worldstate.nav.sentient') },
    ],
  },
])

const validViewKeys = computed(() => {
  const keys = new Set<string>()
  for (const group of navGroups.value) {
    for (const item of group.items) keys.add(item.key)
  }
  return keys
})
const activeView = computed<ViewKey>(() => {
  const value = route.query.view
  if (typeof value === 'string' && validViewKeys.value.has(value)) return value as ViewKey
  return 'custom'
})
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
    case 'calendar':
      return t('worldstate.desc.calendar')
    default:
      return ''
  }
})
function selectView(key: ViewKey) {
  void router.replace({
    path: '/worldstate',
    query: key === 'custom' ? {} : { view: key },
  })
}

// ---------- Bounty hubs ----------
const expandedBountyJobs = ref<string[]>([])
watch(activeView, () => {
  expandedBountyJobs.value = []
  flashSalesExpanded.value = false
})
const activeBountyHubId = computed<BountyHubId | null>(() =>
  activeView.value.startsWith('bounty:')
    ? (activeView.value.slice('bounty:'.length) as BountyHubId)
    : null,
)
const activeBountyGroup = computed<BountyGroup | null>(() => {
  const hubId = activeBountyHubId.value
  if (!hubId) return null
  return world.value?.bounties.find((group) => group.hubId === hubId) ?? null
})
const activeBountyLabel = computed(() =>
  activeBountyHubId.value ? t(`worldstate.bounty.hubs.${activeBountyHubId.value}`) : '',
)
function isBountyJobExpanded(jobId: string): boolean {
  return expandedBountyJobs.value.includes(jobId)
}
function toggleBountyJob(jobId: string) {
  expandedBountyJobs.value = expandedBountyJobs.value.includes(jobId)
    ? expandedBountyJobs.value.filter((entry) => entry !== jobId)
    : [...expandedBountyJobs.value, jobId]
}
function bountyRotationLabel(rotation: string): string {
  if (rotation === 'all') return t('worldstate.bounty.rotationAll')
  return t('worldstate.bounty.rotation', { rotation })
}

// ---------- Archimedea ----------
const activeArchimedeaType = computed<'deep' | 'temporal' | null>(() =>
  activeView.value === 'archimedea:deep'
    ? 'deep'
    : activeView.value === 'archimedea:temporal'
      ? 'temporal'
      : null,
)

function modifierText(modifier: { key: string; name: string; description: string }) {
  return localizeArchimedeaText(modifier.key, modifier, lang.value)
}
function deviationText(deviation: { key: string; name: string; description: string }) {
  return localizeArchimedeaText(deviation.key, deviation, lang.value)
}
function riskText(risk: { key: string; name: string; description: string }) {
  return localizeArchimedeaText(risk.key, risk, lang.value)
}

// ---------- Shops ----------
const vaultTrader = computed(() => world.value?.vaultTrader ?? null)
const activeWeaponShop = computed<RotatingShop | null>(() => {
  const id =
    activeView.value === 'ergoGlast'
      ? 'ergoGlast'
      : activeView.value === 'eleanor'
        ? 'eleanor'
        : null
  if (!id) return null
  return world.value?.weaponShops.find((shop) => shop.id === id) ?? null
})
const flashSalesExpanded = ref(false)
const visibleFlashSales = computed<FlashSale[]>(() => {
  const sales = world.value?.flashSales ?? []
  return flashSalesExpanded.value ? sales : sales.slice(0, 24)
})
const hasHiddenFlashSales = computed(() => (world.value?.flashSales?.length ?? 0) > 24)
function flashSaleCurrency(sale: FlashSale): string {
  return sale.premiumPrice !== null
    ? '/worldstate/rewards/platinum.webp'
    : '/worldstate/rewards/credits.webp'
}
function flashSalePrice(sale: FlashSale, value: number): string {
  return sale.premiumPrice !== null
    ? t('worldstate.shops.platinum', { value })
    : t('worldstate.shops.credits', { value })
}
function weaponCategoryLabel(category: string): string {
  const key = `worldstate.shops.categories.${category}`
  return te(key) ? t(key) : category
}
function shopElementLabel(element: string): string {
  const key = `worldstate.shops.elements.${element}`
  return te(key) ? t(key) : element
}
function shopCurrencyLabel(shop: RotatingShop): string {
  return shop.currencyKey === 'liveHeartcell'
    ? t('worldstate.currencies.liveHeartcell')
    : t('worldstate.currencies.corruptedHolokey')
}
function shopCurrencyIcon(shop: RotatingShop): string {
  if (shop.currencyIconUrl) return shop.currencyIconUrl
  return shop.id === 'eleanor'
    ? '/worldstate/rewards/live-heartcell.webp'
    : '/worldstate/rewards/corrupted-holokey.webp'
}

// ---------- Arbitration ----------
const arbitrationTab = ref<'schedule' | 'exchange'>('schedule')
const arbitrationMission = ref('__all__')
const arbitrationFaction = ref('__all__')
const arbitrationMissions = computed(() => [
  {
    value: '__all__',
    label: `${t('worldstate.arbitration.missionFilter')}${colon.value} ${t('worldstate.arbitration.all')}`,
  },
  ...Array.from(new Set((world.value?.arbitrationSchedule ?? []).map((entry) => entry.missionType)))
    .sort()
    .map((mission) => ({ value: mission, label: mission })),
])
const arbitrationFactions = computed(() => [
  {
    value: '__all__',
    label: `${t('worldstate.arbitration.factionFilter')}${colon.value} ${t('worldstate.arbitration.all')}`,
  },
  ...Array.from(new Set((world.value?.arbitrationSchedule ?? []).map((entry) => entry.faction)))
    .sort()
    .map((faction) => ({ value: faction, label: faction })),
])
const arbitrationScheduleFiltered = computed<ArbitrationScheduleEntry[]>(() =>
  (world.value?.arbitrationSchedule ?? []).filter((entry) => {
    if (arbitrationMission.value !== '__all__' && entry.missionType !== arbitrationMission.value)
      return false
    if (arbitrationFaction.value !== '__all__' && entry.faction !== arbitrationFaction.value)
      return false
    return true
  }),
)
const arbitrationDayGroups = computed(() => {
  const groups: Array<{ key: string; label: string; entries: ArbitrationScheduleEntry[] }> = []
  const map = new Map<string, { key: string; label: string; entries: ArbitrationScheduleEntry[] }>()
  for (const entry of arbitrationScheduleFiltered.value) {
    const date = new Date(entry.activation)
    if (Number.isNaN(date.getTime())) continue
    const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
    let group = map.get(key)
    if (!group) {
      group = {
        key,
        label: new Intl.DateTimeFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(date),
        entries: [],
      }
      map.set(key, group)
      groups.push(group)
    }
    group.entries.push(entry)
  }
  return groups
})

// ---------- Alerts / Events ----------

// ---------- Calendar ----------
const CALENDAR_EVENT_CLASSES: Record<CalendarEvent['type'], string> = {
  challenge: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300',
  reward: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  upgrade: 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300',
  plot: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300',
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
  return event.description
    ? `${label}: ${event.title} — ${event.description}`
    : `${label}: ${event.title}`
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
function calendarTypeBadgeColor(
  type: CalendarEvent['type'],
): 'warning' | 'success' | 'primary' | 'info' | 'neutral' {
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
const calendarSeason = computed<CalendarSeason | null>(() => {
  const seasons = world.value?.calendar?.seasons ?? []
  if (!seasons.length) return null
  return seasons.find((season) => season.active) ?? seasons[0] ?? null
})
const calendarToday = computed(() => {
  const season = calendarSeason.value
  return season ? resolveCalendarDate(season, serverNow.value) : null
})
const calendarWeekdayLabels = computed<string[]>(() => {
  const formatter = new Intl.DateTimeFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  })
  const monday = Date.UTC(1999, 0, 4)
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(monday + index * 86_400_000)),
  )
})
const calendarMonths = computed(() => {
  const season = calendarSeason.value
  if (!season) return []
  const eventsByDate = new Map<string, CalendarEvent[]>()
  for (const day of season.days) eventsByDate.set(day.date, day.events)
  const monthFormatter = new Intl.DateTimeFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: 'long',
    timeZone: 'UTC',
  })
  return season.months.map((month) => {
    const first = new Date(Date.UTC(1999, month - 1, 1))
    const daysInMonth = new Date(Date.UTC(1999, month, 0)).getUTCDate()
    const leading = (first.getUTCDay() + 6) % 7
    const cells: Array<{
      key: string
      dayNumber: number | null
      date: string | null
      events: CalendarEvent[]
    }> = []
    for (let index = 0; index < leading; index += 1) {
      cells.push({ key: `lead-${month}-${index}`, dayNumber: null, date: null, events: [] })
    }
    for (let dayOfMonth = 1; dayOfMonth <= daysInMonth; dayOfMonth += 1) {
      const date = `1999-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`
      cells.push({ key: date, dayNumber: dayOfMonth, date, events: eventsByDate.get(date) ?? [] })
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `tail-${month}-${cells.length}`, dayNumber: null, date: null, events: [] })
    }
    const weeks: Array<typeof cells> = []
    for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
    const label = lang.value === 'zh-CN' ? `${month}月` : monthFormatter.format(first)
    return { month, label, weeks }
  })
})
const selectedCalendarMonth = ref<number | null>(null)
const selectedCalendarDate = ref<string | null>(null)
const selectedCalendarMonthView = computed(() => {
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
function selectCalendarMonth(month: number) {
  selectedCalendarMonth.value = month
  selectedCalendarDate.value = calendarDefaultDate(month)
}
const selectedCalendarCell = computed(() => {
  const monthView = selectedCalendarMonthView.value
  if (!monthView || !selectedCalendarDate.value) return null
  return monthView.weeks.flat().find((cell) => cell.date === selectedCalendarDate.value) ?? null
})
const CALENDAR_GROUP_ORDER: CalendarEvent['type'][] = [
  'challenge',
  'reward',
  'upgrade',
  'plot',
  'other',
]
const selectedCalendarGroups = computed(() => {
  const events = selectedCalendarCell.value?.events ?? []
  const groups: Array<{
    type: CalendarEvent['type']
    label: string
    choice: string | null
    events: CalendarEvent[]
  }> = []
  for (const type of CALENDAR_GROUP_ORDER) {
    const items = events.filter((event) => event.type === type)
    if (!items.length) continue
    const choice =
      type === 'reward' || type === 'upgrade' ? calendarChoiceLabel(items.length) : null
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
  return new Intl.DateTimeFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(parsed)
})
const selectedCalendarIsToday = computed(() =>
  Boolean(selectedCalendarDate.value && selectedCalendarDate.value === calendarToday.value?.date),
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

// ---------- Helpers/format ----------
const updatedLabel = computed(() =>
  world.value ? t('worldstate.updatedAt', { time: formatFull(world.value.meta.generatedAt) }) : '',
)
function formatClanWeeklyCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(lang.value === 'zh-CN' ? 'zh-CN' : 'en-US').format(value)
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
function conclaveCategoryLabel(categoryKey: string, fallback: string): string {
  const key = `worldstate.conclave.categories.${categoryKey}`
  return te(key) ? t(key) : fallback
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('worldstate.title')" :subtitle="t('worldstate.subtitle')">
      <UButton
        to="/planning?tab=todos"
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-tabler-list-check">
        {{ t('nav.planning') }}
      </UButton>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-tabler-refresh"
        :loading="worldQuery.isFetching.value"
        @click="worldQuery.refetch()">
        {{ worldQuery.isFetching.value ? t('worldstate.refreshing') : t('worldstate.refresh') }}
      </UButton>
    </PageHeader>

    <LoadingBlock v-if="worldQuery.isPending.value" :label="t('worldstate.loading')" />
    <ErrorBlock
      v-else-if="worldQuery.isError.value"
      :message="(worldQuery.error.value as Error)?.message"
      @retry="worldQuery.refetch()" />
    <div v-else-if="world" class="wf-scroll -mr-2 min-h-0 flex-1 overflow-y-auto pr-2 pb-4">
      <div class="space-y-4">
        <div
          v-if="world.meta.stale"
          class="rounded-xl border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
          {{ t('worldstate.staleDescription') }}
        </div>
        <div class="flex items-center justify-between text-[11px] text-muted">
          <span>{{ updatedLabel }}</span>
          <span>{{ t('worldstate.clock.time') }}{{ colon }} {{ utcNowLabel }}</span>
        </div>

        <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article class="rounded-2xl border border-default bg-elevated/20 p-4">
            <div class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('worldstate.clock.utcNow') }}
            </div>
            <p
              class="mt-2 font-mono text-base font-semibold tabular-nums text-highlighted sm:text-lg">
              {{ utcNowLabel }}
            </p>
            <div class="mt-2 border-t border-default/60 pt-2 text-xs text-muted">
              <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span>{{ t('worldstate.clock.localTime') }}</span>
                <span class="font-mono font-medium tabular-nums text-toned">
                  {{ localTimeLabel }}
                </span>
              </div>
              <div v-if="localTimeZone" class="mt-0.5 text-[10px] text-dimmed">
                {{ localTimeZone }} · PC
              </div>
            </div>
          </article>
          <article class="rounded-2xl border border-default bg-elevated/20 p-4">
            <div class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('worldstate.clock.dailyReset') }}
            </div>
            <p class="mt-2 text-base font-semibold tabular-nums text-highlighted sm:text-lg">
              {{ remainingLabel(world.world.dailyReset) }}
            </p>
            <p class="mt-1 text-xs text-muted">{{ formatReset(world.world.dailyReset) }}</p>
          </article>
          <article class="rounded-2xl border border-default bg-elevated/20 p-4">
            <div class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('worldstate.clock.weeklyReset') }}
            </div>
            <p class="mt-2 text-base font-semibold tabular-nums text-highlighted sm:text-lg">
              {{ remainingLabel(world.world.weeklyReset) }}
            </p>
            <p class="mt-1 text-xs text-muted">{{ formatReset(world.world.weeklyReset) }}</p>
          </article>
          <article class="rounded-2xl border border-default bg-elevated/20 p-4">
            <div class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('worldstate.clock.buildLabel') }}
            </div>
            <p
              class="mt-2 font-mono text-base font-semibold text-highlighted"
              :title="world.world.buildLabel">
              {{ gameBuildVersion }}
            </p>
            <p class="mt-1 text-[11px] leading-4 text-muted">
              {{ t('worldstate.clock.buildLabelHint') }}
            </p>
          </article>
        </section>

        <div class="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside
            class="min-w-0 lg:sticky lg:top-3 lg:z-20 lg:max-h-[calc(100vh-7.5rem)] lg:self-start">
            <div
              class="wf-scroll flex flex-col rounded-2xl border border-default/80 bg-elevated/30 p-2 shadow-sm lg:max-h-[calc(100vh-7.5rem)] lg:min-h-0">
              <div
                class="flex gap-3 overflow-x-auto lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain lg:px-0.5 lg:py-0.5">
                <div v-for="group in navGroups" :key="group.key" class="shrink-0">
                  <p
                    v-if="group.label"
                    class="mb-1.5 hidden px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted lg:block">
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
                          ? 'bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/20'
                          : 'text-toned hover:bg-elevated/80 hover:text-highlighted'
                      "
                      :aria-current="activeView === item.key ? 'true' : undefined"
                      @click="selectView(item.key)">
                      <span
                        class="hidden size-1.5 shrink-0 rounded-full lg:block"
                        :class="activeView === item.key ? 'bg-primary' : 'bg-transparent'"
                        aria-hidden="true" />
                      <span class="truncate">{{ item.label }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          <section class="min-w-0 space-y-4">
            <WorldStateCustomDashboard
              v-if="activeView === 'custom'"
              :data="world"
              :server-now="serverNow"
              @open="selectView($event as ViewKey)" />

            <template v-else>
              <div class="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 class="text-xl font-bold tracking-tight text-highlighted">
                    {{ activeNavItem?.label }}
                  </h2>
                  <p class="mt-1 text-sm text-muted">{{ activeDescription }}</p>
                </div>
              </div>

              <!-- Cycles -->
              <UCard v-if="activeView === 'cycles'">
                <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <article
                    v-for="item in basicCycles"
                    :key="item.key"
                    class="overflow-hidden rounded-2xl border bg-default"
                    :style="{
                      borderColor: `${cycleAccent(cycleStateOf(item.cycle)).color}55`,
                      background: `radial-gradient(120% 90% at 100% 0%, ${cycleAccent(cycleStateOf(item.cycle)).color}1c 0%, transparent 55%)`,
                    }">
                    <div class="relative h-24 overflow-hidden sm:h-28">
                      <img
                        :src="cycleImage(item.key)"
                        alt=""
                        loading="lazy"
                        class="size-full object-cover" />
                      <div
                        class="pointer-events-none absolute inset-0"
                        style="
                          background: linear-gradient(
                            180deg,
                            rgba(0, 0, 0, 0.05) 0%,
                            rgba(8, 10, 14, 0.78) 100%
                          );
                        " />
                      <span
                        class="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur">
                        <span
                          class="size-1.5 animate-pulse rounded-full"
                          :style="{
                            backgroundColor: cycleAccent(cycleStateOf(item.cycle)).color,
                          }" />
                        {{ t('worldstate.cycles.live') }}
                      </span>
                      <h3
                        class="absolute bottom-2 left-3 text-base font-semibold text-white drop-shadow">
                        {{ t(`worldstate.cycles.${item.key}`) }}
                      </h3>
                    </div>
                    <div class="p-4">
                      <div class="flex flex-nowrap items-center justify-between gap-2">
                        <span
                          class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-semibold"
                          :style="{
                            backgroundColor: `${cycleAccent(cycleStateOf(item.cycle)).color}22`,
                            color: cycleAccent(cycleStateOf(item.cycle)).color,
                            boxShadow: `inset 0 0 0 1px ${cycleAccent(cycleStateOf(item.cycle)).color}66`,
                          }">
                          <img
                            v-if="cycleAccent(cycleStateOf(item.cycle)).image"
                            :src="cycleAccent(cycleStateOf(item.cycle)).image"
                            alt=""
                            class="size-[18px] shrink-0 object-contain" />
                          <UIcon
                            v-else-if="cycleAccent(cycleStateOf(item.cycle)).icon"
                            :name="cycleAccent(cycleStateOf(item.cycle)).icon || ''"
                            class="size-4" />
                          {{ cycleStateLabel(cycleStateOf(item.cycle)) }}
                        </span>
                        <span
                          class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted">
                          <UIcon name="i-tabler-hourglass" class="size-3.5" />
                          {{ t('worldstate.cycles.countdown') }}
                        </span>
                      </div>
                      <div class="mt-3 text-2xl font-semibold tabular-nums text-highlighted">
                        {{ remainingLabel(item.cycle.expiry) }}
                      </div>
                      <div class="mt-1 text-xs text-muted">
                        {{ t('worldstate.cycles.nextChange') }}{{ colon }}
                        {{ formatDateTime(item.cycle.expiry) }}
                      </div>
                      <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div
                          class="h-full rounded-full transition-all duration-700"
                          :style="{
                            width: `${cycleProgress(item.cycle, serverNow)}%`,
                            backgroundColor: cycleAccent(cycleStateOf(item.cycle)).color,
                          }" />
                      </div>
                    </div>
                  </article>

                  <article
                    class="overflow-hidden rounded-2xl border bg-default sm:col-span-2 xl:col-span-3"
                    :style="{
                      borderColor: `${cycleAccent(cycleStateOf(world.cycles.duviri)).color}55`,
                      background: `radial-gradient(120% 90% at 100% 0%, ${cycleAccent(cycleStateOf(world.cycles.duviri)).color}1c 0%, transparent 55%)`,
                    }">
                    <div class="grid sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
                      <div class="relative h-28 overflow-hidden sm:h-auto">
                        <img
                          :src="cycleImage('duviri')"
                          alt=""
                          loading="lazy"
                          class="size-full object-cover" />
                        <div
                          class="pointer-events-none absolute inset-0"
                          style="
                            background: linear-gradient(
                              180deg,
                              rgba(0, 0, 0, 0.08) 0%,
                              rgba(8, 10, 14, 0.72) 100%
                            );
                          " />
                        <h3
                          class="absolute bottom-2 left-3 text-base font-semibold text-white drop-shadow">
                          {{ t('worldstate.cycles.duviri') }}
                        </h3>
                      </div>
                      <div class="p-4">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                          <span
                            class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold"
                            :style="{
                              backgroundColor: `${cycleAccent(cycleStateOf(world.cycles.duviri)).color}22`,
                              color: cycleAccent(cycleStateOf(world.cycles.duviri)).color,
                            }">
                            {{ cycleStateLabel(cycleStateOf(world.cycles.duviri)) }}
                          </span>
                          <div class="text-right">
                            <div class="inline-flex items-center gap-1 text-xs text-muted">
                              <UIcon name="i-tabler-hourglass" class="size-3.5" />
                              {{ t('worldstate.cycles.countdown') }}
                            </div>
                            <div class="text-2xl font-semibold tabular-nums text-highlighted">
                              {{ remainingLabel(world.cycles.duviri.expiry) }}
                            </div>
                            <div class="text-xs text-muted">
                              {{ t('worldstate.cycles.nextChange') }}{{ colon }}
                              {{ formatDateTime(world.cycles.duviri.expiry) }}
                            </div>
                          </div>
                        </div>
                        <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div
                            class="h-full rounded-full"
                            :style="{
                              width: `${cycleProgress(world.cycles.duviri, serverNow)}%`,
                              backgroundColor: cycleAccent(cycleStateOf(world.cycles.duviri)).color,
                            }" />
                        </div>
                        <div class="mt-3 grid gap-2.5 sm:grid-cols-2">
                          <div
                            v-for="choice in world.cycles.duviri.choices"
                            :key="choice.categoryKey"
                            class="rounded-lg border border-default bg-elevated/25 p-3">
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

              <!-- Bounty hub -->
              <UCard v-else-if="activeBountyHubId">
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
                    class="rounded-lg border border-default p-3">
                    <button
                      type="button"
                      class="flex w-full items-start justify-between gap-3 text-left"
                      :aria-expanded="isBountyJobExpanded(job.id)"
                      @click="toggleBountyJob(job.id)">
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-xs font-medium uppercase tracking-wide text-muted">
                            {{ t('worldstate.bounty.index', { n: index + 1 }) }}
                          </span>
                          <UBadge color="neutral" variant="soft" size="sm">
                            {{
                              t('worldstate.bounty.levels', {
                                min: job.minLevel,
                                max: job.maxLevel,
                              })
                            }}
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
                          <UBadge
                            v-if="job.steelPathBonus"
                            color="warning"
                            variant="soft"
                            size="sm">
                            {{
                              t('worldstate.bounty.steelPathBonus', { bonus: job.steelPathBonus })
                            }}
                          </UBadge>
                          <UBadge
                            v-if="job.stageStandings.length"
                            color="primary"
                            variant="soft"
                            size="sm">
                            {{
                              t('worldstate.bounty.stageCount', {
                                count: job.stageStandings.length,
                              })
                            }}
                          </UBadge>
                        </div>
                        <div class="mt-1.5 font-medium text-highlighted">{{ jobName(job) }}</div>
                        <p v-if="jobDescription(job)" class="mt-1 text-xs leading-5 text-muted">
                          {{ jobDescription(job) }}
                        </p>
                        <div
                          v-if="job.nodeName || job.allyName"
                          class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-toned">
                          <span v-if="job.nodeName">
                            {{ job.nodeName }}
                            <template v-if="job.nodeMissionType">
                              · {{ job.nodeMissionType }}
                            </template>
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
                        class="mt-1 size-4 shrink-0 text-muted" />
                    </button>

                    <div
                      v-if="isBountyJobExpanded(job.id)"
                      class="mt-3 space-y-4 border-t border-default pt-3">
                      <div>
                        <div class="flex items-center justify-between gap-2">
                          <h4 class="text-xs font-semibold uppercase tracking-wide text-muted">
                            {{ t('worldstate.bounty.stages') }}
                          </h4>
                          <span v-if="job.stageStandings.length" class="text-xs text-muted">
                            {{
                              t('worldstate.bounty.stageCount', {
                                count: job.stageStandings.length,
                              })
                            }}
                          </span>
                        </div>
                        <ol
                          v-if="job.stageStandings.length"
                          class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          <li
                            v-for="(standing, stageIndex) in job.stageStandings"
                            :key="stageIndex"
                            class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-xs">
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
                            class="space-y-1.5">
                            <div class="flex items-center justify-between gap-2 text-xs">
                              <span class="font-medium text-toned">
                                {{ bountyRotationLabel(rotation.rotation) }}
                              </span>
                              <span class="text-muted">{{ rotation.drops.length }}</span>
                            </div>
                            <WorldStateRewardTable
                              :rewards="rotation.drops"
                              :empty-label="t('worldstate.bounty.noRewards')" />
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

              <!-- Sortie -->
              <UCard v-else-if="activeView === 'sortie'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.sortie') }}
                  </h3>
                </template>
                <div v-if="world.sortie" class="space-y-4">
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ remainingLabel(world.sortie.expiry) }}
                    </UBadge>
                    <span class="text-muted">
                      {{ t('worldstate.sortie.boss') }}{{ colon }}
                      <span class="text-highlighted">
                        {{ world.sortie.boss ?? t('worldstate.notAvailable') }}
                      </span>
                    </span>
                    <span class="inline-flex items-center gap-1.5">
                      <span class="text-muted">
                        {{ t('worldstate.sortie.faction') }}{{ colon }}
                      </span>
                      <WorldStateFactionBadge
                        :icon="factionIcon(world.sortie.faction, world.sortie.factionKey)"
                        :label="matchFactionLabel(world.sortie.faction, world.sortie.factionKey)" />
                    </span>
                  </div>
                  <ol class="grid gap-3 md:grid-cols-3">
                    <li
                      v-for="(mission, index) in world.sortie.missions"
                      :key="`${mission.nodeKey}-${index}`"
                      class="rounded-xl border border-default p-3.5">
                      <div class="text-xs font-medium uppercase tracking-wide text-muted">
                        {{ t('worldstate.sortie.stage', { n: index + 1 }) }}
                      </div>
                      <div class="mt-1 font-semibold text-highlighted">
                        {{ mission.missionType }}
                      </div>
                      <div class="text-sm text-toned">{{ mission.node }}</div>
                      <div
                        v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                        class="mt-1 text-xs tabular-nums text-muted">
                        {{
                          t('worldstate.bounty.levels', {
                            min: mission.minEnemyLevel,
                            max: mission.maxEnemyLevel,
                          })
                        }}
                      </div>
                      <div v-if="mission.modifier" class="mt-2 text-sm text-muted">
                        <span class="font-medium text-highlighted">{{ mission.modifier }}</span>
                        <p v-if="mission.modifierDescription" class="mt-1 text-xs leading-5">
                          {{ mission.modifierDescription }}
                        </p>
                      </div>
                    </li>
                  </ol>
                  <div>
                    <h4 class="mb-2 text-sm font-medium text-highlighted">
                      {{ t('worldstate.rewards.pool') }}
                    </h4>
                    <WorldStateRewardTable :rewards="world.sortie.rewards" />
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Syndicates -->
              <UCard v-else-if="activeView === 'syndicates'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.syndicates') }}
                  </h3>
                </template>
                <div v-if="world.syndicates.length" class="space-y-3">
                  <article
                    v-for="mission in world.syndicates"
                    :key="mission.id"
                    class="rounded-xl border border-default p-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h4 class="font-semibold text-highlighted">
                        <WorldStateFactionBadge
                          :icon="syndicateIcon(mission.syndicateKey, mission.syndicate)"
                          :label="mission.syndicate" />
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
                        class="rounded-lg border border-default/70 bg-elevated/30 px-3 py-2 text-sm">
                        <div class="font-medium text-highlighted">{{ node.nodeName }}</div>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span>{{ node.missionType }}</span>
                          <span
                            v-if="node.minEnemyLevel != null && node.maxEnemyLevel != null"
                            class="rounded-full bg-elevated/70 px-1.5 py-0.5 tabular-nums">
                            {{
                              t('worldstate.bounty.levels', {
                                min: node.minEnemyLevel,
                                max: node.maxEnemyLevel,
                              })
                            }}
                          </span>
                          <span
                            v-if="node.standing != null"
                            class="rounded-full bg-primary/10 px-1.5 py-0.5 font-medium tabular-nums text-primary">
                            {{ t('worldstate.syndicates.standing', { value: node.standing }) }}
                          </span>
                        </div>
                      </li>
                    </ul>
                  </article>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.syndicates.empty') }}</p>
              </UCard>

              <!-- Archon hunt -->
              <UCard v-else-if="activeView === 'archonHunt'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.archonHunt') }}
                  </h3>
                </template>
                <div v-if="world.archonHunt" class="space-y-4">
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ remainingLabel(world.archonHunt.expiry) }}
                    </UBadge>
                    <span class="text-muted">
                      {{ t('worldstate.archonHunt.boss') }}{{ colon }}
                      <span class="text-highlighted">
                        {{ world.archonHunt.boss ?? t('worldstate.notAvailable') }}
                      </span>
                    </span>
                    <span class="inline-flex items-center gap-1.5">
                      <span class="text-muted">
                        {{ t('worldstate.archonHunt.faction') }}{{ colon }}
                      </span>
                      <WorldStateFactionBadge
                        :icon="factionIcon(world.archonHunt.faction, world.archonHunt.factionKey)"
                        :label="
                          matchFactionLabel(world.archonHunt.faction, world.archonHunt.factionKey)
                        " />
                    </span>
                  </div>
                  <div
                    v-if="world.archonHunt.archonShard"
                    class="rounded-xl border border-default bg-elevated/25 p-3.5">
                    <div class="text-xs font-medium uppercase tracking-wide text-muted">
                      {{ t('worldstate.archonHunt.guaranteedShard') }}
                    </div>
                    <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span class="font-semibold text-highlighted">
                        {{ world.archonHunt.archonShard.name }}
                      </span>
                      <UBadge color="secondary" variant="soft" size="sm">
                        {{
                          t('worldstate.archonHunt.tauforgedChance', {
                            chance: Math.round(world.archonHunt.archonShard.tauforgedChance),
                          })
                        }}
                      </UBadge>
                    </div>
                    <p class="mt-1 text-xs text-muted">
                      {{ world.archonHunt.archonShard.tauforgedName }}
                    </p>
                  </div>
                  <ol class="grid gap-3 md:grid-cols-3">
                    <li
                      v-for="(mission, index) in world.archonHunt.missions"
                      :key="`${mission.nodeKey}-${index}`"
                      class="rounded-xl border border-default p-3.5">
                      <div class="text-xs font-medium uppercase tracking-wide text-muted">
                        {{ t('worldstate.sortie.stage', { n: index + 1 }) }}
                      </div>
                      <div class="mt-1 font-semibold text-highlighted">
                        {{ mission.missionType }}
                      </div>
                      <div class="text-sm text-toned">{{ mission.node }}</div>
                      <div
                        v-if="mission.minEnemyLevel != null && mission.maxEnemyLevel != null"
                        class="mt-1 text-xs tabular-nums text-muted">
                        {{
                          t('worldstate.bounty.levels', {
                            min: mission.minEnemyLevel,
                            max: mission.maxEnemyLevel,
                          })
                        }}
                      </div>
                      <div v-if="mission.modifier" class="mt-2 text-sm text-muted">
                        <span class="font-medium text-highlighted">{{ mission.modifier }}</span>
                        <p v-if="mission.modifierDescription" class="mt-1 text-xs leading-5">
                          {{ mission.modifierDescription }}
                        </p>
                      </div>
                    </li>
                  </ol>
                  <div>
                    <h4 class="mb-2 text-sm font-medium text-highlighted">
                      {{ t('worldstate.rewards.pool') }}
                    </h4>
                    <WorldStateRewardTable :rewards="world.archonHunt.rewards" />
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Archimedea -->
              <template v-else-if="activeArchimedeaType">
                <UCard>
                  <div v-if="world.archimedea.length" class="space-y-4">
                    <template v-for="entry in world.archimedea" :key="entry.id">
                      <article
                        v-if="entry.typeId === activeArchimedeaType"
                        class="rounded-xl border border-default p-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <h4 class="font-semibold text-highlighted">
                            {{ t(`worldstate.archimedea.${entry.typeId}`) }}
                          </h4>
                          <UBadge color="neutral" variant="soft" size="sm">
                            {{ remainingLabel(entry.expiry) }}
                          </UBadge>
                        </div>
                        <div class="mt-3 space-y-3">
                          <div
                            v-if="entry.personalModifiers.length"
                            class="rounded-lg border border-default p-3 text-sm">
                            <div class="text-xs font-semibold uppercase tracking-wide text-muted">
                              {{ t('worldstate.archimedea.personalModifiers') }}
                            </div>
                            <div class="mt-2 grid gap-2 sm:grid-cols-2">
                              <div
                                v-for="modifier in entry.personalModifiers"
                                :key="modifier.key"
                                class="rounded-md border border-default/70 bg-elevated/20 px-2.5 py-2 text-xs">
                                <div class="font-medium text-highlighted">
                                  {{ modifierText(modifier).name }}
                                </div>
                                <p class="mt-0.5 leading-5 text-muted">
                                  {{ modifierText(modifier).description }}
                                </p>
                              </div>
                            </div>
                          </div>
                          <div
                            v-for="(mission, index) in entry.missions"
                            :key="`${entry.id}-${index}`"
                            class="rounded-lg border border-default p-3 text-sm">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <span class="font-medium text-highlighted">
                                {{ mission.missionType }}
                              </span>
                              <WorldStateFactionBadge
                                :icon="factionIcon(mission.faction, mission.factionKey)"
                                :label="matchFactionLabel(mission.faction, mission.factionKey)" />
                            </div>
                            <div v-if="mission.deviation" class="mt-2 text-xs">
                              <span class="font-medium text-toned">
                                {{ t('worldstate.archimedea.deviation') }}{{ colon }}
                              </span>
                              <span class="text-highlighted">
                                {{ deviationText(mission.deviation).name }}
                              </span>
                              <p class="mt-0.5 leading-5 text-muted">
                                {{ deviationText(mission.deviation).description }}
                              </p>
                            </div>
                            <div v-if="mission.risks.length" class="mt-2 space-y-1.5">
                              <div class="text-xs font-medium text-toned">
                                {{ t('worldstate.archimedea.risks') }}
                              </div>
                              <div
                                v-for="risk in mission.risks"
                                :key="risk.key"
                                class="text-xs leading-5 text-muted">
                                <span class="text-highlighted">{{ riskText(risk).name }}</span>
                                <UBadge
                                  v-if="risk.isHard"
                                  color="error"
                                  variant="soft"
                                  size="xs"
                                  class="ml-1 align-middle">
                                  {{ t('worldstate.archimedea.hard') }}
                                </UBadge>
                                <span>— {{ riskText(risk).description }}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div v-if="entry.rewards.length" class="mt-4 border-t border-default pt-3">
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
                              class="rounded-lg border border-default/70 bg-elevated/20 p-2.5 text-xs">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <UBadge color="primary" variant="soft" size="sm">
                                  {{ step.threshold }}
                                </UBadge>
                                <span class="font-medium text-toned">{{ step.tier }}</span>
                              </div>
                              <div class="mt-1.5 flex flex-wrap gap-1">
                                <span
                                  v-for="(item, itemIndex) in step.items"
                                  :key="`${item}-${itemIndex}`"
                                  class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pl-1.5 pr-2.5 text-xs text-toned">
                                  <img
                                    v-if="step.itemIcons?.[itemIndex]"
                                    :src="step.itemIcons[itemIndex] || undefined"
                                    alt=""
                                    loading="lazy"
                                    class="size-5 shrink-0 object-contain" />
                                  <span>{{ item }}</span>
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    </template>
                    <p
                      v-if="
                        !world.archimedea.some((entry) => entry.typeId === activeArchimedeaType)
                      "
                      class="text-sm text-muted">
                      {{ t('worldstate.notAvailable') }}
                    </p>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
                </UCard>
              </template>

              <!-- Descendia -->
              <UCard v-else-if="activeView === 'descendia'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.descendia') }}
                    </h3>
                    <UBadge v-if="world.descendia" color="neutral" variant="soft" size="sm">
                      {{ remainingLabel(world.descendia.expiry) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.descendia" class="space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-sm text-muted">
                      {{ t('worldstate.descendia.floors') }} ·
                      {{ world.descendia.challenges.length }}
                    </p>
                    <div
                      class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
                      role="group">
                      <button
                        type="button"
                        class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                        :class="
                          descendiaDifficulty === 'normal'
                            ? 'bg-primary text-inverted shadow-sm'
                            : 'text-muted hover:text-highlighted'
                        "
                        :aria-pressed="descendiaDifficulty === 'normal'"
                        @click="descendiaDifficulty = 'normal'">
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
                        @click="descendiaDifficulty = 'steelPath'">
                        {{ t('worldstate.descendia.steelPath') }}
                      </button>
                    </div>
                  </div>
                  <ol class="space-y-2">
                    <li
                      v-for="challenge in world.descendia.challenges"
                      :key="challenge.index"
                      class="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] lg:items-stretch">
                      <div class="h-full rounded-xl border border-default p-3.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <span
                            class="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary">
                            {{ challenge.index }}
                          </span>
                          <span class="font-medium text-highlighted">
                            {{ descendiaChallengeLabel(challenge) }}
                          </span>
                          <WorldStateFactionBadge
                            v-if="descendiaFactionIcon(challenge)"
                            :icon="descendiaFactionIcon(challenge) || ''"
                            :label="descendiaFactionLabel(challenge)" />
                          <UBadge color="neutral" variant="soft" size="sm">
                            {{ descendiaTypeLabel(challenge.typeKey, challenge.type) }}
                          </UBadge>
                          <UBadge v-if="challenge.level" color="primary" variant="soft" size="sm">
                            {{ challenge.level }}
                          </UBadge>
                        </div>
                        <div
                          v-if="challenge.specs.length"
                          class="mt-2 text-xs leading-5 text-muted">
                          <span class="font-medium text-toned">
                            {{ t('worldstate.descendia.specs') }}{{ colon }}
                          </span>
                          {{
                            challenge.specs
                              .map((item) => descendiaItemLabel(item.key, item.name))
                              .join(' · ')
                          }}
                        </div>
                        <div
                          v-if="challenge.auras.length"
                          class="mt-1 text-xs leading-5 text-muted">
                          <span class="font-medium text-toned">
                            {{ t('worldstate.descendia.auras') }}{{ colon }}
                          </span>
                          {{
                            challenge.auras
                              .map((item) => descendiaItemLabel(item.key, item.name))
                              .join(' · ')
                          }}
                        </div>
                      </div>
                      <div
                        v-if="descendiaFloorRewards(challenge.index).length"
                        class="flex items-stretch gap-2">
                        <div
                          aria-hidden="true"
                          class="ml-1 w-3 shrink-0 rounded-r-md border-y-2 border-r-2 border-primary/50" />
                        <div
                          class="min-w-0 flex-1 space-y-1.5 rounded-xl border border-default/70 bg-elevated/20 p-2.5">
                          <div class="text-xs font-semibold text-highlighted">
                            {{ t('worldstate.descendia.floorReward', { n: challenge.index }) }}
                          </div>
                          <div
                            v-for="reward in descendiaFloorRewards(challenge.index)"
                            :key="`${reward.path}-${reward.tier}`"
                            class="space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <UBadge
                                :color="reward.path === 'steelPath' ? 'warning' : 'primary'"
                                variant="soft"
                                size="sm">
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
                                :key="`${item}-${itemIndex}`"
                                class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pl-1.5 pr-2.5 text-xs text-toned">
                                <img
                                  v-if="reward.itemIcons?.[itemIndex]"
                                  :src="reward.itemIcons[itemIndex] || undefined"
                                  alt=""
                                  loading="lazy"
                                  class="size-5 shrink-0 object-contain" />
                                <span>{{ item }}</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  </ol>
                  <div v-if="world.descendia.rewards" class="border-t border-default pt-4">
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-sm font-semibold text-highlighted">
                        {{ t('worldstate.descendia.rewardsTitle') }} · {{ descendiaPathLabel }}
                      </h4>
                      <span class="text-xs text-muted">
                        {{ t('worldstate.descendia.rewardsNote') }}
                      </span>
                    </div>
                    <div class="mt-3 space-y-2">
                      <div
                        v-for="group in selectedDescendiaRewards"
                        :key="`${group.infernums}-${group.tier}`"
                        class="rounded-lg border border-default/70 bg-elevated/20 p-2.5 text-xs">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <UBadge color="primary" variant="soft" size="sm">
                            {{ t('worldstate.descendia.infernums', { list: group.infernums }) }}
                          </UBadge>
                          <span class="font-medium text-toned">{{ group.tier }}</span>
                        </div>
                        <div class="mt-1.5 flex flex-wrap gap-1">
                          <span
                            v-for="(item, itemIndex) in group.items"
                            :key="`${item}-${itemIndex}`"
                            class="inline-flex items-center gap-1.5 rounded-full bg-elevated/70 py-0.5 pl-1.5 pr-2.5 text-xs text-toned">
                            <img
                              v-if="group.itemIcons?.[itemIndex]"
                              :src="group.itemIcons[itemIndex] || undefined"
                              alt=""
                              loading="lazy"
                              class="size-5 shrink-0 object-contain" />
                            <span>{{ item }}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.descendia.empty') }}</p>
              </UCard>

              <!-- Clan weekly -->
              <UCard v-else-if="activeView === 'clanWeekly'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.clanWeekly') }}
                    </h3>
                    <UBadge
                      v-if="world.clanWeekly.expiresAt"
                      color="neutral"
                      variant="soft"
                      size="sm">
                      {{ remainingLabel(world.clanWeekly.expiresAt) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.clanWeekly.weeks.length" class="space-y-4">
                  <p class="text-xs text-muted">
                    {{ t('worldstate.clanWeekly.note') }}
                    <template v-if="world.clanWeekly.updatedAt">
                      ·
                      {{
                        t('worldstate.clanWeekly.updatedAt', {
                          time: formatDateTime(world.clanWeekly.updatedAt),
                        })
                      }}
                    </template>
                  </p>
                  <article
                    v-for="(week, weekIndex) in world.clanWeekly.weeks"
                    :key="`${week.week ?? 'week'}-${weekIndex}`"
                    class="rounded-xl border border-default p-3 sm:p-4">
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
                    <p class="mt-1 text-base font-semibold text-highlighted">
                      {{ week.bonusRegion }}
                    </p>
                    <ul v-if="week.rewards.length" class="mt-3 space-y-2">
                      <li
                        v-for="(reward, rewardIndex) in week.rewards"
                        :key="`${reward.uniqueName}-${rewardIndex}`"
                        class="flex items-center gap-2.5 rounded-lg border border-default/70 bg-elevated/30 px-3 py-2">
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
                        <UBadge
                          color="primary"
                          variant="soft"
                          size="sm"
                          class="shrink-0 tabular-nums">
                          {{
                            clanWeeklyPercent(week.rewards, rewardIndex) != null
                              ? `${clanWeeklyPercent(week.rewards, rewardIndex)}%`
                              : '—'
                          }}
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

              <!-- Steel Path -->
              <UCard v-else-if="activeView === 'steelPath'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.steelPath') }}
                    </h3>
                    <UBadge v-if="world.steelPath" color="warning" variant="soft" size="sm">
                      {{ remainingLabel(world.steelPath.expiry) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.steelPath" class="space-y-4">
                  <div>
                    <h4 class="text-sm font-medium text-highlighted">
                      {{ t('worldstate.steelPath.incursions') }}
                    </h4>
                    <ul
                      v-if="world.steelPath.incursions?.nodes.length"
                      class="mt-2 grid gap-2 sm:grid-cols-2">
                      <li
                        v-for="node in world.steelPath.incursions.nodes"
                        :key="node.nodeKey"
                        class="rounded-lg border border-default px-3 py-2 text-sm">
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
                    <WorldStateSteelPathShop :steel-path="world.steelPath" />
                    <p class="mt-2 text-xs text-muted">{{ t('worldstate.steelPath.shopNote') }}</p>
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Nightwave -->
              <UCard v-else-if="activeView === 'nightwave'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.sections.nightwave') }}
                      </h3>
                      <UBadge
                        v-if="world.nightwave?.season"
                        color="secondary"
                        variant="soft"
                        size="sm">
                        {{ t('worldstate.nightwave.season', { season: world.nightwave.season }) }}
                      </UBadge>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span v-if="world.nightwave?.expiry">
                        {{ t('worldstate.nightwave.seasonEnd') }}{{ colon }}
                        {{ remainingLabel(world.nightwave.expiry) }}
                      </span>
                      <span v-if="world.nightwave?.tag">{{ world.nightwave.tag }}</span>
                    </div>
                  </div>
                </template>
                <div
                  v-if="world.nightwave && world.nightwave.activeChallenges.length"
                  class="grid gap-3 md:grid-cols-2">
                  <article
                    v-for="challenge in world.nightwave.activeChallenges"
                    :key="challenge.id"
                    class="rounded-xl border border-default p-3.5">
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
                          size="sm">
                          {{ t(`worldstate.nightwave.${nightwaveBadge(challenge)}`) }}
                        </UBadge>
                        <span class="text-xs text-muted">
                          {{
                            t('worldstate.nightwave.reputation', { value: challenge.reputation })
                          }}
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

              <!-- Void trader -->
              <UCard v-else-if="activeView === 'voidTrader'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.voidTrader') }}
                    </h3>
                    <UBadge
                      v-if="world.voidTrader"
                      :color="world.voidTrader.active ? 'success' : 'neutral'"
                      variant="soft"
                      size="sm">
                      {{ traderStatus(world.voidTrader) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.voidTrader" class="space-y-2 text-sm">
                  <div class="text-lg font-semibold text-highlighted">
                    {{ world.voidTrader.character }}
                  </div>
                  <p class="text-toned">{{ world.voidTrader.location }}</p>
                  <dl class="grid gap-2 sm:grid-cols-2">
                    <div>
                      <dt class="text-xs uppercase tracking-wide text-muted">
                        {{ t('worldstate.voidTrader.arrival') }}
                      </dt>
                      <dd class="text-highlighted">
                        {{ formatDateTime(world.voidTrader.activation) }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-xs uppercase tracking-wide text-muted">
                        {{ t('worldstate.voidTrader.departure') }}
                      </dt>
                      <dd class="text-highlighted">
                        {{ formatDateTime(world.voidTrader.expiry) }}
                      </dd>
                    </div>
                  </dl>
                  <p class="text-xs text-muted">{{ traderTimeLabel(world.voidTrader) }}</p>
                  <div class="border-t border-default pt-3">
                    <WorldStateTraderInventory :items="world.voidTrader.inventory ?? []" />
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Prime resurgence trader -->
              <UCard v-else-if="activeView === 'vaultTrader'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.vaultTrader') }}
                    </h3>
                    <UBadge
                      v-if="vaultTrader"
                      :color="vaultTrader.active ? 'success' : 'neutral'"
                      variant="soft"
                      size="sm">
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
                    class="rounded-xl border border-default bg-elevated/20 p-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="text-xs uppercase tracking-wide text-muted">
                        {{ t('worldstate.shops.nextRotation') }}
                      </div>
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{
                          t('worldstate.shops.nextRotationEnds', {
                            time: formatDateTime(vaultTrader.nextRotation.expiresAt),
                          })
                        }}
                      </UBadge>
                    </div>
                    <div class="mt-1.5 font-medium text-highlighted">
                      {{ vaultTrader.nextRotation.featuredName }}
                    </div>
                    <p v-if="vaultTrader.nextRotation.previewAt" class="mt-1 text-xs text-muted">
                      {{
                        t('worldstate.shops.nextRotationPreview', {
                          time: formatDateTime(vaultTrader.nextRotation.previewAt),
                        })
                      }}
                    </p>
                  </div>
                  <div class="border-t border-default pt-3">
                    <WorldStateTraderInventory
                      :items="vaultTrader.inventory ?? []"
                      :title="t('worldstate.shops.currentRotation')" />
                  </div>
                  <div
                    v-if="vaultTrader.primeLegendsInventory?.length"
                    class="border-t border-default pt-3">
                    <WorldStateTraderInventory
                      :items="vaultTrader.primeLegendsInventory"
                      :title="t('worldstate.shops.primeLegends')" />
                  </div>
                  <div
                    v-if="vaultTrader.evergreenInventory?.length"
                    class="border-t border-default pt-3">
                    <WorldStateTraderInventory
                      :items="vaultTrader.evergreenInventory"
                      :title="t('worldstate.shops.evergreen')" />
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Flash sales -->
              <UCard v-else-if="activeView === 'flashSales'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.flashSales') }}
                    </h3>
                    <UBadge
                      v-if="world.flashSales?.length"
                      color="primary"
                      variant="soft"
                      size="sm">
                      {{ t('worldstate.shops.itemCount', { count: world.flashSales.length }) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.flashSales?.length" class="space-y-3">
                  <ul class="grid gap-2 sm:grid-cols-2">
                    <li
                      v-for="sale in visibleFlashSales"
                      :key="sale.id"
                      class="flex items-center justify-between gap-3 rounded-xl border border-default px-3 py-2.5 text-sm">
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
                            class="inline-flex items-center gap-1 text-muted">
                            <img
                              :src="flashSaleCurrency(sale)"
                              alt=""
                              class="size-3.5 object-contain" />
                            <span class="line-through">
                              {{
                                t('worldstate.shops.originalPrice', {
                                  price: flashSalePrice(sale, sale.originalPrice),
                                })
                              }}
                            </span>
                          </span>
                          <span class="inline-flex items-center gap-1 font-medium text-highlighted">
                            <img
                              :src="flashSaleCurrency(sale)"
                              alt=""
                              class="size-3.5 object-contain" />
                            <span>
                              {{
                                t('worldstate.shops.salePrice', {
                                  price: flashSalePrice(
                                    sale,
                                    sale.premiumPrice ?? sale.creditsPrice ?? 0,
                                  ),
                                })
                              }}
                            </span>
                          </span>
                        </div>
                        <UBadge
                          v-if="sale.discount !== null && sale.discount > 0"
                          color="success"
                          variant="soft"
                          size="sm">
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
                      @click="flashSalesExpanded = !flashSalesExpanded">
                      {{
                        flashSalesExpanded
                          ? t('worldstate.shops.showLess')
                          : t('worldstate.shops.showAll', { count: world.flashSales.length })
                      }}
                    </UButton>
                  </div>
                  <p class="text-xs text-muted">{{ t('worldstate.shops.flashSalesNote') }}</p>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.shops.flashSalesEmpty') }}</p>
              </UCard>

              <!-- Rotating weapon shops -->
              <UCard v-else-if="activeView === 'ergoGlast' || activeView === 'eleanor'">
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
                    <span>
                      {{ t('worldstate.shops.rotationStarted') }}{{ colon }}
                      {{ formatDateTime(activeWeaponShop.activation) }}
                    </span>
                    <span>
                      {{ t('worldstate.shops.rotationResets') }}{{ colon }}
                      {{ formatDateTime(activeWeaponShop.expiry) }}
                    </span>
                    <span>
                      {{
                        t('worldstate.shops.rotationDays', { days: activeWeaponShop.rotationDays })
                      }}
                    </span>
                    <UBadge v-if="activeWeaponShop.batch" color="primary" variant="soft" size="sm">
                      {{ t('worldstate.shops.batch', { batch: activeWeaponShop.batch }) }}
                    </UBadge>
                    <span>
                      {{
                        t('worldstate.shops.weaponPoolCount', {
                          count: activeWeaponShop.weapons.length,
                        })
                      }}
                    </span>
                  </div>
                  <div
                    class="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-elevated/20 px-3 py-2.5 text-sm">
                    <img
                      :src="shopCurrencyIcon(activeWeaponShop)"
                      alt=""
                      class="size-5 object-contain" />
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
                      class="flex items-center gap-2.5 rounded-xl border border-default p-3">
                      <WorldStateItemIcon :src="weapon.iconUrl" :alt="weapon.name" size="md" />
                      <div class="min-w-0 flex-1">
                        <div
                          class="truncate text-sm font-medium text-highlighted"
                          :title="weapon.name">
                          {{ weapon.name }}
                        </div>
                        <div
                          v-if="
                            (weapon.nameEn && weapon.nameEn !== weapon.name) ||
                            (weapon.element && typeof weapon.bonus === 'number')
                          "
                          class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                          <span
                            v-if="weapon.nameEn && weapon.nameEn !== weapon.name"
                            class="truncate">
                            {{ weapon.nameEn }}
                          </span>
                          <span
                            v-if="weapon.element && typeof weapon.bonus === 'number'"
                            class="inline-flex items-center gap-1 rounded-full border border-default bg-elevated/30 px-2 py-0.5 text-toned">
                            <DamageTypeIcon
                              :damage-key="weapon.element"
                              :label="shopElementLabel(weapon.element)"
                              size="sm" />
                            <span>{{ shopElementLabel(weapon.element) }}</span>
                            <span class="font-mono font-medium tabular-nums text-highlighted">
                              {{
                                t('worldstate.shops.bonusValue', { value: weapon.bonus.toFixed(1) })
                              }}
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

              <!-- Teshin shop -->
              <UCard v-else-if="activeView === 'teshinShop'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.teshinShop') }}
                    </h3>
                    <UBadge v-if="world.steelPath" color="warning" variant="soft" size="sm">
                      {{ remainingLabel(world.steelPath.expiry) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.steelPath" class="space-y-3">
                  <p class="text-sm text-toned">{{ t('worldstate.shops.teshinLocation') }}</p>
                  <WorldStateSteelPathShop :steel-path="world.steelPath" />
                  <p class="text-xs text-muted">{{ t('worldstate.steelPath.shopNote') }}</p>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Acrithis shop -->
              <UCard v-else-if="activeView === 'acrithisShop'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.acrithisShop') }}
                  </h3>
                </template>
                <AcrithisShopPanel :shop="world.acrithisShop" />
              </UCard>

              <!-- Darvo -->
              <UCard v-else-if="activeView === 'darvo'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.darvo') }}
                    </h3>
                    <UBadge v-if="world.darvo" color="success" variant="soft" size="sm">
                      {{ t('worldstate.darvo.discount', { discount: world.darvo.discount }) }}
                    </UBadge>
                  </div>
                </template>
                <div v-if="world.darvo" class="space-y-3 text-sm">
                  <div class="flex flex-wrap items-baseline gap-3">
                    <span class="text-lg font-semibold text-highlighted">
                      {{ world.darvo.item }}
                    </span>
                    <span class="inline-flex items-center gap-1 text-muted">
                      <img
                        src="/worldstate/rewards/platinum.webp"
                        alt=""
                        class="size-4 object-contain" />
                      <span class="line-through">
                        {{
                          t('worldstate.darvo.originalPrice', { price: world.darvo.originalPrice })
                        }}
                      </span>
                    </span>
                    <span class="inline-flex items-center gap-1 font-medium text-success">
                      <img
                        src="/worldstate/rewards/platinum.webp"
                        alt=""
                        class="size-4 object-contain" />
                      {{ t('worldstate.darvo.salePrice', { price: world.darvo.salePrice }) }}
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
                          t('worldstate.darvo.sold', {
                            sold: world.darvo.sold,
                            total: world.darvo.total,
                          })
                        }}
                      </span>
                      <span>
                        {{ t('worldstate.darvo.remaining', { remaining: world.darvo.remaining }) }}
                      </span>
                    </div>
                  </div>
                  <p class="text-xs text-muted">{{ remainingLabel(world.darvo.expiry) }}</p>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Arbitration -->
              <UCard v-else-if="activeView === 'arbitration'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.arbitration') }}
                    </h3>
                    <UBadge v-if="world.arbitration" color="success" variant="soft" size="sm">
                      {{ remainingLabel(world.arbitration.expiry) }}
                    </UBadge>
                  </div>
                </template>
                <div class="space-y-4">
                  <div v-if="world.arbitration" class="rounded-xl border border-default p-3.5">
                    <div class="text-xs uppercase tracking-wide text-muted">
                      {{ t('worldstate.arbitration.current') }}
                    </div>
                    <div class="mt-1 font-semibold text-highlighted">
                      {{ world.arbitration.missionType }} · {{ world.arbitration.node }}
                    </div>
                    <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <WorldStateFactionBadge
                        :icon="factionIcon(world.arbitration.faction, world.arbitration.factionKey)"
                        :label="
                          matchFactionLabel(world.arbitration.faction, world.arbitration.factionKey)
                        " />
                      <span>{{ formatDateTime(world.arbitration.activation) }}</span>
                    </div>
                  </div>
                  <div
                    class="inline-flex items-center rounded-full border border-default bg-elevated/50 p-0.5">
                    <button
                      type="button"
                      class="rounded-full px-3 py-1 text-xs font-medium"
                      :class="
                        arbitrationTab === 'schedule'
                          ? 'bg-primary text-inverted shadow-sm'
                          : 'text-muted hover:text-highlighted'
                      "
                      @click="arbitrationTab = 'schedule'">
                      {{ t('worldstate.arbitration.tabSchedule') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-full px-3 py-1 text-xs font-medium"
                      :class="
                        arbitrationTab === 'exchange'
                          ? 'bg-primary text-inverted shadow-sm'
                          : 'text-muted hover:text-highlighted'
                      "
                      @click="arbitrationTab = 'exchange'">
                      {{ t('worldstate.arbitration.tabExchange') }}
                    </button>
                  </div>
                  <template v-if="arbitrationTab === 'schedule'">
                    <div class="flex flex-wrap items-center gap-2">
                      <USelect
                        v-model="arbitrationMission"
                        :items="arbitrationMissions"
                        size="sm"
                        class="w-44" />
                      <USelect
                        v-model="arbitrationFaction"
                        :items="arbitrationFactions"
                        size="sm"
                        class="w-40" />
                      <span class="ml-auto text-xs text-muted">
                        {{
                          t('worldstate.arbitration.count', {
                            count: arbitrationScheduleFiltered.length,
                          })
                        }}
                      </span>
                    </div>
                    <div v-if="!arbitrationDayGroups.length" class="text-sm text-muted">
                      {{ t('worldstate.arbitration.empty') }}
                    </div>
                    <div v-else class="space-y-3">
                      <div v-for="group in arbitrationDayGroups" :key="group.key">
                        <div class="mb-1.5 text-xs font-semibold tracking-wide text-muted">
                          {{ group.label }}
                        </div>
                        <ul class="space-y-1.5">
                          <li
                            v-for="entry in group.entries"
                            :key="`${entry.nodeKey}-${entry.activation}`"
                            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-xs">
                            <span class="font-medium text-highlighted">
                              {{ entry.missionType }} · {{ entry.node }}
                            </span>
                            <span class="flex items-center gap-2 text-muted">
                              <UBadge v-if="entry.active" color="success" variant="soft" size="sm">
                                {{ t('worldstate.arbitration.active') }}
                              </UBadge>
                              {{ formatLocalDateTime(entry.activation, lang) }} –
                              {{ formatLocalDateTime(entry.expiry, lang) }}
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <p class="text-xs text-muted">
                      {{ t('worldstate.arbitration.exchangeNote') }}
                    </p>
                    <ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      <li
                        v-for="item in world.arbitrationExchange?.items ?? []"
                        :key="item.id"
                        class="flex items-center gap-2.5 rounded-lg border border-default px-3 py-2 text-sm">
                        <WorldStateItemIcon :src="item.imageUrl" :alt="item.name" />
                        <span class="min-w-0 flex-1 truncate text-toned">{{ item.name }}</span>
                        <span class="shrink-0 text-xs tabular-nums text-muted">
                          {{ t('worldstate.arbitration.exchangeCost', { cost: item.cost }) }}
                        </span>
                      </li>
                    </ul>
                    <p class="text-xs text-muted">
                      {{ t('worldstate.arbitration.exchangeFootnote') }}
                    </p>
                  </template>
                </div>
              </UCard>

              <!-- Sentient outpost -->
              <UCard v-else-if="activeView === 'sentient'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.sentient') }}
                  </h3>
                </template>
                <div v-if="world.sentientOutpost" class="space-y-3 text-sm">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="text-lg font-semibold text-highlighted">
                      {{ world.sentientOutpost.node }}
                    </div>
                    <UBadge
                      :color="world.sentientOutpost.active ? 'success' : 'neutral'"
                      variant="soft"
                      size="sm">
                      {{
                        world.sentientOutpost.active
                          ? t('worldstate.voidTrader.active')
                          : t('home.notActive')
                      }}
                    </UBadge>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <WorldStateFactionBadge
                      :icon="factionIcon(world.sentientOutpost.faction)"
                      :label="matchFactionLabel(world.sentientOutpost.faction)" />
                    <span>{{ world.sentientOutpost.missionType }}</span>
                  </div>
                  <p class="text-xs text-muted">
                    {{ remainingLabel(world.sentientOutpost.expiry) }}
                  </p>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
              </UCard>

              <!-- Alerts and invasions -->
              <template v-else-if="activeView === 'alertsInvasions'">
                <UCard>
                  <template #header>
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.alerts') }}
                    </h3>
                  </template>
                  <div v-if="world.alerts.length" class="space-y-3">
                    <article
                      v-for="alert in world.alerts"
                      :key="alert.id"
                      class="rounded-xl border border-default p-3.5">
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div class="font-medium text-highlighted">{{ alert.description }}</div>
                          <div
                            class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-toned">
                            <WorldStateFactionBadge
                              :icon="factionIcon(alert.faction, alert.factionKey)"
                              :label="matchFactionLabel(alert.faction, alert.factionKey)" />
                            <span>· {{ alert.missionType }} · {{ alert.node }}</span>
                          </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-end gap-1.5">
                          <UBadge
                            v-if="alertTagLabel(alert.tag)"
                            color="secondary"
                            variant="soft"
                            size="sm">
                            {{ alertTagLabel(alert.tag) }}
                          </UBadge>
                          <UBadge
                            v-if="alert.maxWaveNum"
                            color="secondary"
                            variant="soft"
                            size="sm">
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
                          class="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-0.5 pl-1.5 pr-2.5 text-xs font-medium text-primary">
                          <img
                            v-if="item.iconUrl"
                            :src="item.iconUrl"
                            alt=""
                            class="size-4 object-contain" />
                          <span>{{ rewardText(item.name, item.count) }}</span>
                        </span>
                        <UBadge
                          v-if="alert.rewards.credits > 0"
                          color="neutral"
                          variant="soft"
                          size="sm">
                          {{ t('worldstate.alerts.credits', { amount: alert.rewards.credits }) }}
                        </UBadge>
                      </div>
                    </article>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.alerts.empty') }}</p>
                </UCard>
                <UCard>
                  <template #header>
                    <h3 class="font-semibold text-highlighted">
                      {{ t('worldstate.sections.invasions') }}
                    </h3>
                  </template>
                  <div v-if="world.invasions.length" class="space-y-3">
                    <article
                      v-for="invasion in world.invasions"
                      :key="invasion.id"
                      class="rounded-xl border border-default p-3.5">
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div class="font-medium text-highlighted">{{ invasion.description }}</div>
                          <div class="text-sm text-toned">{{ invasion.node }}</div>
                        </div>
                        <span
                          class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
                          :style="invasionLeaderStyle(invasion)">
                          <span
                            aria-hidden="true"
                            class="size-2 rounded-full"
                            :style="{ backgroundColor: invasionLeaderColor(invasion) }" />
                          {{ invasionLeaderLabel(invasion) }}
                        </span>
                      </div>
                      <div class="mt-2">
                        <div class="flex h-2.5 overflow-hidden rounded-full bg-elevated">
                          <div
                            class="h-full"
                            :style="{
                              width: invasionProgress(invasion.completion),
                              backgroundColor: invasionColor(
                                invasion.attacker.faction,
                                invasion.attacker.factionKey,
                              ),
                            }" />
                          <div
                            class="h-full flex-1"
                            :style="{
                              backgroundColor: invasionColor(
                                invasion.defender.faction,
                                invasion.defender.factionKey,
                              ),
                            }" />
                        </div>
                      </div>
                      <div class="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div v-for="side in ['attacker', 'defender'] as const" :key="side">
                          <div class="flex flex-wrap items-center gap-1.5 text-muted">
                            <span
                              aria-hidden="true"
                              class="size-2 rounded-full"
                              :style="{
                                backgroundColor: invasionColor(
                                  invasion[side].faction,
                                  invasion[side].factionKey,
                                ),
                              }" />
                            <span>{{ t(`worldstate.invasions.${side}`) }}{{ colon }}</span>
                            <WorldStateFactionBadge
                              :icon="factionIcon(invasion[side].faction)"
                              :label="matchFactionLabel(invasion[side].faction)" />
                            <span class="font-semibold text-toned">
                              {{ invasionPercent(invasion, side) }}%
                            </span>
                          </div>
                          <div class="mt-1 flex flex-wrap gap-1.5 text-highlighted">
                            <span
                              v-for="item in invasion[side].rewards.items"
                              :key="`${side}-${item.name}`"
                              class="inline-flex items-center gap-1.5 rounded-full bg-elevated/60 px-2 py-0.5">
                              <img
                                v-if="item.iconUrl"
                                :src="item.iconUrl"
                                alt=""
                                class="size-4 object-contain" />
                              <span>{{ rewardText(item.name, item.count) }}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  </div>
                  <p v-else class="text-sm text-muted">{{ t('worldstate.invasions.empty') }}</p>
                </UCard>
              </template>

              <!-- Events -->
              <UCard v-else-if="activeView === 'events'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.events') }}
                  </h3>
                </template>
                <div
                  v-if="
                    world.globalUpgrades.length || world.events.length || world.constructionProgress
                  "
                  class="space-y-4">
                  <section v-if="world.globalUpgrades.length">
                    <h4 class="text-sm font-semibold text-highlighted">
                      {{ t('worldstate.events.globalUpgrades') }}
                    </h4>
                    <div class="mt-2 grid gap-2 sm:grid-cols-2">
                      <article
                        v-for="upgrade in world.globalUpgrades"
                        :key="upgrade.id"
                        class="rounded-xl border border-primary/30 bg-primary/5 p-4">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <UIcon name="i-tabler-bolt" class="size-5 shrink-0 text-primary" />
                            <h5 class="font-medium text-highlighted">
                              {{ globalUpgradeEffect(upgrade) }}
                            </h5>
                          </div>
                          <UBadge v-if="upgrade.expiry" color="primary" variant="soft" size="sm">
                            {{ remainingLabel(upgrade.expiry) }}
                          </UBadge>
                        </div>
                        <p v-if="upgrade.activation" class="mt-2 text-xs text-muted">
                          {{ t('worldstate.events.startsAt') }}{{ colon }}
                          {{ formatDateTime(upgrade.activation) }}
                        </p>
                        <p v-if="upgrade.expiry" class="mt-0.5 text-xs text-muted">
                          {{ t('worldstate.events.endsAt') }}{{ colon }}
                          {{ formatDateTime(upgrade.expiry) }}
                        </p>
                      </article>
                    </div>
                  </section>
                  <section v-if="world.constructionProgress">
                    <h4 class="text-sm font-semibold text-highlighted">
                      {{ t('worldstate.events.tacticalAlerts') }}
                    </h4>
                    <p class="mt-1 text-xs text-muted">{{ t('worldstate.events.fleetNote') }}</p>
                    <div class="mt-2 grid gap-3 sm:grid-cols-2">
                      <article class="rounded-xl border border-default p-3.5 text-sm">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-medium text-highlighted">
                            {{ t('worldstate.events.fomorian') }}
                          </span>
                          <span class="tabular-nums text-toned">
                            {{ world.constructionProgress.fomorianProgress }}%
                          </span>
                        </div>
                        <div class="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            class="h-full rounded-full bg-danger"
                            :style="{
                              width: `${clampPercent(world.constructionProgress.fomorianProgress)}%`,
                            }" />
                        </div>
                      </article>
                      <article class="rounded-xl border border-default p-3.5 text-sm">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-medium text-highlighted">
                            {{ t('worldstate.events.razorback') }}
                          </span>
                          <span class="tabular-nums text-toned">
                            {{ world.constructionProgress.razorbackProgress }}%
                          </span>
                        </div>
                        <div class="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            class="h-full rounded-full bg-warning"
                            :style="{
                              width: `${clampPercent(world.constructionProgress.razorbackProgress)}%`,
                            }" />
                        </div>
                      </article>
                    </div>
                  </section>
                  <section v-if="world.events.length" class="space-y-3">
                    <article
                      v-for="event in world.events"
                      :key="event.id"
                      class="rounded-xl border border-default p-4">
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
                          :label="matchFactionLabel(event.faction)" />
                      </div>
                      <div v-if="event.maximumScore > 0" class="mt-3">
                        <div class="h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            class="h-full rounded-full bg-primary"
                            :style="{ width: `${eventProgress(event)}%` }" />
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
                    </article>
                  </section>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.events.empty') }}</p>
              </UCard>

              <!-- Operations -->
              <UCard v-else-if="activeView === 'operations'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.operations') }}
                  </h3>
                </template>
                <div v-if="world.constructionProjects.length" class="space-y-4">
                  <section>
                    <h4 class="text-sm font-semibold text-highlighted">
                      {{ t('worldstate.operations.projects') }}
                    </h4>
                    <div class="mt-2 space-y-3">
                      <article
                        v-for="project in world.constructionProjects"
                        :key="project.id"
                        class="rounded-xl border border-default p-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <h5 class="font-medium text-highlighted">
                            {{ project.name }} · {{ project.node }}
                          </h5>
                          <UBadge
                            v-if="project.activation"
                            color="neutral"
                            variant="soft"
                            size="sm">
                            {{ t('worldstate.operations.startedAt') }}
                            {{ formatDateTime(project.activation) }}
                          </UBadge>
                        </div>
                        <p
                          v-for="tooltip in project.tooltips"
                          :key="tooltip"
                          class="mt-2 text-sm text-toned">
                          {{ tooltip }}
                        </p>
                        <ul v-if="project.tasks.length" class="mt-3 grid gap-2 sm:grid-cols-2">
                          <li
                            v-for="task in project.tasks"
                            :key="task"
                            class="rounded-lg border border-default bg-elevated/20 px-3 py-2 text-xs text-toned">
                            {{ task }}
                          </li>
                        </ul>
                      </article>
                    </div>
                  </section>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.operations.empty') }}</p>
              </UCard>

              <!-- Conclave -->
              <UCard v-else-if="activeView === 'conclave'">
                <template #header>
                  <h3 class="font-semibold text-highlighted">
                    {{ t('worldstate.sections.conclave') }}
                  </h3>
                </template>
                <div v-if="world.conclaveChallenges.length" class="grid gap-3 md:grid-cols-2">
                  <article
                    v-for="challenge in world.conclaveChallenges"
                    :key="challenge.id"
                    class="rounded-xl border border-default p-3.5">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div class="font-medium text-highlighted">{{ challenge.title }}</div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ conclaveCategoryLabel(challenge.categoryKey, challenge.category) }}
                        </UBadge>
                        <UBadge
                          v-if="challenge.standing > 0"
                          color="primary"
                          variant="soft"
                          size="sm">
                          {{
                            t('worldstate.conclave.standing', {
                              value: formatStanding(challenge.standing),
                            })
                          }}
                        </UBadge>
                      </div>
                    </div>
                    <p class="mt-1.5 text-sm text-toned">{{ challenge.description }}</p>
                    <div class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                      <span v-if="challenge.mode">
                        {{ t('worldstate.conclave.mode') }}{{ colon }} {{ challenge.mode }}
                      </span>
                      <span v-if="challenge.amount > 0">
                        {{ t('worldstate.conclave.amount') }}{{ colon }} {{ challenge.amount }}
                      </span>
                      <span v-if="challenge.expiry">{{ remainingLabel(challenge.expiry) }}</span>
                    </div>
                  </article>
                </div>
                <p v-else class="text-sm text-muted">{{ t('worldstate.conclave.empty') }}</p>
              </UCard>

              <!-- 1999 calendar -->
              <UCard v-else-if="activeView === 'calendar'">
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <h3 class="font-semibold text-highlighted">
                        {{ t('worldstate.sections.calendar') }}
                      </h3>
                      <UBadge v-if="calendarSeason" color="primary" variant="soft" size="sm">
                        {{
                          t('worldstate.calendar.seasonTitle', { season: calendarSeason.season })
                        }}
                      </UBadge>
                      <UBadge v-if="calendarSeason" color="neutral" variant="soft" size="sm">
                        {{
                          t('worldstate.calendar.iteration', {
                            value: calendarSeason.yearIteration,
                          })
                        }}
                      </UBadge>
                    </div>
                    <span v-if="calendarSeason" class="text-xs text-muted">
                      {{ t('worldstate.calendar.seasonResets') }}{{ colon }}
                      {{ remainingLabel(calendarSeason.expiry) }}
                    </span>
                  </div>
                </template>
                <div v-if="calendarSeason && selectedCalendarMonthView" class="space-y-4">
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="month in calendarMonths"
                      :key="month.month"
                      type="button"
                      class="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                      :class="
                        selectedCalendarMonthView.month === month.month
                          ? 'border-primary/50 bg-primary/10 text-primary'
                          : 'border-default text-toned hover:border-primary/30 hover:text-primary'
                      "
                      @click="selectCalendarMonth(month.month)">
                      {{ month.label }}
                    </button>
                  </div>
                  <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
                    <section>
                      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h4 class="text-sm font-semibold text-highlighted">
                          {{ selectedCalendarMonthView.label }}
                        </h4>
                        <span
                          v-if="calendarToday?.month === selectedCalendarMonthView.month"
                          class="text-xs font-medium text-primary">
                          {{ t('worldstate.calendar.currentMonth') }}{{ colon }}
                          {{ selectedCalendarDateLabel }}
                        </span>
                      </div>
                      <div class="grid grid-cols-7 gap-1">
                        <div
                          v-for="weekday in calendarWeekdayLabels"
                          :key="weekday"
                          class="px-1 pb-1 text-center text-[11px] font-medium text-muted">
                          {{ weekday }}
                        </div>
                      </div>
                      <div
                        v-for="(week, weekIndex) in selectedCalendarMonthView.weeks"
                        :key="weekIndex"
                        class="mt-1 grid grid-cols-7 gap-1">
                        <template v-for="cell in week" :key="cell.key">
                          <div
                            v-if="cell.dayNumber === null"
                            class="min-h-[72px] rounded-lg border border-dashed border-default/40"
                            aria-hidden="true" />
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
                            @click="selectedCalendarDate = cell.date">
                            <span class="flex items-center justify-between gap-1">
                              <span
                                class="inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold"
                                :class="
                                  isCalendarToday(cell.date)
                                    ? 'bg-primary text-inverted'
                                    : cell.events.length
                                      ? 'text-highlighted'
                                      : 'text-muted'
                                ">
                                {{ cell.dayNumber }}
                              </span>
                              <span
                                v-if="isCalendarToday(cell.date)"
                                class="text-[10px] font-medium text-primary">
                                {{ t('worldstate.calendar.today') }}
                              </span>
                            </span>
                            <span
                              v-if="cell.events.length"
                              class="mt-1 flex flex-wrap items-center gap-1">
                              <span
                                v-for="event in calendarCellEvents(cell.events)"
                                :key="`${cell.key}-${calendarCellKey(event)}`"
                                :title="calendarEventTooltip(event)"
                                :class="[
                                  calendarEventClass(event),
                                  'relative flex size-6 items-center justify-center rounded-md border',
                                ]">
                                <img
                                  v-if="event.type === 'plot' && event.iconUrl"
                                  :src="event.iconUrl"
                                  alt=""
                                  loading="lazy"
                                  class="size-full rounded-[5px] object-cover" />
                                <UIcon
                                  v-else
                                  :name="calendarTypeIcon(event.type)"
                                  class="size-3.5" />
                                <span
                                  v-if="calendarIsBirthday(event)"
                                  class="absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-sky-600 text-white">
                                  <UIcon name="i-tabler-cake" class="size-2.5" />
                                </span>
                              </span>
                            </span>
                          </button>
                        </template>
                      </div>
                    </section>
                    <aside class="rounded-xl border border-default bg-elevated/20 p-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="text-sm font-semibold text-highlighted">
                          {{ selectedCalendarDateLabel }}
                        </h4>
                        <UBadge
                          v-if="selectedCalendarIsToday"
                          color="primary"
                          variant="soft"
                          size="sm">
                          {{ t('worldstate.calendar.today') }}
                        </UBadge>
                      </div>
                      <div v-if="selectedCalendarGroups.length" class="mt-3 space-y-3">
                        <section
                          v-for="group in selectedCalendarGroups"
                          :key="group.type"
                          class="space-y-2">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <UBadge
                              :color="calendarTypeBadgeColor(group.type)"
                              variant="soft"
                              size="sm">
                              {{ group.label }}
                            </UBadge>
                            <span
                              v-if="group.choice"
                              class="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                              {{ group.choice }}
                            </span>
                          </div>
                          <article
                            v-for="(event, eventIndex) in group.events"
                            :key="`detail-${group.type}-${eventIndex}`"
                            class="rounded-lg border border-default bg-default p-2.5">
                            <div class="flex items-start gap-2.5">
                              <div
                                :class="[
                                  calendarEventClass(event),
                                  'relative flex size-9 shrink-0 items-center justify-center rounded-lg border',
                                ]">
                                <img
                                  v-if="
                                    event.type === 'upgrade' ? event.memberIconUrl : event.iconUrl
                                  "
                                  :src="
                                    (event.type === 'upgrade'
                                      ? event.memberIconUrl
                                      : event.iconUrl) || undefined
                                  "
                                  alt=""
                                  loading="lazy"
                                  :class="
                                    event.type === 'reward'
                                      ? 'size-6 object-contain'
                                      : 'size-full rounded-[7px] object-cover'
                                  " />
                                <UIcon v-else :name="calendarTypeIcon(event.type)" class="size-4" />
                              </div>
                              <div class="min-w-0 flex-1">
                                <div
                                  v-if="event.type === 'upgrade' && event.member"
                                  class="text-xs text-muted">
                                  {{ t('worldstate.calendar.memberLabel') }}{{ colon }}
                                  <span class="font-medium text-toned">{{ event.member }}</span>
                                </div>
                                <div class="mt-1 text-sm font-medium text-highlighted">
                                  {{ event.title }}
                                </div>
                                <p
                                  v-if="event.description"
                                  class="mt-1 whitespace-pre-line text-xs leading-5 text-toned">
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
      </div>
    </div>
    <EmptyState v-else icon="i-tabler-activity" :title="t('worldstate.notAvailable')" />
  </div>
</template>
