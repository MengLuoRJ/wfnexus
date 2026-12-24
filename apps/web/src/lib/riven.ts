import type {
  RivenClass,
  RivenEligibility,
  RivenPolarity,
  RivenShapeKey,
  RivenSign,
  RivenStat,
  RivenStatSection,
  RivenTableRow,
  RivenWeapon,
} from '@/api/riven'

export const RIVEN_SHAPE_KEYS = ['++', '++-', '+++', '+++-'] as const
export const DEFAULT_RIVEN_SHAPE: RivenShapeKey = '++-'
export const DEFAULT_RIVEN_RANK = 8
export const RIVEN_WEAPON_SEARCH_LIMIT = 80

export const RIVEN_SECTION_ORDER: RivenStatSection[] = [
  'damage',
  'faction',
  'other',
  'spliced',
  'splicedElement',
  'splicedFaction',
]

export const RIVEN_SECTION_ICONS: Record<RivenStatSection, string> = {
  damage: 'i-tabler-flame',
  faction: 'i-tabler-target',
  other: 'i-tabler-adjustments-horizontal',
  spliced: 'i-tabler-arrows-join',
  splicedElement: 'i-tabler-atom',
  splicedFaction: 'i-tabler-crosshair',
}

export type RivenShapeLabelKey =
  | 'twoPositive'
  | 'twoPositiveOneNegative'
  | 'threePositive'
  | 'threePositiveOneNegative'

const SHAPE_LABEL_KEYS: Record<RivenShapeKey, RivenShapeLabelKey> = {
  '++': 'twoPositive',
  '++-': 'twoPositiveOneNegative',
  '+++': 'threePositive',
  '+++-': 'threePositiveOneNegative',
}

export function rivenShapeLabelKey(key: RivenShapeKey): RivenShapeLabelKey {
  return SHAPE_LABEL_KEYS[key]
}

export function isRivenShapeKey(value: unknown): value is RivenShapeKey {
  return typeof value === 'string' && (RIVEN_SHAPE_KEYS as readonly string[]).includes(value)
}

export function parseRivenShape(value: unknown): RivenShapeKey {
  return isRivenShapeKey(value) ? value : DEFAULT_RIVEN_SHAPE
}

export function parseRivenRank(
  value: unknown,
  maxRank = DEFAULT_RIVEN_RANK,
  fallback = DEFAULT_RIVEN_RANK,
): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return fallback
  const rank = Number(value.trim())
  if (!Number.isSafeInteger(rank) || rank < 0 || rank > maxRank) return fallback
  return rank
}

export function parseRivenText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export function parseRivenStatList(value: unknown, max = Number.POSITIVE_INFINITY): string[] {
  if (typeof value !== 'string') return []
  const seen = new Set<string>()
  const ids: string[] = []
  for (const token of value.split(',')) {
    const id = token.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length >= max) break
  }
  return ids
}

export function getRivenPolarity(stat: RivenStat, cls: RivenClass): RivenPolarity {
  return cls === 'melee' && stat.meleePolarity ? stat.meleePolarity : stat.polarity
}

const IPS_INDEX: Record<string, number> = {
  impact: 0,
  puncture: 1,
  slash: 2,
  zoom: 3,
  recoil: 4,
  ammoMax: 5,
  magazine: 6,
  projectileSpeed: 7,
}

export function weaponCanRollStat(statId: string, ips: string): 'y' | 'n' | '?' | 'v' {
  const index = IPS_INDEX[statId]
  if (index === undefined) return 'y'
  const letter = ips[index]
  if (letter === 'n' || letter === '?' || letter === 'v') return letter
  return 'y'
}

export function isStatAvailableForWeapon(stat: RivenStat, weapon: RivenWeapon): boolean {
  return (
    stat.classes.includes(weapon.rivenClass) &&
    weaponCanRollStat(stat.id, weapon.ips) !== 'n'
  )
}

export function canStatRoll(
  stat: RivenStat,
  weapon: RivenWeapon,
  sign: RivenSign,
): boolean {
  if (!isStatAvailableForWeapon(stat, weapon)) return false
  const polarity = getRivenPolarity(stat, weapon.rivenClass)
  return sign === '+' ? polarity !== 'negOnly' : polarity !== 'posOnly'
}

export function availableStatsForSign(
  stats: RivenStat[],
  weapon: RivenWeapon,
  sign: RivenSign,
): RivenStat[] {
  return stats.filter((stat) => canStatRoll(stat, weapon, sign))
}

export function groupRivenStats<T extends RivenStat>(stats: T[]): { sectionKey: RivenStatSection; stats: T[] }[] {
  return RIVEN_SECTION_ORDER.map((sectionKey) => ({
    sectionKey,
    stats: stats.filter((stat) => stat.sectionKey === sectionKey),
  })).filter((group) => group.stats.length > 0)
}

export function statDisplayName(stat: RivenStat, cls: RivenClass): string {
  return cls === 'melee' && stat.meleeName ? stat.meleeName : stat.name
}

export function splicedRecipeNames(
  stat: RivenStat,
  cls: RivenClass,
  statsById: Map<string, RivenStat>,
): [string, string][] {
  const names: [string, string][] = []
  for (const pair of stat.from) {
    const leftId = pair[0]
    const rightId = pair[1]
    if (!leftId || !rightId) continue
    const left = statsById.get(leftId)
    const right = statsById.get(rightId)
    names.push([
      left ? statDisplayName(left, cls) : leftId,
      right ? statDisplayName(right, cls) : rightId,
    ])
  }
  return names
}

const RIVEN_ITEM_TYPES = new Set([
  'Rifle',
  'Shotgun',
  'Sniper',
  'Launcher',
  'Bow',
  'Pistol',
  'Throwing',
  'Dual Pistols',
  'Melee',
  'Companion Weapon',
  'Arch-Gun',
])

const RIVEN_ZAW_STRIKE_NAMES = new Set([
  'Balla',
  'Cyath',
  'Dehtat',
  'Dokrahm',
  'Kronsh',
  'Mewan',
  'Ooltha',
  'Plague Keewar',
  'Plague Kripath',
  'Rabvee',
  'Sepfahn',
])

export function canOpenRivenCalculator(item: {
  nameEn: string
  type: string
  categoryKey: string
}): boolean {
  if (!['primary', 'secondary', 'melee', 'companions', 'archwing'].includes(item.categoryKey)) {
    return false
  }
  if (item.nameEn === 'Sirocco' || item.nameEn === 'Grimoire') return false
  if (item.type === 'Zaw Component') {
    return RIVEN_ZAW_STRIKE_NAMES.has(item.nameEn)
  }
  return RIVEN_ITEM_TYPES.has(item.type)
}

export function filterRivenWeapons(
  weapons: RivenWeapon[],
  query: string,
  limit = RIVEN_WEAPON_SEARCH_LIMIT,
): { items: RivenWeapon[]; total: number } {
  const needle = query.trim().toLowerCase()
  const matches = needle
    ? weapons.filter(
        (weapon) =>
          weapon.name.toLowerCase().includes(needle) ||
          weapon.nameEn.toLowerCase().includes(needle),
      )
    : weapons
  return { items: matches.slice(0, limit), total: matches.length }
}

export function withPositiveAt(
  current: string[],
  index: number,
  statId: string | null,
  maxPositives: number,
): string[] {
  const slots: string[] = current.slice(0, maxPositives)
  while (slots.length < maxPositives) slots.push('')
  slots[index] = statId ?? ''
  const seen = new Set<string>()
  const next: string[] = []
  for (const id of slots) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    next.push(id)
  }
  return next
}

export interface RivenTableGroup {
  sectionKey: RivenStatSection
  rows: { stat: RivenStat; row: RivenTableRow }[]
}

export function groupRivenTable(
  rows: RivenTableRow[],
  stats: RivenStat[],
): RivenTableGroup[] {
  const statsById = new Map(stats.map((stat) => [stat.id, stat]))
  const groups: RivenTableGroup[] = []
  for (const sectionKey of RIVEN_SECTION_ORDER) {
    const sectionRows: { stat: RivenStat; row: RivenTableRow }[] = []
    for (const row of rows) {
      const stat = statsById.get(row.statId)
      if (stat && stat.sectionKey === sectionKey) sectionRows.push({ stat, row })
    }
    if (sectionRows.length) groups.push({ sectionKey, rows: sectionRows })
  }
  return groups
}

export function eligibilityBadgeKey(eligibility: RivenEligibility): string | null {
  if (eligibility === 'uncertain') return 'uncertain'
  if (eligibility === 'vintage') return 'vintage'
  return null
}
