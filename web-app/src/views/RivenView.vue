<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  analyzeRiven,
  buildRivenTable,
  type RivenAnalyzeRequest,
  type RivenAnalyzeResult,
  type RivenAnalyzedStat,
  type RivenClass,
  type RivenCurseScoring,
  type RivenCustomBuffs,
  type RivenData,
  type RivenFactionKey,
  type RivenLoadoutSelection,
  type RivenMetricBand,
  type RivenMetricId,
  type RivenShapeKey,
  type RivenStatDef,
  type RivenWeaponDef,
} from '@wfnexus/riven-engine'
import {
  fetchRivenOptions,
  type RivenLoadoutDef as ApiRivenLoadoutDef,
  type RivenOptionsDto,
  type RivenStat,
  type RivenWeapon,
} from '@/api/riven'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import {
  DEFAULT_RIVEN_RANK,
  DEFAULT_RIVEN_SHAPE,
  RIVEN_SECTION_ICONS,
  availableStatsForSign,
  canStatRoll,
  groupRivenStats,
  groupRivenTable,
  parseRivenRank,
  parseRivenShape,
  parseRivenStatList,
  parseRivenText,
  rivenShapeLabelKey,
  splicedRecipeNames,
  statDisplayName,
  withPositiveAt,
} from '@/lib/riven'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.rivenTitle')) })

const RIVEN_CLASSES: RivenClass[] = ['rifle', 'shotgun', 'pistol', 'archgun', 'melee']
const RIVEN_FACTIONS: RivenFactionKey[] = ['grineer', 'corpus', 'infested', 'orokin', 'scaldra', 'techrot']
const CUSTOM_BUFF_FIELDS: (keyof RivenCustomBuffs)[] = [
  'damagePct',
  'multishotPct',
  'critChancePct',
  'critChanceFlat',
  'critDamagePct',
  'fireRatePct',
  'reloadSpeedPct',
  'magazinePct',
  'statusChancePct',
  'elementPct',
]
const RULE_KEYS = [
  'disposition',
  'ips',
  'spliced',
  'ammo',
  'heavy',
  'eligibility',
  'rank',
  'shape',
  'quality',
  'damage',
  'loadout',
  'unsupported',
] as const

function parseClass(raw: unknown): RivenClass | null {
  return typeof raw === 'string' && (RIVEN_CLASSES as string[]).includes(raw)
    ? (raw as RivenClass)
    : null
}

function parseValuesQuery(raw: unknown): Record<string, number> {
  const values: Record<string, number> = {}
  if (typeof raw !== 'string' || !raw.trim()) return values
  for (const token of raw.split(',')) {
    const entry = token.trim()
    if (!entry) continue
    const separator = entry.indexOf(':')
    if (separator <= 0) continue
    const id = entry.slice(0, separator).trim()
    const numeric = Number(entry.slice(separator + 1))
    if (id && Number.isFinite(numeric)) values[id] = numeric
  }
  return values
}

function parseLoadoutQuery(raw: unknown): RivenLoadoutSelection[] {
  const selections: RivenLoadoutSelection[] = []
  if (typeof raw !== 'string' || !raw.trim()) return selections
  const seen = new Set<string>()
  for (const token of raw.split(',')) {
    const entry = token.trim()
    if (!entry) continue
    const parts = entry.split(':').map((part) => part.trim())
    const id = parts[0] ?? ''
    if (!id || seen.has(id)) continue
    seen.add(id)
    const selection: RivenLoadoutSelection = { id }
    if (parts[1] !== undefined && parts[1] !== '') {
      const rank = Number(parts[1])
      if (Number.isSafeInteger(rank) && rank >= 0) selection.rank = rank
    }
    if (parts[2] !== undefined && parts[2] !== '') {
      const stacks = Number(parts[2])
      if (Number.isSafeInteger(stacks) && stacks >= 0) selection.stacks = stacks
    }
    selections.push(selection)
  }
  return selections
}

function parseBuffsQuery(raw: unknown): RivenCustomBuffs {
  const buffs: RivenCustomBuffs = {}
  if (typeof raw !== 'string' || !raw.trim()) return buffs
  for (const token of raw.split(',')) {
    const entry = token.trim()
    if (!entry) continue
    const separator = entry.indexOf(':')
    if (separator <= 0) continue
    const key = entry.slice(0, separator).trim() as keyof RivenCustomBuffs
    const numeric = Number(entry.slice(separator + 1))
    if (CUSTOM_BUFF_FIELDS.includes(key) && Number.isFinite(numeric) && numeric !== 0) {
      buffs[key] = numeric
    }
  }
  return buffs
}

function parseFactionQuery(raw: unknown): RivenFactionKey | null {
  return typeof raw === 'string' && (RIVEN_FACTIONS as string[]).includes(raw)
    ? (raw as RivenFactionKey)
    : null
}

function queryToStrings(query: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === 'string' && value) out[key] = value
  }
  return out
}

function sameQuery(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a).sort()
  const keysB = Object.keys(b).sort()
  if (keysA.length !== keysB.length) return false
  for (let index = 0; index < keysA.length; index += 1) {
    const key = keysA[index]
    if (!key || key !== keysB[index] || a[key] !== b[key]) return false
  }
  return true
}

const initialQuery = queryToStrings(route.query as Record<string, unknown>)

const {
  data: optionsData,
  isPending: optionsPending,
  isError: optionsError,
  refetch: refetchOptions,
} = useQuery({
  queryKey: computed(() => ['riven', 'options', preferences.realm, apiLang.value]),
  queryFn: () => fetchRivenOptions(apiLang.value),
  staleTime: 30 * 60_000,
  retry: 1,
})

const options = computed<RivenOptionsDto | null>(() => optionsData.value ?? null)
const stats = computed(() => options.value?.stats ?? [])
const statsById = computed(() => new Map(stats.value.map((stat) => [stat.id, stat])))
const maxRank = computed(() => options.value?.maxRank ?? DEFAULT_RIVEN_RANK)
const loadoutById = computed(() => {
  const map = new Map<string, ApiRivenLoadoutDef>()
  if (!options.value) return map
  for (const def of [...options.value.loadout.mods, ...options.value.loadout.arcanes]) {
    map.set(def.id, def)
  }
  return map
})

const selectedClass = ref<RivenClass>(parseClass(initialQuery.cls) ?? 'rifle')
const weaponId = ref<string | null>(parseRivenText(initialQuery.weapon))
const shapeKey = ref<RivenShapeKey>(parseRivenShape(initialQuery.shape))
const rank = ref<number>(
  parseRivenRank(initialQuery.rank, maxRank.value, Math.min(DEFAULT_RIVEN_RANK, maxRank.value)),
)
const positives = ref<string[]>(parseRivenStatList(initialQuery.pos, 3))
const negative = ref<string | null>(parseRivenText(initialQuery.neg))
const customValues = ref<Record<string, number>>(parseValuesQuery(initialQuery.vals))
const loadoutSelections = ref<RivenLoadoutSelection[]>(parseLoadoutQuery(initialQuery.loadout))
const customBuffs = ref<RivenCustomBuffs>(parseBuffsQuery(initialQuery.buffs))
const faction = ref<RivenFactionKey | null>(parseFactionQuery(initialQuery.faction))
const curseScoring = ref<RivenCurseScoring>(initialQuery.curse === 'size' ? 'size' : 'mild')
const resultMode = ref<'bare' | 'loadout'>(initialQuery.mode === 'loadout' ? 'loadout' : 'bare')
const addModId = ref('')
const addArcaneId = ref('')

const selectedWeapon = computed<RivenWeapon | null>(
  () => options.value?.weapons.find((weapon) => weapon.id === weaponId.value) ?? null,
)
const classWeapons = computed<RivenWeapon[]>(() =>
  options.value
    ? options.value.weapons.filter((weapon) => weapon.rivenClass === selectedClass.value)
    : [],
)
const currentClass = computed<RivenClass>(
  () => selectedWeapon.value?.rivenClass ?? selectedClass.value,
)
const shapeMeta = computed(() => {
  const key = shapeKey.value
  const found = options.value?.shapes.find((shape) => shape.key === key)
  if (found) return found
  return {
    key,
    positives: key.startsWith('+++') ? 3 : 2,
    negatives: key.endsWith('-') ? 1 : 0,
    bonus: 1,
    malus: null,
  }
})
const shapeChoices = computed(() => options.value?.shapes ?? [])

const effectivePositives = computed(() => {
  const list = positives.value.slice(0, shapeMeta.value.positives)
  const weapon = selectedWeapon.value
  if (!options.value || !weapon) return list
  return list.filter((id) => {
    const stat = statsById.value.get(id)
    return Boolean(stat && canStatRoll(stat, weapon, '+'))
  })
})

const effectiveNegative = computed(() => {
  if (shapeMeta.value.negatives === 0) return null
  const id = negative.value
  if (!id) return null
  if (effectivePositives.value.includes(id)) return null
  const weapon = selectedWeapon.value
  if (!options.value || !weapon) return id
  const stat = statsById.value.get(id)
  return stat && canStatRoll(stat, weapon, '-') ? id : null
})

function pruneCustomValues(): void {
  const keep = new Set([
    ...effectivePositives.value,
    ...(effectiveNegative.value ? [effectiveNegative.value] : []),
  ])
  const next: Record<string, number> = {}
  for (const [id, value] of Object.entries(customValues.value)) {
    if (keep.has(id)) next[id] = value
  }
  customValues.value = next
}

function pruneStateForWeapon(): void {
  const weapon = selectedWeapon.value
  if (!weapon) return
  const cls = weapon.rivenClass
  positives.value = positives.value
    .filter((id) => {
      const stat = statsById.value.get(id)
      return Boolean(stat && canStatRoll(stat, weapon, '+'))
    })
    .slice(0, shapeMeta.value.positives)
  if (negative.value) {
    const stat = statsById.value.get(negative.value)
    if (
      shapeMeta.value.negatives === 0 ||
      !stat ||
      !canStatRoll(stat, weapon, '-') ||
      positives.value.includes(negative.value)
    ) {
      negative.value = null
    }
  }
  loadoutSelections.value = loadoutSelections.value.filter((selection) => {
    const def = loadoutById.value.get(selection.id)
    return Boolean(def && def.classes.includes(cls))
  })
  pruneCustomValues()
}

watch(
  [options, maxRank],
  ([current, max]) => {
    if (!current) return
    if (rank.value > max) rank.value = max
    const requestedWeapon = parseRivenText(route.query.weapon)
    if (!weaponId.value && requestedWeapon) weaponId.value = requestedWeapon
    if (weaponId.value) {
      const found = current.weapons.find((weapon) => weapon.id === weaponId.value)
      if (found) selectedClass.value = found.rivenClass
    }
    pruneStateForWeapon()
  },
  { immediate: true },
)

const weaponSelectModel = computed({
  get: () => weaponId.value ?? undefined,
  set: (value: unknown) => {
    if (!value) {
      weaponId.value = null
      positives.value = []
      negative.value = null
      customValues.value = {}
      return
    }
    const id =
      typeof value === 'string'
        ? value
        : typeof value === 'object' && value && 'id' in value
          ? String((value as { id: unknown }).id)
          : null
    if (id) selectWeaponById(id)
  },
})

function selectClass(cls: RivenClass): void {
  if (selectedClass.value === cls) return
  selectedClass.value = cls
  if (selectedWeapon.value && selectedWeapon.value.rivenClass !== cls) {
    weaponId.value = null
    positives.value = []
    negative.value = null
    customValues.value = {}
  }
  const defs = loadoutById.value
  loadoutSelections.value = loadoutSelections.value.filter((selection) => {
    const def = defs.get(selection.id)
    return Boolean(def && def.classes.includes(cls))
  })
}

function selectWeaponById(id: string): void {
  const weapon = options.value?.weapons.find((entry) => entry.id === id) ?? null
  if (!weapon) return
  if (weaponId.value === id) return
  weaponId.value = id
  selectedClass.value = weapon.rivenClass
  customValues.value = {}
  pruneStateForWeapon()
}

function setShape(key: RivenShapeKey): void {
  if (shapeKey.value === key) return
  shapeKey.value = key
  positives.value = effectivePositives.value.slice(0, shapeMeta.value.positives)
  if (shapeMeta.value.negatives === 0) negative.value = null
  customValues.value = {}
  pruneStateForWeapon()
  pruneCustomValues()
}

function setRank(value: number): void {
  const next = Math.min(maxRank.value, Math.max(0, Math.round(value)))
  if (rank.value === next) return
  rank.value = next
  customValues.value = {}
}

function onRankUpdate(value: number | number[] | undefined): void {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next === 'number' && Number.isFinite(next)) setRank(next)
}

type RivenSelectItem = {
  value: string
  label: string
  disabled?: boolean
  type?: 'label' | 'item'
}

const positiveOptions = computed(() => {
  const weapon = selectedWeapon.value
  if (!weapon) return []
  return groupRivenStats(availableStatsForSign(stats.value, weapon, '+'))
})
const negativeOptions = computed(() => {
  const weapon = selectedWeapon.value
  if (!weapon) return []
  return groupRivenStats(availableStatsForSign(stats.value, weapon, '-'))
})

function statName(stat: RivenStat): string {
  return statDisplayName(stat, selectedWeapon.value?.rivenClass ?? currentClass.value)
}

function nameForStatId(id: string): string {
  const stat = statsById.value.get(id)
  return stat ? statName(stat) : id
}

function isPositiveTaken(statId: string, index: number): boolean {
  return (
    (effectivePositives.value.includes(statId) && effectivePositives.value[index] !== statId) ||
    effectiveNegative.value === statId
  )
}

function statOptionLabel(stat: RivenStat, taken: boolean): string {
  const name = statName(stat)
  return taken ? `${name} · ${t('riven.statTaken')}` : name
}

function rivenSelectGroups(
  groups: ReturnType<typeof groupRivenStats<RivenStat>>,
  taken: (statId: string) => boolean,
): RivenSelectItem[][] {
  return groups.map((group) => [
    {
      type: 'label' as const,
      value: `__section_${group.sectionKey}`,
      label: t(`riven.sections.${group.sectionKey}`),
    },
    ...group.stats.map((stat) => {
      const isTaken = taken(stat.id)
      return {
        value: stat.id,
        label: statOptionLabel(stat, isTaken),
        disabled: isTaken,
      }
    }),
  ])
}

function positiveSelectItems(index: number): RivenSelectItem[][] {
  return [
    [{ value: 'none', label: t('riven.noStat') }],
    ...rivenSelectGroups(positiveOptions.value, (statId) => isPositiveTaken(statId, index)),
  ]
}

function negativeSelectItems(): RivenSelectItem[][] {
  return [
    [{ value: 'none', label: t('riven.noNegative') }],
    ...rivenSelectGroups(negativeOptions.value, (statId) =>
      effectivePositives.value.includes(statId),
    ),
  ]
}

function onPositiveSelect(index: number, value: unknown): void {
  if (typeof value !== 'string') return
  const next = withPositiveAt(
    effectivePositives.value,
    index,
    value === 'none' ? null : value,
    shapeMeta.value.positives,
  )
  positives.value = next
  if (negative.value && next.includes(negative.value)) negative.value = null
  pruneCustomValues()
}

function onNegativeSelect(value: unknown): void {
  if (typeof value !== 'string') return
  const statId = value === 'none' ? null : value
  if (!statId) {
    negative.value = null
    pruneCustomValues()
    return
  }
  positives.value = effectivePositives.value.filter((id) => id !== statId)
  negative.value = statId
  pruneCustomValues()
}

const customBuffsNormalized = computed<RivenCustomBuffs>(() => {
  const out: RivenCustomBuffs = {}
  for (const key of CUSTOM_BUFF_FIELDS) {
    const value = customBuffs.value[key]
    if (typeof value === 'number' && Number.isFinite(value) && value !== 0) out[key] = value
  }
  return out
})

const analysis = computed<{ result: RivenAnalyzeResult | null; error: string | null }>(() => {
  const weapon = selectedWeapon.value
  const dataset = options.value
  if (!dataset || !weapon) return { result: null, error: null }
  const selectedIds = new Set([
    ...effectivePositives.value,
    ...(effectiveNegative.value ? [effectiveNegative.value] : []),
  ])
  const values: Record<string, number> = {}
  for (const [id, value] of Object.entries(customValues.value)) {
    if (selectedIds.has(id) && Number.isFinite(value)) values[id] = value
  }
  const request: RivenAnalyzeRequest = {
    weapon: weapon.id,
    shape: shapeKey.value,
    rank: rank.value,
    pos: effectivePositives.value,
    neg: effectiveNegative.value,
    values,
    loadout: loadoutSelections.value,
    customBuffs: customBuffsNormalized.value,
    faction: faction.value,
    curseScoring: curseScoring.value,
  }
  try {
    return {
      result: analyzeRiven(dataset as unknown as RivenData, request),
      error: null,
    }
  } catch (error) {
    return { result: null, error: error instanceof Error ? error.message : String(error) }
  }
})
const analysisResult = computed(() => analysis.value.result)
const analysisError = computed(() => analysis.value.error)

const analyzedStatMap = computed(() => {
  const map = new Map<string, RivenAnalyzedStat>()
  const result = analysisResult.value
  if (!result) return map
  for (const stat of result.positives) map.set(`+:${stat.statId}`, stat)
  if (result.negative) map.set(`-:${result.negative.statId}`, result.negative)
  return map
})

interface StatSlotView {
  key: string
  sign: '+' | '-'
  index: number
  statId: string | null
  stat: RivenStat | null
  analyzed: RivenAnalyzedStat | null
  selectItems: RivenSelectItem[][]
}

const statSlots = computed<StatSlotView[]>(() => {
  const slots: { key: string; sign: '+' | '-'; index: number; statId: string | null }[] = []
  for (let index = 0; index < shapeMeta.value.positives; index += 1) {
    slots.push({
      key: `pos-${index}`,
      sign: '+',
      index: index + 1,
      statId: effectivePositives.value[index] ?? null,
    })
  }
  if (shapeMeta.value.negatives > 0) {
    slots.push({
      key: 'neg',
      sign: '-',
      index: 0,
      statId: effectiveNegative.value ?? null,
    })
  }
  return slots.map((slot) => ({
    ...slot,
    stat: slot.statId ? (statsById.value.get(slot.statId) ?? null) : null,
    analyzed: slot.statId ? (analyzedStatMap.value.get(`${slot.sign}:${slot.statId}`) ?? null) : null,
    selectItems:
      slot.sign === '+'
        ? positiveSelectItems(slot.index - 1)
        : negativeSelectItems(),
  }))
})

function setSlotValue(statId: string | null, raw: unknown): void {
  if (!statId) return
  if (raw === '' || raw === null || raw === undefined) return
  const numeric = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(numeric)) return
  customValues.value = { ...customValues.value, [statId]: numeric }
}

function statStep(stat: RivenStat): number {
  return stat.unit === 'mult' ? 0.01 : 0.1
}

function inputValue(stat: RivenStat, analyzed: RivenAnalyzedStat): number {
  const decimals = stat.unit === 'mult' ? 2 : 1
  return Number(analyzed.value.toFixed(decimals))
}

function onStatSlider(statId: string | null, value: number | number[] | undefined): void {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next === 'number' && Number.isFinite(next)) setSlotValue(statId, next)
}

function setSlotToRange(
  statId: string | null,
  analyzed: RivenAnalyzedStat | null,
  mode: 'min' | 'avg' | 'max',
): void {
  if (!statId || !analyzed) return
  const { lo, hi } = analyzed.range
  setSlotValue(statId, mode === 'min' ? lo : mode === 'max' ? hi : (lo + hi) / 2)
}

function statPrefix(stat: RivenStat | null | undefined): string {
  if (!stat) return ''
  return [stat.prefix, stat.suffix].filter(Boolean).join(' · ')
}

function recipesFor(stat: RivenStat | null | undefined): string {
  const weapon = selectedWeapon.value
  if (!weapon || !stat?.spliced) return ''
  const pairs = splicedRecipeNames(stat, weapon.rivenClass, statsById.value)
  if (!pairs.length) return ''
  const pieces = pairs.map(([a, b]) => t('riven.recipePiece', { a, b }))
  return t('riven.recipeLabel', { recipes: pieces.join(t('riven.recipeSeparator')) })
}

function shapeGlyph(key: RivenShapeKey): string {
  return key.split('').join(' ')
}

function shapeShort(key: RivenShapeKey): string {
  return t(`riven.shapes.${rivenShapeLabelKey(key)}.short`)
}

function baseStatsSummary() {
  const weapon = selectedWeapon.value
  const base = weapon?.baseStats ?? null
  if (!weapon || !base) return []
  const items: { key: string; label: string; value: string }[] = []
  const totalDamage = base.damage.reduce((sum, [, value]) => sum + value, 0)
  items.push({ key: 'damage', label: t('riven.baseStats.damage'), value: formatPlain(totalDamage) })
  items.push({
    key: 'critChance',
    label: t('riven.baseStats.critChance'),
    value: `${(base.criticalChance * 100).toFixed(1)}%`,
  })
  items.push({
    key: 'critDamage',
    label: t('riven.baseStats.critDamage'),
    value: `×${formatPlain(base.criticalMultiplier)}`,
  })
  items.push({
    key: 'status',
    label: t('riven.baseStats.status'),
    value: `${(base.statusChance * 100).toFixed(1)}%`,
  })
  if (weapon.rivenClass === 'melee') {
    items.push({
      key: 'attackSpeed',
      label: t('riven.baseStats.attackSpeed'),
      value: formatPlain(base.fireRate),
    })
    if (base.heavyAttackDamage != null) {
      items.push({
        key: 'heavyAttack',
        label: t('riven.baseStats.heavyAttack'),
        value: formatPlain(base.heavyAttackDamage),
      })
    }
    if (base.range != null) {
      items.push({
        key: 'range',
        label: t('riven.baseStats.range'),
        value: `${formatPlain(base.range)}m`,
      })
    }
  } else {
    if (base.multishot) {
      items.push({
        key: 'multishot',
        label: t('riven.baseStats.multishot'),
        value: formatPlain(base.multishot),
      })
    }
    items.push({
      key: 'fireRate',
      label: t('riven.baseStats.fireRate'),
      value: formatPlain(base.fireRate),
    })
    if (base.magazineSize != null) {
      items.push({
        key: 'magazine',
        label: t('riven.baseStats.magazine'),
        value: formatPlain(base.magazineSize),
      })
    }
    if (base.reloadTime != null) {
      items.push({
        key: 'reload',
        label: t('riven.baseStats.reload'),
        value: `${formatPlain(base.reloadTime)}s`,
      })
    }
  }
  return items
}
const baseStatItems = computed(baseStatsSummary)

function formatPlain(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return Number(value.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function formatMetric(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 100 ? 1 : 2
  return value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

function formatSignedPct(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—'
  const normalized = Math.abs(value) < 0.05 ? 0 : value
  const sign = normalized > 0 ? '+' : ''
  return `${sign}${normalized.toFixed(digits)}%`
}

function gradeBadgeColor(grade: string | null): 'success' | 'primary' | 'info' | 'warning' | 'error' | 'neutral' {
  switch (grade) {
    case 'S':
      return 'success'
    case 'A':
      return 'primary'
    case 'B':
      return 'info'
    case 'C':
      return 'warning'
    case 'F':
      return 'error'
    default:
      return 'neutral'
  }
}

function gradeTextClass(grade: string | null): string {
  switch (grade) {
    case 'S':
      return 'text-success'
    case 'A':
      return 'text-primary'
    case 'B':
      return 'text-info'
    case 'C':
      return 'text-warning'
    case 'F':
      return 'text-error'
    default:
      return 'text-muted'
  }
}

const hasSelectedStats = computed(
  () => effectivePositives.value.length > 0 || Boolean(effectiveNegative.value),
)

const perStatQuality = computed(() => {
  const result = analysisResult.value
  if (!result) return []
  const entries = [...result.positives, ...(result.negative ? [result.negative] : [])]
  return entries.map((stat) => ({ stat, name: nameForStatId(stat.statId) }))
})

const hasLoadoutContext = computed(() => Boolean(analysisResult.value?.metrics.loadout))
const activeBands = computed<RivenMetricBand[]>(() => {
  const result = analysisResult.value
  if (!result || !result.metrics.supported) return []
  const bands =
    resultMode.value === 'loadout' && result.metrics.loadout
      ? result.metrics.loadout
      : result.metrics.bare
  return bands
})

function metricLabel(id: RivenMetricId): string {
  return t(`riven.metrics.${id}`)
}

function baselineLabel(): string {
  return t(
    resultMode.value === 'loadout' && hasLoadoutContext.value
      ? 'riven.metricBaselineLoadout'
      : 'riven.metricBaselineBare',
  )
}

interface EffectiveRow {
  key: string
  label: string
  base: string
  current: string
  loadout: string | null
}

const effectiveRows = computed<EffectiveRow[]>(() => {
  const result = analysisResult.value
  const base = result?.effective.base
  const current = result?.effective.current
  if (!result || !base || !current) return []
  const loadout = result.effective.loadoutCurrent ?? null
  const isMelee = result.metrics.kind === 'melee'
  const rows: { key: string; label: string; format: (stats: NonNullable<typeof base>) => string | null }[] = [
    {
      key: 'damagePerProjectile',
      label: t('riven.effective.damagePerProjectile'),
      format: (stats) => formatMetric(stats.damagePerProjectile),
    },
    {
      key: 'critChance',
      label: t('riven.effective.critChance'),
      format: (stats) => `${(stats.critChance * 100).toFixed(1)}%`,
    },
    {
      key: 'critMultiplier',
      label: t('riven.effective.critMultiplier'),
      format: (stats) => `×${formatPlain(stats.critMultiplier)}`,
    },
    {
      key: 'critExpectedMultiplier',
      label: t('riven.effective.critExpectedMultiplier'),
      format: (stats) => `×${formatPlain(stats.critExpectedMultiplier)}`,
    },
    {
      key: 'statusChance',
      label: t('riven.effective.statusChance'),
      format: (stats) => `${(stats.statusChance * 100).toFixed(1)}%`,
    },
    {
      key: 'multishot',
      label: t('riven.effective.multishot'),
      format: (stats) => formatPlain(stats.multishot),
    },
    {
      key: 'fireRate',
      label: t(isMelee ? 'riven.effective.attackSpeed' : 'riven.effective.fireRate'),
      format: (stats) => formatPlain(stats.fireRate),
    },
  ]
  if (!isMelee) {
    rows.push(
      {
        key: 'magazineSize',
        label: t('riven.effective.magazineSize'),
        format: (stats) => (stats.magazineSize == null ? '—' : formatPlain(stats.magazineSize)),
      },
      {
        key: 'reloadTime',
        label: t('riven.effective.reloadTime'),
        format: (stats) => (stats.reloadTime == null ? '—' : `${formatPlain(stats.reloadTime)}s`),
      },
      {
        key: 'damagePerShot',
        label: t('riven.effective.damagePerShot'),
        format: (stats) => formatMetric(stats.damagePerShot),
      },
      {
        key: 'burstDps',
        label: t('riven.effective.burstDps'),
        format: (stats) => formatMetric(stats.burstDps),
      },
      {
        key: 'sustainedDps',
        label: t('riven.effective.sustainedDps'),
        format: (stats) => formatMetric(stats.sustainedDps),
      },
    )
  } else {
    rows.push(
      {
        key: 'damagePerShot',
        label: t('riven.metrics.lightHit'),
        format: (stats) => formatMetric(stats.damagePerShot),
      },
      {
        key: 'burstDps',
        label: t('riven.metrics.lightDps'),
        format: (stats) => formatMetric(stats.burstDps),
      },
      {
        key: 'heavyHitDamage',
        label: t('riven.metrics.heavyHit'),
        format: (stats) => formatMetric(stats.heavyHitDamage),
      },
      {
        key: 'heavyCritChance',
        label: t('riven.effective.heavyCritChance'),
        format: (stats) =>
          stats.heavyCritChance == null ? '—' : `${(stats.heavyCritChance * 100).toFixed(1)}%`,
      },
      {
        key: 'meleeRange',
        label: t('riven.effective.meleeRange'),
        format: (stats) => (stats.meleeRange == null ? '—' : `${formatPlain(stats.meleeRange)}m`),
      },
    )
  }
  if (result.metrics.loadout) {
    rows.push({
      key: 'factionMultiplier',
      label: t('riven.effective.factionMultiplier'),
      format: (stats) => `×${formatPlain(stats.factionMultiplier)}`,
    })
  }
  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    base: row.format(base) ?? '—',
    current: row.format(current) ?? '—',
    loadout: loadout ? (row.format(loadout) ?? '—') : null,
  }))
})

const notices = computed(() => {
  const result = analysisResult.value
  if (!result) return []
  const list: { key: string; text: string }[] = []
  for (const warning of result.warnings) {
    if (warning.code === 'faction-target-not-selected' && warning.statId) {
      list.push({
        key: `faction-${warning.statId}`,
        text: t('riven.factionNotSelected', { stat: nameForStatId(warning.statId) }),
      })
    } else if (warning.code === 'loadout-not-applicable') {
      list.push({
        key: `loadout-${warning.loadoutId ?? 'x'}`,
        text: t('riven.loadoutWarning'),
      })
    }
  }
  return list
})

const notModeledNames = computed(() => {
  const result = analysisResult.value
  if (!result) return []
  return result.notModeledStats.map((id) => nameForStatId(id))
})

interface LoadoutRowView {
  selection: RivenLoadoutSelection
  def: ApiRivenLoadoutDef
}

const loadoutRows = computed<LoadoutRowView[]>(() =>
  loadoutSelections.value
    .map((selection) => ({
      selection,
      def: loadoutById.value.get(selection.id) ?? null,
    }))
    .filter((entry): entry is LoadoutRowView => entry.def !== null),
)
const selectedModRows = computed(() => loadoutRows.value.filter((row) => row.def.kind === 'mod'))
const selectedArcaneRows = computed(() =>
  loadoutRows.value.filter((row) => row.def.kind === 'arcane'),
)

const addModItems = computed(() => {
  const cls = currentClass.value
  const selected = new Set(loadoutSelections.value.map((selection) => selection.id))
  const defs = (options.value?.loadout.mods ?? []).filter(
    (def) => def.classes.includes(cls) && !selected.has(def.id),
  )
  return defs.map((def) => ({ value: def.id, label: def.name }))
})
const addArcaneItems = computed(() => {
  const cls = currentClass.value
  const selected = new Set(loadoutSelections.value.map((selection) => selection.id))
  const defs = (options.value?.loadout.arcanes ?? []).filter(
    (def) => def.classes.includes(cls) && !selected.has(def.id),
  )
  return defs.map((def) => ({ value: def.id, label: def.name }))
})

function onAddLoadout(kind: 'mod' | 'arcane', raw: unknown): void {
  if (kind === 'mod') addModId.value = ''
  else addArcaneId.value = ''
  if (typeof raw !== 'string' || !raw) return
  const def = loadoutById.value.get(raw)
  if (!def || def.kind !== kind) return
  if (loadoutSelections.value.some((selection) => selection.id === def.id)) return
  loadoutSelections.value = [
    ...loadoutSelections.value,
    { id: def.id, rank: def.maxRank, stacks: def.defaultStacks },
  ]
}

function onLoadoutNumber(
  def: ApiRivenLoadoutDef,
  field: 'rank' | 'stacks',
  raw: unknown,
): void {
  if (raw === '' || raw === null || raw === undefined) return
  const numeric = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(numeric)) return
  const limit = field === 'rank' ? def.maxRank : def.maxStacks
  const clamped = Math.min(limit, Math.max(0, Math.round(numeric)))
  loadoutSelections.value = loadoutSelections.value.map((selection) =>
    selection.id === def.id ? { ...selection, [field]: clamped } : selection,
  )
}

function removeLoadout(id: string): void {
  loadoutSelections.value = loadoutSelections.value.filter((selection) => selection.id !== id)
}

const factionItems = computed(() => [
  { value: 'none', label: t('riven.factionNone') },
  ...RIVEN_FACTIONS.map((key) => ({ value: key, label: t(`riven.factions.${key}`) })),
])

function onFactionSelect(value: unknown): void {
  if (typeof value !== 'string' || !value || value === 'none') {
    faction.value = null
    return
  }
  if ((RIVEN_FACTIONS as string[]).includes(value)) {
    faction.value = value as RivenFactionKey
  }
}

function updateCustomBuff(key: keyof RivenCustomBuffs, raw: unknown): void {
  const next: RivenCustomBuffs = { ...customBuffs.value }
  if (raw === '' || raw === null || raw === undefined) {
    delete next[key]
    customBuffs.value = next
    return
  }
  const numeric = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(numeric)) return
  if (numeric === 0) delete next[key]
  else next[key] = numeric
  customBuffs.value = next
}

const tableRows = computed(() => {
  const dataset = options.value
  const weapon = selectedWeapon.value
  if (!dataset || !weapon) return []
  try {
    return buildRivenTable(dataset as unknown as RivenData, weapon.id, shapeKey.value, rank.value)
  } catch {
    return []
  }
})
const tableGroups = computed(() => groupRivenTable(tableRows.value, stats.value))

function formatRangeInfo(
  range: { loText?: string; hiText?: string; fromText: string; toText: string } | null | undefined,
): string {
  if (!range) return t('riven.tableNotAvailable')
  if (range.loText && range.hiText) return `${range.loText} ~ ${range.hiText}`
  return `${range.fromText} ~ ${range.toText}`
}

function serializeBuffs(buffs: RivenCustomBuffs): string {
  return CUSTOM_BUFF_FIELDS.filter((key) => {
    const value = buffs[key]
    return typeof value === 'number' && Number.isFinite(value) && value !== 0
  })
    .map((key) => `${key}:${buffs[key]}`)
    .join(',')
}

function serializeQuery(): Record<string, string> {
  const query: Record<string, string> = {}
  if (weaponId.value) query.weapon = weaponId.value
  else query.cls = selectedClass.value
  if (shapeKey.value !== DEFAULT_RIVEN_SHAPE) query.shape = shapeKey.value
  if (rank.value !== maxRank.value) query.rank = String(rank.value)
  if (effectivePositives.value.length) query.pos = effectivePositives.value.join(',')
  if (effectiveNegative.value) query.neg = effectiveNegative.value
  const selectedIds = new Set([
    ...effectivePositives.value,
    ...(effectiveNegative.value ? [effectiveNegative.value] : []),
  ])
  const vals = Object.entries(customValues.value)
    .filter(([id, value]) => selectedIds.has(id) && Number.isFinite(value))
    .map(([id, value]) => `${id}:${Number(value.toFixed(4))}`)
  if (vals.length) query.vals = vals.join(',')
  if (loadoutSelections.value.length) {
    query.loadout = loadoutSelections.value
      .map((selection) => `${selection.id}:${selection.rank ?? ''}:${selection.stacks ?? ''}`)
      .join(',')
  }
  const buffs = serializeBuffs(customBuffs.value)
  if (buffs) query.buffs = buffs
  if (faction.value) query.faction = faction.value
  if (curseScoring.value === 'size') query.curse = 'size'
  if (resultMode.value === 'loadout') query.mode = 'loadout'
  return query
}

function applyQuery(query: Record<string, string>): void {
  weaponId.value = parseRivenText(query.weapon)
  const parsedClass = parseClass(query.cls)
  if (parsedClass) selectedClass.value = parsedClass
  shapeKey.value = parseRivenShape(query.shape)
  rank.value = parseRivenRank(query.rank, maxRank.value, Math.min(DEFAULT_RIVEN_RANK, maxRank.value))
  positives.value = parseRivenStatList(query.pos, 3)
  negative.value = parseRivenText(query.neg)
  customValues.value = parseValuesQuery(query.vals)
  loadoutSelections.value = parseLoadoutQuery(query.loadout)
  customBuffs.value = parseBuffsQuery(query.buffs)
  faction.value = parseFactionQuery(query.faction)
  curseScoring.value = query.curse === 'size' ? 'size' : 'mild'
  resultMode.value = query.mode === 'loadout' ? 'loadout' : 'bare'
  if (options.value && weaponId.value) {
    const found = options.value.weapons.find((weapon) => weapon.id === weaponId.value)
    if (found) selectedClass.value = found.rivenClass
  }
  pruneStateForWeapon()
}

let applyingRoute = false
watch(
  [
    selectedClass,
    weaponId,
    shapeKey,
    rank,
    positives,
    negative,
    customValues,
    loadoutSelections,
    customBuffs,
    faction,
    curseScoring,
    resultMode,
  ],
  () => {
    if (applyingRoute) return
    const next = serializeQuery()
    if (sameQuery(queryToStrings(route.query as Record<string, unknown>), next)) return
    void router.replace({ query: next })
  },
  { deep: true },
)

watch(
  () => route.query,
  (query) => {
    const incoming = queryToStrings(query as Record<string, unknown>)
    if (sameQuery(incoming, serializeQuery())) return
    applyingRoute = true
    applyQuery(incoming)
    applyingRoute = false
  },
  { deep: true },
)
</script>

<template>
  <div class="space-y-6" data-testid="riven-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('riven.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('riven.badge') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t('riven.subtitle') }}</p>
    </div>

    <UCard v-if="optionsPending && !options">
      <div class="space-y-4" data-testid="riven-options-loading">
        <p class="text-sm text-muted">{{ t('riven.loadingOptions') }}</p>
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="h-64 animate-pulse rounded-xl bg-elevated" />
          <div class="h-64 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="optionsError && !options">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="t('riven.loadOptionsFailedTitle')"
          :description="t('riven.loadOptionsFailedDescription')"
          data-testid="riven-options-error"
        />
        <UButton variant="outline" color="neutral" @click="refetchOptions()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="options">
      <UCard data-testid="riven-weapon-bar">
        <div class="space-y-4">
          <div
            class="grid grid-cols-2 gap-2 sm:grid-cols-5"
            role="tablist"
            :aria-label="t('riven.classLabel')"
          >
            <UButton
              v-for="cls in RIVEN_CLASSES"
              :key="cls"
              :variant="selectedClass === cls ? 'solid' : 'outline'"
              :color="selectedClass === cls ? 'primary' : 'neutral'"
              class="justify-center"
              :aria-pressed="selectedClass === cls"
              :data-testid="`riven-class-${cls}`"
              @click="selectClass(cls)"
            >
              {{ t(`riven.classes.${cls}`) }}
            </UButton>
          </div>

          <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] xl:items-start">
            <div class="space-y-2">
              <label
                for="riven-weapon-select"
                class="block text-xs font-medium text-muted"
              >
                {{ t('riven.weaponLabel') }} · {{ t(`riven.classes.${selectedClass}`) }}
              </label>
              <USelectMenu
                id="riven-weapon-select"
                v-model="weaponSelectModel"
                :items="classWeapons"
                value-key="id"
                label-key="name"
                description-key="nameEn"
                :filter-fields="['name', 'nameEn']"
                :search-input="{ placeholder: t('riven.weaponSearchPlaceholder') }"
                :placeholder="t('riven.weaponLabel')"
                :clear="true"
                size="lg"
                class="w-full"
                data-testid="riven-weapon-select"
              />
              <p class="text-xs text-muted">
                {{ selectedClass ? t(`riven.classes.${selectedClass}`) : '' }}
                · {{ classWeapons.length }}
              </p>
            </div>

            <div>
              <div v-if="selectedWeapon" class="space-y-3" data-testid="riven-selected-weapon">
                <div class="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <CatalogImage
                    :src="selectedWeapon.imageUrl"
                    :alt="selectedWeapon.name"
                    class="size-14 shrink-0"
                    icon="i-tabler-swords"
                  />
                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="break-words text-sm font-semibold text-highlighted">
                        {{ selectedWeapon.name }}
                      </span>
                      <UBadge color="primary" variant="soft" size="sm">
                        {{ t(`riven.classes.${selectedWeapon.rivenClass}`) }}
                      </UBadge>
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{ t(`riven.categories.${selectedWeapon.category}`) }}
                      </UBadge>
                      <UBadge v-if="selectedWeapon.isBow" color="info" variant="soft" size="sm">
                        {{ t('riven.bowBadge') }}
                      </UBadge>
                      <UBadge
                        v-if="selectedWeapon.category === 'companion'"
                        color="secondary"
                        variant="soft"
                        size="sm"
                      >
                        {{ t('riven.companionBadge') }}
                      </UBadge>
                    </div>
                    <p
                      v-if="selectedWeapon.nameEn !== selectedWeapon.name"
                      class="text-xs text-muted"
                    >
                      {{ selectedWeapon.nameEn }}
                    </p>
                  </div>
                </div>

                <div v-if="baseStatItems.length" class="space-y-1.5">
                  <div class="text-xs font-medium text-muted">{{ t('riven.baseStatsTitle') }}</div>
                  <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    <div
                      v-for="item in baseStatItems"
                      :key="item.key"
                      class="rounded-lg bg-elevated/50 px-2.5 py-1.5"
                    >
                      <div class="text-[11px] text-muted">{{ item.label }}</div>
                      <div class="font-mono text-sm tabular-nums text-highlighted">
                        {{ item.value }}
                      </div>
                    </div>
                  </div>
                </div>
                <p
                  v-if="!selectedWeapon.scoreSupported"
                  class="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs leading-5 text-toned"
                  data-testid="riven-base-stats-unsupported"
                >
                  {{ t('riven.baseStatsUnsupported') }}
                </p>
              </div>

              <UAlert
                v-else-if="weaponId"
                color="warning"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('riven.weaponNotFound')"
                data-testid="riven-weapon-not-found"
              />

              <div
                v-else
                class="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
              >
                {{ t('riven.noWeaponDescription') }}
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <UCard v-if="!selectedWeapon">
        <div class="py-8 text-center">
          <UIcon name="i-tabler-swords" class="mx-auto size-10 text-muted" />
          <h2 class="mt-3 text-lg font-semibold text-highlighted">{{ t('riven.noWeaponTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('riven.noWeaponDescription') }}</p>
        </div>
      </UCard>

      <div
        v-else
        class="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
      >
        <div class="space-y-6">
          <UCard data-testid="riven-config-card">
            <template #header>
              <h2 class="text-base font-semibold text-highlighted">{{ t('riven.configTitle') }}</h2>
            </template>

            <div class="space-y-6">
              <section class="space-y-2">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.shapeLabel') }}</h3>
                </div>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <UButton
                    v-for="shape in shapeChoices"
                    :key="shape.key"
                    :variant="shapeKey === shape.key ? 'solid' : 'outline'"
                    :color="shapeKey === shape.key ? 'primary' : 'neutral'"
                    class="h-auto w-full flex-col gap-0.5 py-2"
                    :aria-pressed="shapeKey === shape.key"
                    :data-testid="`riven-shape-${shape.key}`"
                    @click="setShape(shape.key)"
                  >
                    <span class="font-mono text-sm leading-5">{{ shapeGlyph(shape.key) }}</span>
                    <span class="text-[11px] font-normal leading-4 opacity-80">
                      {{ shapeShort(shape.key) }}
                    </span>
                  </UButton>
                </div>
                <p class="text-xs leading-5 text-muted">{{ t('riven.shapeHint') }}</p>
              </section>

              <section class="space-y-2 border-t border-default pt-5">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.rankLabel') }}</h3>
                  <UBadge v-if="rank === maxRank" color="primary" variant="soft" size="sm">
                    {{ t('riven.rankMax') }}
                  </UBadge>
                  <UBadge v-else color="neutral" variant="soft" size="sm">
                    {{ t('riven.rankValue', { rank }) }}
                  </UBadge>
                </div>
                <div class="flex items-center gap-3">
                  <span class="font-mono text-xs text-muted">0</span>
                  <USlider
                    class="flex-1"
                    :model-value="rank"
                    :min="0"
                    :max="maxRank"
                    :step="1"
                    :aria-label="t('riven.rankLabel')"
                    data-testid="riven-rank-slider"
                    @update:model-value="onRankUpdate"
                  />
                  <span class="font-mono text-xs text-muted">{{ maxRank }}</span>
                </div>
                <p class="text-xs leading-5 text-muted">{{ t('riven.rankHint') }}</p>
              </section>

              <section class="space-y-4 border-t border-default pt-5">
                <div>
                  <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.statsLabel') }}</h3>
                  <p class="mt-1 text-xs text-muted">{{ t('riven.statsHint') }}</p>
                </div>

                <div
                  v-for="slot in statSlots"
                  :key="slot.key"
                  class="space-y-3 rounded-xl border border-default p-3"
                  :data-testid="`riven-stat-slot-${slot.key}`"
                >
                  <div>
                    <label
                      :for="`riven-stat-${slot.key}`"
                      class="mb-1 block text-xs font-medium text-muted"
                    >
                      {{
                        slot.sign === '+'
                          ? t('riven.positiveSlot', { index: slot.index })
                          : t('riven.negativeSlot')
                      }}
                    </label>
                    <USelect
                      :id="`riven-stat-${slot.key}`"
                      :model-value="slot.statId ?? 'none'"
                      :items="slot.selectItems"
                      value-key="value"
                      label-key="label"
                      size="lg"
                      :aria-label="
                        slot.sign === '+'
                          ? t('riven.positiveSelectLabel', { index: slot.index })
                          : t('riven.negativeSelectLabel')
                      "
                      class="w-full"
                      :data-testid="
                        slot.sign === '+'
                          ? `riven-positive-select-${slot.index}`
                          : 'riven-negative-select'
                      "
                      @update:model-value="
                        (value) =>
                          slot.sign === '+'
                            ? onPositiveSelect(slot.index - 1, value)
                            : onNegativeSelect(value)
                      "
                    />
                  </div>

                  <div
                    v-if="slot.stat && slot.analyzed"
                    class="space-y-3 rounded-lg border border-default bg-elevated/30 p-3"
                    :data-testid="`riven-stat-panel-${slot.key}`"
                  >
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-sm font-semibold text-highlighted">
                        {{ statName(slot.stat) }}
                      </span>
                      <UBadge
                        v-if="slot.stat.spliced"
                        color="secondary"
                        variant="soft"
                        size="sm"
                      >
                        {{ t('riven.splicedBadge') }}
                      </UBadge>
                      <UBadge
                        v-if="slot.stat.spliced"
                        color="primary"
                        variant="soft"
                        size="sm"
                      >
                        {{ t('riven.positiveOnlyBadge') }}
                      </UBadge>
                      <UBadge
                        v-for="quirk in slot.analyzed.quirks"
                        :key="quirk"
                        color="info"
                        variant="soft"
                        size="sm"
                      >
                        {{ t(`riven.quirkBadges.${quirk}`) }}
                      </UBadge>
                      <UBadge
                        v-if="slot.analyzed.eligibility !== 'ok'"
                        color="warning"
                        variant="soft"
                        size="sm"
                      >
                        {{ t(`riven.eligibilityBadges.${slot.analyzed.eligibility}`) }}
                      </UBadge>
                      <UBadge
                        v-if="slot.analyzed.notModeled"
                        color="neutral"
                        variant="soft"
                        size="sm"
                        :title="t('riven.rules.damage')"
                      >
                        {{ t('riven.statNotModeledBadge') }}
                      </UBadge>
                    </div>

                    <p v-if="statPrefix(slot.stat)" class="text-xs text-muted">
                      {{ statPrefix(slot.stat) }}
                    </p>
                    <p v-if="slot.stat.spliced" class="text-xs text-muted">
                      {{ recipesFor(slot.stat) }}
                    </p>

                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span class="text-muted">{{ t('riven.statRangeLabel') }}</span>
                      <span class="font-mono font-medium tabular-nums text-toned">
                        {{ formatRangeInfo(slot.analyzed.range) }}
                      </span>
                    </div>

                    <div class="space-y-2">
                      <label
                        :for="`riven-value-${slot.key}`"
                        class="block text-xs font-medium text-muted"
                      >
                        {{ t('riven.statValueLabel') }}
                      </label>
                      <div class="flex items-center gap-2">
                        <UInput
                          :id="`riven-value-${slot.key}`"
                          type="number"
                          size="md"
                          class="w-32"
                          :model-value="inputValue(slot.stat, slot.analyzed)"
                          :step="statStep(slot.stat)"
                          :min="slot.analyzed.range.lo"
                          :max="slot.analyzed.range.hi"
                          :data-testid="`riven-value-input-${slot.statId}`"
                          @update:model-value="(value) => setSlotValue(slot.statId, value)"
                        />
                        <USlider
                          class="min-w-0 flex-1"
                          :model-value="slot.analyzed.value"
                          :min="slot.analyzed.range.lo"
                          :max="slot.analyzed.range.hi"
                          :step="statStep(slot.stat)"
                          :aria-label="t('riven.statValueLabel')"
                          :data-testid="`riven-value-slider-${slot.statId}`"
                          @update:model-value="(value: number | undefined) => onStatSlider(slot.statId, value)"
                        />
                      </div>
                      <div class="flex flex-wrap gap-1.5">
                        <UButton
                          size="xs"
                          variant="outline"
                          color="neutral"
                          @click="setSlotToRange(slot.statId, slot.analyzed, 'min')"
                        >
                          {{ t('riven.statValueMin') }}
                        </UButton>
                        <UButton
                          size="xs"
                          variant="outline"
                          color="neutral"
                          @click="setSlotToRange(slot.statId, slot.analyzed, 'avg')"
                        >
                          {{ t('riven.statValueAvg') }}
                        </UButton>
                        <UButton
                          size="xs"
                          variant="outline"
                          color="neutral"
                          :data-testid="`riven-value-max-${slot.statId}`"
                          @click="setSlotToRange(slot.statId, slot.analyzed, 'max')"
                        >
                          {{ t('riven.statValueMax') }}
                        </UButton>
                      </div>
                      <p
                        v-if="slot.analyzed.valueSource === 'clamped'"
                        class="text-[11px] text-warning"
                      >
                        {{ t('riven.statValueClamped') }}
                      </p>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs text-muted">{{ t('riven.statQualityLabel') }}</span>
                      <div class="flex items-center gap-2" :data-testid="`riven-stat-quality-${slot.statId}`">
                        <span class="font-mono text-xs tabular-nums text-toned">
                          {{ slot.analyzed.valueText }}
                        </span>
                        <UBadge
                          :color="gradeBadgeColor(slot.analyzed.grade)"
                          variant="soft"
                          size="sm"
                        >
                          {{ slot.analyzed.grade }} · {{ formatSignedPct(slot.analyzed.qualityPct) }}
                        </UBadge>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </UCard>

          <UCard data-testid="riven-loadout-card">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-base font-semibold text-highlighted">{{ t('riven.loadoutTitle') }}</h2>
                <UBadge v-if="loadoutSelections.length" color="primary" variant="soft" size="sm">
                  {{ loadoutSelections.length }}
                </UBadge>
              </div>
            </template>

            <div class="space-y-5">
              <p class="text-xs leading-5 text-muted">{{ t('riven.loadoutHint') }}</p>

              <div>
                <label for="riven-faction-select" class="mb-1 block text-xs font-medium text-muted">
                  {{ t('riven.loadoutFactionLabel') }}
                </label>
                <USelect
                  id="riven-faction-select"
                  :model-value="faction ?? 'none'"
                  :items="factionItems"
                  value-key="value"
                  label-key="label"
                  size="md"
                  class="w-full"
                  data-testid="riven-faction-select"
                  @update:model-value="onFactionSelect"
                />
              </div>

              <section class="space-y-2">
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.loadoutModsTitle') }}</h3>
                <USelect
                  :model-value="addModId"
                  :items="addModItems"
                  value-key="value"
                  label-key="label"
                  :placeholder="t('riven.loadoutAddMod')"
                  size="md"
                  class="w-full"
                  data-testid="riven-add-mod"
                  @update:model-value="(value) => onAddLoadout('mod', value)"
                />
                <div v-if="selectedModRows.length" class="space-y-2">
                  <div
                    v-for="item in selectedModRows"
                    :key="item.selection.id"
                    class="space-y-2 rounded-lg border border-default p-2.5"
                    :data-testid="`riven-loadout-${item.def.id}`"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">
                        {{ item.def.name }}
                      </span>
                      <UButton
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        icon="i-tabler-x"
                        :aria-label="t('riven.loadoutRemove')"
                        @click="removeLoadout(item.def.id)"
                      />
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="mb-1 block text-[11px] text-muted">
                          {{
                            t('riven.loadoutRankLabel', {
                              rank: item.selection.rank ?? item.def.maxRank,
                              max: item.def.maxRank,
                            })
                          }}
                        </label>
                        <UInput
                          type="number"
                          size="sm"
                          class="w-full"
                          :model-value="item.selection.rank ?? item.def.maxRank"
                          :min="0"
                          :max="item.def.maxRank"
                          @update:model-value="(value) => onLoadoutNumber(item.def, 'rank', value)"
                        />
                      </div>
                      <div v-if="item.def.maxStacks > 1">
                        <label class="mb-1 block text-[11px] text-muted">
                          {{
                            t('riven.loadoutStacksLabel', {
                              stacks: item.selection.stacks ?? item.def.defaultStacks,
                              max: item.def.maxStacks,
                            })
                          }}
                        </label>
                        <UInput
                          type="number"
                          size="sm"
                          class="w-full"
                          :model-value="item.selection.stacks ?? item.def.defaultStacks"
                          :min="0"
                          :max="item.def.maxStacks"
                          @update:model-value="(value) => onLoadoutNumber(item.def, 'stacks', value)"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ t('riven.loadoutArcanesTitle') }}
                </h3>
                <USelect
                  :model-value="addArcaneId"
                  :items="addArcaneItems"
                  value-key="value"
                  label-key="label"
                  :placeholder="t('riven.loadoutAddArcane')"
                  size="md"
                  class="w-full"
                  data-testid="riven-add-arcane"
                  @update:model-value="(value) => onAddLoadout('arcane', value)"
                />
                <div v-if="selectedArcaneRows.length" class="space-y-2">
                  <div
                    v-for="item in selectedArcaneRows"
                    :key="item.selection.id"
                    class="space-y-2 rounded-lg border border-default p-2.5"
                    :data-testid="`riven-loadout-${item.def.id}`"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">
                        {{ item.def.name }}
                      </span>
                      <UButton
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        icon="i-tabler-x"
                        :aria-label="t('riven.loadoutRemove')"
                        @click="removeLoadout(item.def.id)"
                      />
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="mb-1 block text-[11px] text-muted">
                          {{
                            t('riven.loadoutRankLabel', {
                              rank: item.selection.rank ?? item.def.maxRank,
                              max: item.def.maxRank,
                            })
                          }}
                        </label>
                        <UInput
                          type="number"
                          size="sm"
                          class="w-full"
                          :model-value="item.selection.rank ?? item.def.maxRank"
                          :min="0"
                          :max="item.def.maxRank"
                          @update:model-value="(value) => onLoadoutNumber(item.def, 'rank', value)"
                        />
                      </div>
                      <div v-if="item.def.maxStacks > 1">
                        <label class="mb-1 block text-[11px] text-muted">
                          {{
                            t('riven.loadoutStacksLabel', {
                              stacks: item.selection.stacks ?? item.def.defaultStacks,
                              max: item.def.maxStacks,
                            })
                          }}
                        </label>
                        <UInput
                          type="number"
                          size="sm"
                          class="w-full"
                          :model-value="item.selection.stacks ?? item.def.defaultStacks"
                          :min="0"
                          :max="item.def.maxStacks"
                          @update:model-value="(value) => onLoadoutNumber(item.def, 'stacks', value)"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <details class="rounded-xl border border-default p-3" data-testid="riven-custom-buffs">
                <summary class="cursor-pointer text-sm font-semibold text-highlighted">
                  {{ t('riven.customTitle') }}
                </summary>
                <p class="mt-2 text-xs leading-5 text-muted">{{ t('riven.customHint') }}</p>
                <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div v-for="field in CUSTOM_BUFF_FIELDS" :key="field">
                    <label class="mb-1 block text-[11px] text-muted">
                      {{ t(`riven.customFields.${field}`) }}
                    </label>
                    <UInput
                      type="number"
                      size="sm"
                      class="w-full"
                      :model-value="String(customBuffs[field] ?? '')"
                      :placeholder="'0'"
                      :data-testid="`riven-buff-${field}`"
                      @update:model-value="(value) => updateCustomBuff(field, value)"
                    />
                  </div>
                </div>
              </details>
            </div>
          </UCard>
        </div>

        <UCard data-testid="riven-results-card">
          <template #header>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <h2 class="text-lg font-semibold text-highlighted">{{ t('riven.resultsTitle') }}</h2>
                <p class="text-xs text-muted">{{ t('riven.resultsSubtitle') }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge color="neutral" variant="soft" size="sm" class="font-mono">
                  {{ shapeKey }}
                </UBadge>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ t('riven.rankValue', { rank }) }}
                </UBadge>
              </div>
            </div>
          </template>

          <UAlert
            v-if="analysisError"
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="t('riven.analysisFailedTitle')"
            :description="t('riven.analysisFailedDescription')"
            data-testid="riven-analysis-error"
          />

          <div v-else-if="analysisResult" class="space-y-6" data-testid="riven-results">
            <section class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.qualityTitle') }}</h3>
                <div v-if="hasSelectedStats" class="flex flex-wrap items-center gap-1.5">
                  <span class="text-xs text-muted">{{ t('riven.curseScoringLabel') }}</span>
                  <UButton
                    size="xs"
                    :variant="curseScoring === 'mild' ? 'solid' : 'outline'"
                    :color="curseScoring === 'mild' ? 'primary' : 'neutral'"
                    data-testid="riven-curse-mild"
                    @click="curseScoring = 'mild'"
                  >
                    {{ t('riven.curseScoringMild') }}
                  </UButton>
                  <UButton
                    size="xs"
                    :variant="curseScoring === 'size' ? 'solid' : 'outline'"
                    :color="curseScoring === 'size' ? 'primary' : 'neutral'"
                    data-testid="riven-curse-size"
                    @click="curseScoring = 'size'"
                  >
                    {{ t('riven.curseScoringSize') }}
                  </UButton>
                </div>
              </div>
              <p class="text-xs leading-5 text-muted">{{ t('riven.qualityDisclaimer') }}</p>

              <div
                v-if="perStatQuality.length"
                class="flex flex-wrap items-center gap-4 rounded-xl border border-default bg-elevated/30 p-4"
                data-testid="riven-quality-summary"
              >
                <div class="flex items-center gap-3">
                  <span
                    class="text-4xl font-bold leading-none"
                    :class="gradeTextClass(analysisResult.quality.overallGrade)"
                    data-testid="riven-overall-grade"
                  >
                    {{ analysisResult.quality.overallGrade ?? '—' }}
                  </span>
                  <div>
                    <div class="text-sm font-medium text-highlighted">
                      {{ t('riven.qualityOverall') }}
                    </div>
                    <div class="text-xs text-muted">
                      {{
                        t('riven.qualityAverage', {
                          pct: formatSignedPct(analysisResult.quality.overallPct ?? 0),
                        })
                      }}
                    </div>
                  </div>
                </div>
                <div class="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  <div
                    v-for="item in perStatQuality"
                    :key="`${item.stat.sign}-${item.stat.statId}`"
                    class="flex items-center gap-1.5 rounded-lg border border-default bg-default px-2.5 py-1.5 text-xs"
                    :data-testid="`riven-quality-${item.stat.statId}`"
                  >
                    <span class="max-w-32 truncate text-toned">{{ item.name }}</span>
                    <span class="font-mono tabular-nums text-highlighted">
                      {{ item.stat.valueText }}
                    </span>
                    <UBadge :color="gradeBadgeColor(item.stat.grade)" variant="soft" size="sm">
                      {{ item.stat.grade }} {{ formatSignedPct(item.stat.qualityPct) }}
                    </UBadge>
                  </div>
                </div>
              </div>
              <p
                v-else
                class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
                data-testid="riven-no-selection"
              >
                {{ t('riven.qualityEmpty') }}
              </p>
              <p class="text-xs leading-5 text-muted">{{ t('riven.curseScoringHint') }}</p>
            </section>

            <section class="space-y-3 border-t border-default pt-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.damageTitle') }}</h3>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UButton
                    size="xs"
                    :variant="resultMode === 'bare' ? 'solid' : 'outline'"
                    :color="resultMode === 'bare' ? 'primary' : 'neutral'"
                    data-testid="riven-mode-bare"
                    @click="resultMode = 'bare'"
                  >
                    {{ t('riven.damageModeBare') }}
                  </UButton>
                  <UButton
                    size="xs"
                    :variant="resultMode === 'loadout' ? 'solid' : 'outline'"
                    :color="resultMode === 'loadout' ? 'primary' : 'neutral'"
                    data-testid="riven-mode-loadout"
                    @click="resultMode = 'loadout'"
                  >
                    {{ t('riven.damageModeLoadout') }}
                  </UButton>
                </div>
              </div>

              <UAlert
                v-if="!analysisResult.metrics.supported"
                color="warning"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('riven.unsupportedTitle')"
                :description="t('riven.unsupportedDescription')"
                data-testid="riven-unsupported"
              />

              <template v-else>
                <p
                  v-if="resultMode === 'loadout' && !hasLoadoutContext"
                  class="rounded-lg border border-default bg-elevated/40 px-3 py-2 text-xs text-muted"
                  data-testid="riven-loadout-empty"
                >
                  {{ t('riven.metricLoadoutEmpty') }}
                </p>

                <div v-if="activeBands.length" class="grid gap-3 sm:grid-cols-3">
                  <div
                    v-for="band in activeBands"
                    :key="band.id"
                    class="space-y-3 rounded-xl border border-default bg-elevated/30 p-4"
                    :data-testid="`riven-metric-${band.id}`"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-sm font-medium text-toned">{{ metricLabel(band.id) }}</span>
                      <UBadge
                        :color="
                          band.upliftPct > 0.05
                            ? 'success'
                            : band.upliftPct < -0.05
                              ? 'error'
                              : 'neutral'
                        "
                        variant="soft"
                        size="sm"
                      >
                        {{ formatSignedPct(band.upliftPct) }}
                      </UBadge>
                    </div>
                    <div class="font-mono text-xl font-semibold tabular-nums text-highlighted">
                      {{ formatMetric(band.current) }}
                    </div>
                    <div class="text-xs text-muted">
                      {{ t('riven.metricBaseline', { label: baselineLabel(), value: formatMetric(band.baseline) }) }}
                    </div>

                    <div v-if="band.max > band.min" class="space-y-1.5">
                      <div class="flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span>{{ t('riven.metricRangeLabel') }}</span>
                        <span class="font-mono tabular-nums">
                          {{ formatMetric(band.min) }} ~ {{ formatMetric(band.max) }}
                        </span>
                      </div>
                      <div class="relative h-2 rounded-full bg-elevated">
                        <div class="absolute inset-y-0 left-0 w-full rounded-full bg-primary/20" />
                        <div
                          class="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-default bg-primary"
                          :style="{ left: `${band.positionPct}%` }"
                        />
                      </div>
                      <div class="text-[11px] text-muted">
                        {{ t('riven.metricPosition', { pct: Math.round(band.positionPct) }) }}
                      </div>
                    </div>
                    <div v-else class="text-[11px] text-muted">
                      {{ t('riven.metricNoRange') }}
                    </div>
                  </div>
                </div>
                <p v-else class="text-sm text-muted">{{ t('riven.damageEmpty') }}</p>
              </template>
            </section>

            <details
              v-if="effectiveRows.length"
              class="rounded-xl border border-default p-3"
              data-testid="riven-effective-details"
            >
              <summary class="cursor-pointer text-sm font-semibold text-highlighted">
                {{ t('riven.effectiveTitle') }}
              </summary>
              <div class="mt-3 overflow-x-auto">
                <table class="w-full min-w-[420px] border-collapse text-xs">
                  <thead>
                    <tr class="border-b border-default text-left text-muted">
                      <th class="py-1.5 pe-2 font-medium">
                        {{ t('riven.effectiveColumns.stat') }}
                      </th>
                      <th class="py-1.5 pe-2 text-right font-medium">
                        {{ t('riven.effectiveColumns.base') }}
                      </th>
                      <th class="py-1.5 pe-2 text-right font-medium">
                        {{ t('riven.effectiveColumns.current') }}
                      </th>
                      <th v-if="hasLoadoutContext" class="py-1.5 text-right font-medium">
                        {{ t('riven.effectiveColumns.loadout') }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in effectiveRows"
                      :key="row.key"
                      class="border-b border-default/60 last:border-b-0"
                    >
                      <td class="py-1.5 pe-2 text-toned">{{ row.label }}</td>
                      <td class="py-1.5 pe-2 text-right font-mono tabular-nums text-toned">
                        {{ row.base }}
                      </td>
                      <td class="py-1.5 pe-2 text-right font-mono tabular-nums text-highlighted">
                        {{ row.current }}
                      </td>
                      <td
                        v-if="hasLoadoutContext"
                        class="py-1.5 text-right font-mono tabular-nums text-highlighted"
                      >
                        {{ row.loadout ?? '—' }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>

            <ul
              v-if="notices.length || notModeledNames.length"
              class="space-y-1.5 rounded-xl border border-default bg-elevated/40 p-3 text-xs leading-5 text-toned"
              data-testid="riven-notices"
            >
              <li
                v-for="notice in notices"
                :key="notice.key"
                class="flex items-start gap-1.5"
              >
                <UIcon name="i-tabler-info-circle" class="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>{{ notice.text }}</span>
              </li>
              <li v-if="notModeledNames.length" class="flex items-start gap-1.5">
                <UIcon name="i-tabler-info-circle" class="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  {{ t('riven.notModeledDescription', { stats: notModeledNames.join('、') }) }}
                </span>
              </li>
            </ul>
          </div>
        </UCard>
      </div>

      <UCard v-if="selectedWeapon" data-testid="riven-table-card">
        <details class="group" data-testid="riven-table-details">
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"
          >
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('riven.tableTitle', { count: tableRows.length }) }}
              </h2>
              <p class="mt-1 text-xs text-muted">{{ t('riven.tableHint') }}</p>
            </div>
            <UIcon
              name="i-tabler-chevron-down"
              class="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
            />
          </summary>

          <div class="mt-4 border-t border-default pt-4">
            <p v-if="tableGroups.length === 0" class="text-sm text-muted">
              {{ t('riven.tableEmpty') }}
            </p>
            <div v-else class="overflow-x-auto">
              <table class="w-full min-w-[600px] border-collapse text-sm">
                <thead>
                  <tr class="border-b border-default text-left text-xs text-muted">
                    <th class="py-2 pe-3 font-medium">{{ t('riven.tableColumns.stat') }}</th>
                    <th class="py-2 pe-3 font-medium">{{ t('riven.tableColumns.positive') }}</th>
                    <th class="py-2 pe-3 font-medium">{{ t('riven.tableColumns.negative') }}</th>
                    <th class="py-2 font-medium">{{ t('riven.tableColumns.note') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="group in tableGroups" :key="group.sectionKey">
                    <tr class="bg-elevated/60">
                      <th
                        colspan="4"
                        class="px-2 py-2 text-left text-xs font-semibold text-highlighted"
                      >
                        <span class="flex items-center gap-1.5">
                          <UIcon
                            :name="RIVEN_SECTION_ICONS[group.sectionKey]"
                            class="size-3.5 text-primary"
                          />
                          {{ t(`riven.sections.${group.sectionKey}`) }}
                          <span class="font-normal text-muted">· {{ group.rows.length }}</span>
                        </span>
                      </th>
                    </tr>
                    <tr
                      v-for="item in group.rows"
                      :key="item.row.statId"
                      class="border-b border-default/60 align-top last:border-b-0"
                      :data-testid="`riven-table-row-${item.row.statId}`"
                    >
                      <td class="py-2 pe-3">
                        <div class="font-medium text-highlighted">{{ statName(item.stat) }}</div>
                        <div
                          v-if="item.stat.spliced"
                          class="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted"
                        >
                          <UBadge color="secondary" variant="soft" size="sm">
                            {{ t('riven.splicedBadge') }}
                          </UBadge>
                          <UBadge color="primary" variant="soft" size="sm">
                            {{ t('riven.positiveOnlyBadge') }}
                          </UBadge>
                          <span>{{ recipesFor(item.stat) }}</span>
                        </div>
                      </td>
                      <td class="whitespace-nowrap py-2 pe-3 font-mono text-xs tabular-nums text-toned">
                        {{ formatRangeInfo(item.row.positive) }}
                      </td>
                      <td class="whitespace-nowrap py-2 pe-3 font-mono text-xs tabular-nums text-toned">
                        {{ formatRangeInfo(item.row.negative) }}
                      </td>
                      <td class="py-2">
                        <div class="flex flex-wrap gap-1">
                          <UBadge
                            v-if="item.row.eligibility !== 'ok'"
                            color="warning"
                            variant="soft"
                            size="sm"
                          >
                            {{ t(`riven.eligibilityBadges.${item.row.eligibility}`) }}
                          </UBadge>
                          <UBadge
                            v-if="item.stat.id === 'critChance' && selectedWeapon.rivenClass === 'melee'"
                            color="info"
                            variant="soft"
                            size="sm"
                          >
                            {{ t('riven.quirkBadges.heavyAttack') }}
                          </UBadge>
                          <UBadge
                            v-if="item.stat.id === 'fireRate' && selectedWeapon.isBow"
                            color="info"
                            variant="soft"
                            size="sm"
                          >
                            {{ t('riven.quirkBadges.bow') }}
                          </UBadge>
                        </div>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="text-base font-semibold text-highlighted">{{ t('riven.rulesTitle') }}</h2>
        </template>
        <ul class="grid gap-2 text-sm leading-6 text-toned sm:grid-cols-2">
          <li v-for="rule in RULE_KEYS" :key="rule" class="flex items-start gap-2">
            <UIcon name="i-tabler-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t(`riven.rules.${rule}`) }}</span>
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
