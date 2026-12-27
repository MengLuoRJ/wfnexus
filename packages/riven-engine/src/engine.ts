import type {
  RivenClass,
  RivenCurseScoring,
  RivenData,
  RivenEligibility,
  RivenEngineErrorCode,
  RivenGrade,
  RivenPolarity,
  RivenQualityGradeRule,
  RivenQuirk,
  RivenRangeInfo,
  RivenRules,
  RivenShape,
  RivenShapeKey,
  RivenSign,
  RivenStatDef,
  RivenStatSection,
  RivenTableRow,
  RivenUnit,
  RivenWeaponDef,
} from './types'

export const RIVEN_SHAPE_KEYS: RivenShapeKey[] = ['++', '++-', '+++', '+++-']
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

export const DEFAULT_QUALITY_GRADES: RivenQualityGradeRule[] = [
  { min: 9, grade: 'S' },
  { min: 5, grade: 'A' },
  { min: 0, grade: 'B' },
  { min: -5, grade: 'C' },
]

export const DEFAULT_CURSE_SCORING: RivenCurseScoring = 'mild'

export class RivenEngineError extends Error {
  readonly code: RivenEngineErrorCode

  constructor(code: RivenEngineErrorCode, message: string) {
    super(message)
    this.name = 'RivenEngineError'
    this.code = code
  }
}

const f = Math.fround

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

export function polarityFor(stat: RivenStatDef, cls: RivenClass): RivenPolarity {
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

export function weaponCanRoll(statId: string, ips: string | undefined): 'y' | 'n' | '?' | 'v' {
  const index = IPS_INDEX[statId]
  const letter = index === undefined ? undefined : ips?.[index]
  if (letter === 'n' || letter === '?' || letter === 'v') return letter
  return 'y'
}

export function eligibilityOf(statId: string, ips: string | undefined): RivenEligibility {
  const can = weaponCanRoll(statId, ips)
  if (can === '?') return 'uncertain'
  if (can === 'v') return 'vintage'
  return 'ok'
}

export function statClasses(stat: RivenStatDef): RivenClass[] {
  if (stat.classes?.length) return stat.classes
  return (Object.keys(stat.coeff) as RivenClass[]).filter(
    (cls) => stat.coeff[cls] !== undefined,
  )
}

export function isStatAvailableForWeapon(stat: RivenStatDef, weapon: RivenWeaponDef): boolean {
  return (
    stat.coeff[weapon.rivenClass] !== undefined &&
    weaponCanRoll(stat.id, weapon.ips) !== 'n'
  )
}

export function canRoll(
  stat: RivenStatDef,
  cls: RivenClass,
  shape: RivenShape,
  sign: RivenSign,
): boolean {
  if (stat.coeff[cls] === undefined) return false
  if (sign === '+') return polarityFor(stat, cls) !== 'negOnly'
  return shape.malus !== null && polarityFor(stat, cls) !== 'posOnly'
}

export function availableStatsForSign(
  stats: RivenStatDef[],
  weapon: RivenWeaponDef,
  sign: RivenSign,
): RivenStatDef[] {
  return stats.filter(
    (stat) =>
      isStatAvailableForWeapon(stat, weapon) &&
      canRoll(stat, weapon.rivenClass, { key: '++', positives: 2, negatives: 1, bonus: 1, malus: -1 }, sign),
  )
}

export function rawValue(
  stat: RivenStatDef,
  cls: RivenClass,
  shape: RivenShape,
  sign: RivenSign,
  u: number,
  rank: number,
  disposition: number,
): number {
  const b = stat.coeff[cls]
  const l = sign === '+' ? shape.bonus : shape.malus
  if (b === undefined || l === null) {
    throw new Error(`${stat.id} cannot roll ${sign} on ${cls} ${shape.key}`)
  }
  const quality = f(0.9 + 0.2 * u)
  return f(f(f(f(f(b * 10) * (rank + 1)) * disposition) * l) * quality)
}

export function toDisplay(stat: Pick<RivenStatDef, 'unit'>, value: number): number {
  switch (stat.unit) {
    case 'pct':
      return value * 100
    case 'pctNeg':
      return -value * 100
    case 'mult':
      return 1 + value
    default:
      return value
  }
}

export function displayValue(
  stat: RivenStatDef,
  cls: RivenClass,
  shape: RivenShape,
  sign: RivenSign,
  u: number,
  rank: number,
  disposition: number,
): number {
  return toDisplay(stat, rawValue(stat, cls, shape, sign, u, rank, disposition))
}

export function formatDisplay(
  stat: Pick<RivenStatDef, 'unit' | 'id'>,
  display: number,
  decimals?: number,
): string {
  if (stat.unit === 'mult') return `×${display.toFixed(decimals ?? 2)}`
  const sign = display < 0 ? '-' : '+'
  const n = Math.abs(display).toFixed(decimals ?? 1)
  const unit =
    stat.unit === 'pct' || stat.unit === 'pctNeg'
      ? '%'
      : stat.unit === 'sec'
        ? 's'
        : stat.unit === 'm'
          ? 'm'
          : ''
  return `${sign}${n}${unit}`
}

export function rangeValue(
  stat: RivenStatDef,
  cls: RivenClass,
  shape: RivenShape,
  sign: RivenSign,
  rank: number,
  disposition: number,
): RivenRangeInfo {
  const at0 = displayValue(stat, cls, shape, sign, 0, rank, disposition)
  const at1 = displayValue(stat, cls, shape, sign, 1, rank, disposition)
  const lo = Math.min(at0, at1)
  const hi = Math.max(at0, at1)
  return {
    from: at0,
    to: at1,
    lo,
    hi,
    fromText: formatDisplay(stat, at0),
    toText: formatDisplay(stat, at1),
    loText: formatDisplay(stat, lo),
    hiText: formatDisplay(stat, hi),
  }
}

export function quirks(stat: Pick<RivenStatDef, 'id'>, cls: RivenClass, isBow: boolean): RivenQuirk[] {
  const out: RivenQuirk[] = []
  if (stat.id === 'critChance' && cls === 'melee') out.push('heavyAttack')
  if (stat.id === 'fireRate' && isBow) out.push('bow')
  return out
}

export function statDisplayName(stat: Pick<RivenStatDef, 'id' | 'name' | 'meleeName'>, cls: RivenClass): string {
  if (cls === 'melee' && stat.meleeName) return stat.meleeName
  return stat.name ?? stat.id
}

export function groupRivenStats<T extends Pick<RivenStatDef, 'sectionKey'>>(
  stats: T[],
): { sectionKey: RivenStatSection; stats: T[] }[] {
  return RIVEN_SECTION_ORDER.map((sectionKey) => ({
    sectionKey,
    stats: stats.filter((stat) => (stat.sectionKey ?? 'other') === sectionKey),
  })).filter((group) => group.stats.length > 0)
}

export function splicedRecipeNames(
  stat: Pick<RivenStatDef, 'from'>,
  cls: RivenClass,
  statsById: Map<string, Pick<RivenStatDef, 'id' | 'name' | 'meleeName'>>,
): [string, string][] {
  const names: [string, string][] = []
  for (const pair of stat.from ?? []) {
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

export function filterRivenWeapons<T extends Pick<RivenWeaponDef, 'id'> & { name?: string; nameEn?: string }>(
  weapons: T[],
  query: string,
  limit = RIVEN_WEAPON_SEARCH_LIMIT,
): { items: T[]; total: number } {
  const needle = query.trim().toLowerCase()
  const matches = needle
    ? weapons.filter(
        (weapon) =>
          (weapon.name ?? weapon.id).toLowerCase().includes(needle) ||
          (weapon.nameEn ?? '').toLowerCase().includes(needle),
      )
    : weapons
  return { items: matches.slice(0, limit), total: matches.length }
}

export function qualityRuleList(rules?: RivenRules): RivenQualityGradeRule[] {
  const thresholds = rules?.qualityGradeThresholds
  if (!thresholds?.length) return DEFAULT_QUALITY_GRADES
  return [...thresholds].sort((a, b) => b.min - a.min)
}

export function qualityGradeFor(pct: number, rules?: RivenRules): RivenGrade {
  for (const rule of qualityRuleList(rules)) {
    if (pct >= rule.min) return rule.grade
  }
  return 'F'
}

export function curseScoringDefault(rules?: RivenRules): RivenCurseScoring {
  return rules?.curseScoringDefault ?? DEFAULT_CURSE_SCORING
}

export interface RivenIndex {
  statById: Map<string, RivenStatDef>
  weaponById: Map<string, RivenWeaponDef>
  shapeByKey: Map<string, RivenShape>
}

const indexCache = new WeakMap<RivenData, RivenIndex>()

export function getRivenIndex(data: RivenData): RivenIndex {
  const cached = indexCache.get(data)
  if (cached) return cached
  const index: RivenIndex = {
    statById: new Map(data.stats.map((stat) => [stat.id, stat])),
    weaponById: new Map(data.weapons.map((weapon) => [weapon.id, weapon])),
    shapeByKey: new Map(data.shapes.map((shape) => [shape.key, shape])),
  }
  indexCache.set(data, index)
  return index
}

export interface RivenConfigInput {
  weapon: string
  shape: RivenShapeKey | string
  rank: number
  pos: string[]
  neg: string | null
}

export interface RivenResolvedConfig {
  weapon: RivenWeaponDef
  shape: RivenShape
  rank: number
  positives: RivenStatDef[]
  negative: RivenStatDef | null
}

function requireRank(data: RivenData, rank: number): number {
  if (!Number.isSafeInteger(rank) || rank < 0 || rank > data.maxRank) {
    throw new RivenEngineError('INVALID_RANK', `Rank must be an integer from 0 to ${data.maxRank}.`)
  }
  return rank
}

function validateSelectedStat(
  stat: RivenStatDef,
  sign: RivenSign,
  weapon: RivenWeaponDef,
  shape: RivenShape,
): void {
  const cls = weapon.rivenClass
  if (stat.coeff[cls] === undefined || weaponCanRoll(stat.id, weapon.ips) === 'n') {
    const label = stat.name ?? stat.id
    throw new RivenEngineError('STAT_NOT_AVAILABLE', `${label} cannot roll on ${weapon.nameEn ?? weapon.id}.`)
  }
  if (!canRoll(stat, cls, shape, sign)) {
    const message =
      sign === '-' && shape.negatives === 0
        ? `Shape ${shape.key} has no negative stat.`
        : `${stat.name ?? stat.id} cannot be ${sign === '+' ? 'positive' : 'negative'} on a ${shape.key} ${cls} riven.`
    throw new RivenEngineError('STAT_CANNOT_ROLL', message)
  }
}

export function resolveRivenConfig(data: RivenData, input: RivenConfigInput): RivenResolvedConfig {
  const weaponId = input.weapon.trim()
  if (!weaponId) {
    throw new RivenEngineError('INVALID_WEAPON', 'Weapon is required.')
  }
  const index = getRivenIndex(data)
  const weapon = index.weaponById.get(weaponId)
  if (!weapon) {
    throw new RivenEngineError('WEAPON_NOT_FOUND', `Unknown riven weapon "${weaponId}".`)
  }
  const shapeKey = String(input.shape).trim()
  const shape = index.shapeByKey.get(shapeKey)
  if (!shape) {
    throw new RivenEngineError('INVALID_SHAPE', `Unsupported riven shape "${shapeKey}".`)
  }
  const rank = requireRank(data, input.rank)

  const positiveIds = input.pos.map((id) => id.trim())
  if (positiveIds.some((id) => !id)) {
    throw new RivenEngineError('INVALID_STAT', 'Positive stat list contains an empty id.')
  }
  let negativeId: string | null = null
  if (input.neg !== null && input.neg.trim() !== '') {
    const tokens = input.neg.split(',').map((token) => token.trim())
    if (tokens.length > 1) {
      throw new RivenEngineError('TOO_MANY_NEGATIVES', 'At most one negative stat is allowed.')
    }
    negativeId = tokens[0] ?? null
    if (!negativeId) {
      throw new RivenEngineError('INVALID_STAT', 'Negative stat id is empty.')
    }
  }

  if (positiveIds.length > shape.positives) {
    throw new RivenEngineError(
      'TOO_MANY_POSITIVES',
      `Shape ${shape.key} allows at most ${shape.positives} positive stats.`,
    )
  }

  const seen = new Set<string>()
  for (const id of [...positiveIds, ...(negativeId ? [negativeId] : [])]) {
    if (seen.has(id)) {
      throw new RivenEngineError('DUPLICATE_STAT', `Stat "${id}" appears more than once.`)
    }
    seen.add(id)
  }

  const requireStat = (id: string): RivenStatDef => {
    const stat = index.statById.get(id)
    if (!stat) {
      throw new RivenEngineError('INVALID_STAT', `Unknown riven stat "${id}".`)
    }
    return stat
  }

  const positives = positiveIds.map(requireStat)
  const negative = negativeId ? requireStat(negativeId) : null
  for (const stat of positives) validateSelectedStat(stat, '+', weapon, shape)
  if (negative) validateSelectedStat(negative, '-', weapon, shape)

  return { weapon, shape, rank, positives, negative }
}

export function buildRivenTable(
  data: RivenData,
  weaponId: string,
  shapeKey: string,
  rank: number,
): RivenTableRow[] {
  const index = getRivenIndex(data)
  const weapon = index.weaponById.get(weaponId.trim())
  if (!weapon) {
    throw new RivenEngineError('WEAPON_NOT_FOUND', `Unknown riven weapon "${weaponId}".`)
  }
  const shape = index.shapeByKey.get(shapeKey.trim())
  if (!shape) {
    throw new RivenEngineError('INVALID_SHAPE', `Unsupported riven shape "${shapeKey}".`)
  }
  const safeRank = requireRank(data, rank)
  const cls = weapon.rivenClass
  return data.stats
    .filter((stat) => stat.coeff[cls] !== undefined && weaponCanRoll(stat.id, weapon.ips) !== 'n')
    .map((stat) => ({
      statId: stat.id,
      positive: canRoll(stat, cls, shape, '+')
        ? rangeValue(stat, cls, shape, '+', safeRank, data.disposition)
        : null,
      negative: canRoll(stat, cls, shape, '-')
        ? rangeValue(stat, cls, shape, '-', safeRank, data.disposition)
        : null,
      eligibility: eligibilityOf(stat.id, weapon.ips),
    }))
}

export type { RivenUnit }
