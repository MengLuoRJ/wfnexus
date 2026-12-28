import type {
  RivenClass,
  RivenEligibility,
  RivenPolarity,
  RivenShape,
  RivenShapeKey,
  RivenSign,
  RivenStat,
  RivenStatSection,
  RivenWeapon,
} from '@/api/riven'
import {
  DEFAULT_RIVEN_RANK,
  DEFAULT_RIVEN_SHAPE,
  RIVEN_SECTION_ORDER,
  RIVEN_SHAPE_KEYS,
  RIVEN_WEAPON_SEARCH_LIMIT,
  canRoll as engineCanRoll,
  isRivenShapeKey,
  parseRivenRank,
  parseRivenShape,
  parseRivenStatList,
  parseRivenText,
  polarityFor,
  weaponCanRoll,
  withPositiveAt,
  type RivenStatDef,
} from '@wfnexus/riven-engine'

export {
  DEFAULT_RIVEN_RANK,
  DEFAULT_RIVEN_SHAPE,
  RIVEN_SECTION_ORDER,
  RIVEN_SHAPE_KEYS,
  RIVEN_WEAPON_SEARCH_LIMIT,
  isRivenShapeKey,
  parseRivenRank,
  parseRivenShape,
  parseRivenStatList,
  parseRivenText,
  withPositiveAt,
}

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

const PERMISSIVE_SHAPE: RivenShape = {
  key: '++',
  positives: 2,
  negatives: 1,
  bonus: 1,
  malus: -1,
}

export function getRivenPolarity(stat: RivenStat, cls: RivenClass): RivenPolarity {
  return polarityFor(stat as RivenStatDef, cls)
}

export function weaponCanRollStat(statId: string, ips: string): 'y' | 'n' | '?' | 'v' {
  return weaponCanRoll(statId, ips)
}

export function isStatAvailableForWeapon(stat: RivenStat, weapon: RivenWeapon): boolean {
  return (
    stat.coeff[weapon.rivenClass] !== undefined &&
    weaponCanRollStat(stat.id, weapon.ips) !== 'n'
  )
}

export function canStatRoll(stat: RivenStat, weapon: RivenWeapon, sign: RivenSign): boolean {
  return (
    isStatAvailableForWeapon(stat, weapon) &&
    engineCanRoll(stat as RivenStatDef, weapon.rivenClass, PERMISSIVE_SHAPE, sign)
  )
}

export function availableStatsForSign(
  stats: RivenStat[],
  weapon: RivenWeapon,
  sign: RivenSign,
): RivenStat[] {
  return stats.filter((stat) => canStatRoll(stat, weapon, sign))
}

export function groupRivenStats<T extends RivenStat>(
  stats: T[],
): { sectionKey: RivenStatSection; stats: T[] }[] {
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

export interface RivenTableGroup<T extends { statId: string } = { statId: string }> {
  sectionKey: RivenStatSection
  rows: { stat: RivenStat; row: T }[]
}

export function groupRivenTable<T extends { statId: string }>(
  rows: T[],
  stats: RivenStat[],
): RivenTableGroup<T>[] {
  const statsById = new Map(stats.map((stat) => [stat.id, stat]))
  const groups: RivenTableGroup<T>[] = []
  for (const sectionKey of RIVEN_SECTION_ORDER) {
    const sectionRows: { stat: RivenStat; row: T }[] = []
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

export type { RivenEligibility }
