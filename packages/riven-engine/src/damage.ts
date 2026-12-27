import type {
  RivenAppliedLoadoutEntry,
  RivenBaseStats,
  RivenClass,
  RivenCustomBuffs,
  RivenData,
  RivenFactionKey,
  RivenLoadoutDef,
  RivenLoadoutSelection,
  RivenMetricId,
  RivenModifierValues,
  RivenStatDef,
  RivenWarning,
  RivenWeaponDef,
  RivenEffectiveStats,
} from './types'
import { RivenEngineError, type RivenIndex, getRivenIndex } from './engine'

export interface ModifierSet {
  damagePct: number
  multishotPct: number
  critChancePct: number
  critChanceFlat: number
  critChanceHeavyExtraPct: number
  critDamagePct: number
  fireRatePct: number
  reloadSpeedPct: number
  magazinePct: number
  statusChancePct: number
  ipsPct: { impact: number; puncture: number; slash: number }
  elementPct: Record<string, number>
  factionPct: Partial<Record<RivenFactionKey, number>>
  meleeRangeFlat: number
}

export function emptyModifiers(): ModifierSet {
  return {
    damagePct: 0,
    multishotPct: 0,
    critChancePct: 0,
    critChanceFlat: 0,
    critChanceHeavyExtraPct: 0,
    critDamagePct: 0,
    fireRatePct: 0,
    reloadSpeedPct: 0,
    magazinePct: 0,
    statusChancePct: 0,
    ipsPct: { impact: 0, puncture: 0, slash: 0 },
    elementPct: {},
    factionPct: {},
    meleeRangeFlat: 0,
  }
}

export function cloneModifiers(source: ModifierSet): ModifierSet {
  return {
    ...source,
    ipsPct: { ...source.ipsPct },
    elementPct: { ...source.elementPct },
    factionPct: { ...source.factionPct },
  }
}

export function addModifiers(target: ModifierSet, source: ModifierSet, multiplier = 1): void {
  target.damagePct += source.damagePct * multiplier
  target.multishotPct += source.multishotPct * multiplier
  target.critChancePct += source.critChancePct * multiplier
  target.critChanceFlat += source.critChanceFlat * multiplier
  target.critChanceHeavyExtraPct += source.critChanceHeavyExtraPct * multiplier
  target.critDamagePct += source.critDamagePct * multiplier
  target.fireRatePct += source.fireRatePct * multiplier
  target.reloadSpeedPct += source.reloadSpeedPct * multiplier
  target.magazinePct += source.magazinePct * multiplier
  target.statusChancePct += source.statusChancePct * multiplier
  target.meleeRangeFlat += source.meleeRangeFlat * multiplier
  target.ipsPct.impact += source.ipsPct.impact * multiplier
  target.ipsPct.puncture += source.ipsPct.puncture * multiplier
  target.ipsPct.slash += source.ipsPct.slash * multiplier
  for (const [key, value] of Object.entries(source.elementPct)) {
    target.elementPct[key] = (target.elementPct[key] ?? 0) + value * multiplier
  }
  for (const [key, value] of Object.entries(source.factionPct)) {
    if (value === undefined) continue
    const factionKey = key as RivenFactionKey
    target.factionPct[factionKey] = (target.factionPct[factionKey] ?? 0) + value * multiplier
  }
}

function addNumberField(target: ModifierSet, values: RivenModifierValues, key: keyof RivenModifierValues, multiplier: number) {
  const value = values[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) return
  switch (key) {
    case 'damagePct':
      target.damagePct += value * multiplier
      break
    case 'multishotPct':
      target.multishotPct += value * multiplier
      break
    case 'critChancePct':
      target.critChancePct += value * multiplier
      break
    case 'critChanceFlat':
      target.critChanceFlat += value * multiplier
      break
    case 'critChanceHeavyExtraPct':
      target.critChanceHeavyExtraPct += value * multiplier
      break
    case 'critDamagePct':
      target.critDamagePct += value * multiplier
      break
    case 'fireRatePct':
      target.fireRatePct += value * multiplier
      break
    case 'bowExtraFireRatePct':
      break
    case 'reloadSpeedPct':
      target.reloadSpeedPct += value * multiplier
      break
    case 'magazinePct':
      target.magazinePct += value * multiplier
      break
    case 'statusChancePct':
      target.statusChancePct += value * multiplier
      break
    case 'impactPct':
      target.ipsPct.impact += value * multiplier
      break
    case 'puncturePct':
      target.ipsPct.puncture += value * multiplier
      break
    case 'slashPct':
      target.ipsPct.slash += value * multiplier
      break
    default:
      break
  }
}

export function addModifierValues(
  target: ModifierSet,
  values: RivenModifierValues | undefined,
  opts: { multiplier?: number; isBow?: boolean } = {},
): void {
  if (!values) return
  const multiplier = opts.multiplier ?? 1
  const numberKeys: (keyof RivenModifierValues)[] = [
    'damagePct',
    'multishotPct',
    'critChancePct',
    'critChanceFlat',
    'critChanceHeavyExtraPct',
    'critDamagePct',
    'fireRatePct',
    'reloadSpeedPct',
    'magazinePct',
    'statusChancePct',
    'impactPct',
    'puncturePct',
    'slashPct',
  ]
  for (const key of numberKeys) addNumberField(target, values, key, multiplier)
  if (opts.isBow && typeof values.bowExtraFireRatePct === 'number' && Number.isFinite(values.bowExtraFireRatePct)) {
    target.fireRatePct += values.bowExtraFireRatePct * multiplier
  }
  if (values.elementPct) {
    for (const [key, value] of Object.entries(values.elementPct)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      target.elementPct[key] = (target.elementPct[key] ?? 0) + value * multiplier
    }
  }
  if (values.factionPct) {
    for (const [key, value] of Object.entries(values.factionPct)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      const factionKey = key as RivenFactionKey
      target.factionPct[factionKey] = (target.factionPct[factionKey] ?? 0) + value * multiplier
    }
  }
}

export const ELEMENT_STAT_IDS = new Set([
  'cold',
  'electricity',
  'heat',
  'toxin',
  'blast',
  'corrosive',
  'gas',
  'magnetic',
  'radiation',
  'viral',
])

export const IPS_STAT_IDS = new Set(['impact', 'puncture', 'slash'])

export const FACTION_STAT_IDS = new Set(['corpus', 'grineer', 'infested', 'orokin', 'scaldra', 'techrot'])

export const DIRECT_STAT_IDS = new Set([
  'damage',
  'multishot',
  'critChance',
  'critDamage',
  'fireRate',
  'reloadSpeed',
  'magazine',
  ...IPS_STAT_IDS,
  ...ELEMENT_STAT_IDS,
  ...FACTION_STAT_IDS,
])

export function isDirectMetricStat(statId: string): boolean {
  return DIRECT_STAT_IDS.has(statId)
}

/**
 * Applies a riven stat's displayed value (already signed) to a modifier set.
 * Returns whether the stat affects any effective or direct-damage value.
 */
export function applyRivenStatValue(
  target: ModifierSet,
  stat: RivenStatDef,
  displayValue: number,
  weapon: Pick<RivenWeaponDef, 'rivenClass' | 'isBow'>,
): boolean {
  if (!Number.isFinite(displayValue)) return false
  const pct = stat.unit === 'mult' ? (displayValue - 1) * 100 : displayValue
  const cls = weapon.rivenClass
  switch (stat.id) {
    case 'damage':
      target.damagePct += pct
      return true
    case 'multishot':
      target.multishotPct += pct
      return true
    case 'critChance':
      target.critChancePct += pct
      if (cls === 'melee') target.critChanceHeavyExtraPct += pct
      return true
    case 'critDamage':
      target.critDamagePct += pct
      return true
    case 'fireRate':
      target.fireRatePct += pct * (weapon.isBow ? 2 : 1)
      return true
    case 'reloadSpeed':
      target.reloadSpeedPct += pct
      return true
    case 'magazine':
      target.magazinePct += pct
      return true
    case 'statusChance':
      target.statusChancePct += pct
      return true
    case 'range':
      target.meleeRangeFlat += displayValue
      return true
    default:
      if (IPS_STAT_IDS.has(stat.id)) {
        if (stat.id === 'impact') target.ipsPct.impact += pct
        else if (stat.id === 'puncture') target.ipsPct.puncture += pct
        else target.ipsPct.slash += pct
        return true
      }
      if (ELEMENT_STAT_IDS.has(stat.id)) {
        target.elementPct[stat.id] = (target.elementPct[stat.id] ?? 0) + pct
        return true
      }
      if (FACTION_STAT_IDS.has(stat.id)) {
        const key = stat.id as RivenFactionKey
        target.factionPct[key] = (target.factionPct[key] ?? 0) + pct
        return true
      }
      return false
  }
}

export function hasNonZeroCustomBuffs(buffs: RivenCustomBuffs | undefined): boolean {
  if (!buffs) return false
  return Object.values(buffs).some((value) => typeof value === 'number' && Number.isFinite(value) && value !== 0)
}

export interface ResolvedLoadout {
  mods: ModifierSet
  applied: RivenAppliedLoadoutEntry[]
  warnings: RivenWarning[]
}

function loadoutDefMap(data: RivenData): Map<string, RivenLoadoutDef> {
  const map = new Map<string, RivenLoadoutDef>()
  for (const def of data.loadout?.mods ?? []) map.set(def.id, def)
  for (const def of data.loadout?.arcanes ?? []) map.set(def.id, def)
  return map
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return max
  return Math.min(max, Math.max(min, Math.trunc(value)))
}

export function resolveLoadout(
  data: RivenData,
  weapon: Pick<RivenWeaponDef, 'id' | 'rivenClass' | 'isBow'>,
  selections: RivenLoadoutSelection[] | undefined,
  customBuffs: RivenCustomBuffs | undefined,
): ResolvedLoadout {
  const mods = emptyModifiers()
  const applied: RivenAppliedLoadoutEntry[] = []
  const warnings: RivenWarning[] = []
  const defs = loadoutDefMap(data)
  for (const selection of selections ?? []) {
    const id = selection.id.trim()
    if (!id) continue
    const def = defs.get(id)
    if (!def) throw new RivenEngineError('INVALID_LOADOUT', `Unknown riven loadout option "${id}".`)
    if (!def.classes.includes(weapon.rivenClass)) {
      warnings.push({ code: 'loadout-not-applicable', loadoutId: def.id })
      continue
    }
    const rank = clampInt(selection.rank ?? def.maxRank, 0, def.maxRank)
    const stacks = clampInt(selection.stacks ?? def.defaultStacks, 0, Math.max(1, def.maxStacks))
    const rankEffect = def.ranks[rank] ?? def.ranks[def.ranks.length - 1] ?? {}
    addModifierValues(mods, rankEffect.apply, { isBow: weapon.isBow })
    if (rankEffect.perStack && stacks > 0) {
      addModifierValues(mods, rankEffect.perStack, { multiplier: stacks, isBow: weapon.isBow })
    }
    applied.push({ id: def.id, kind: def.kind, rank, stacks })
  }
  if (customBuffs) {
    const customValues: RivenModifierValues = {
      damagePct: customBuffs.damagePct,
      multishotPct: customBuffs.multishotPct,
      critChancePct: customBuffs.critChancePct,
      critChanceFlat: customBuffs.critChanceFlat,
      critDamagePct: customBuffs.critDamagePct,
      fireRatePct: customBuffs.fireRatePct,
      reloadSpeedPct: customBuffs.reloadSpeedPct,
      magazinePct: customBuffs.magazinePct,
      statusChancePct: customBuffs.statusChancePct,
      elementPct:
        typeof customBuffs.elementPct === 'number' && customBuffs.elementPct !== 0
          ? { custom: customBuffs.elementPct }
          : undefined,
    }
    addModifierValues(mods, customValues)
  }
  return { mods, applied, warnings }
}

export function computeEffectiveStats(
  base: RivenBaseStats,
  weapon: Pick<RivenWeaponDef, 'rivenClass'>,
  mods: ModifierSet,
  opts: { faction?: RivenFactionKey | null; applyFaction?: boolean } = {},
): RivenEffectiveStats {
  const isMelee = weapon.rivenClass === 'melee'
  let baseTotal = 0
  let ipsBonus = 0
  for (const [type, amount] of base.damage) {
    if (!Number.isFinite(amount) || amount <= 0) continue
    baseTotal += amount
    if (type === 'impact') ipsBonus += amount * (mods.ipsPct.impact / 100)
    else if (type === 'puncture') ipsBonus += amount * (mods.ipsPct.puncture / 100)
    else if (type === 'slash') ipsBonus += amount * (mods.ipsPct.slash / 100)
  }
  const damageMult = Math.max(0, 1 + mods.damagePct / 100)
  let elementTotalPct = 0
  for (const value of Object.values(mods.elementPct)) {
    if (Number.isFinite(value)) elementTotalPct += value
  }
  const factionPct =
    opts.applyFaction && opts.faction ? (mods.factionPct[opts.faction] ?? 0) : 0
  const factionMultiplier = Math.max(0, 1 + factionPct / 100)
  const damagePerProjectile = Math.max(
    0,
    damageMult * (baseTotal * (1 + elementTotalPct / 100) + ipsBonus) * factionMultiplier,
  )

  const critChance = Math.max(
    0,
    base.criticalChance * (1 + mods.critChancePct / 100) + mods.critChanceFlat / 100,
  )
  const critMultiplier = Math.max(0, base.criticalMultiplier * (1 + mods.critDamagePct / 100))
  const critExpectedMultiplier = Math.max(0, 1 + critChance * (critMultiplier - 1))

  const statusChance = Math.max(0, base.statusChance * (1 + mods.statusChancePct / 100))
  const multishot = isMelee
    ? 1
    : Math.max(0, (base.multishot > 0 ? base.multishot : 1) * (1 + mods.multishotPct / 100))
  const fireRate = Math.max(0, base.fireRate * (1 + mods.fireRatePct / 100))

  let magazineSize: number | null = null
  if (base.magazineSize !== null && base.magazineSize > 0) {
    magazineSize = Math.max(1, Math.round(base.magazineSize * (1 + mods.magazinePct / 100)))
  }
  let reloadTime: number | null = null
  if (base.reloadTime !== null && base.reloadTime >= 0) {
    reloadTime = base.reloadTime / Math.max(0.05, 1 + mods.reloadSpeedPct / 100)
  }

  if (isMelee) {
    const lightHit = damagePerProjectile * critExpectedMultiplier
    const burstDps = fireRate > 0 ? lightHit * fireRate : null
    let heavyCritChance: number | null = null
    let heavyCritExpectedMultiplier: number | null = null
    let heavyHitDamage: number | null = null
    if (base.heavyAttackDamage !== undefined && base.heavyAttackDamage !== null && base.heavyAttackDamage > 0) {
      heavyCritChance = Math.max(
        0,
        base.criticalChance *
          (1 + (mods.critChancePct + mods.critChanceHeavyExtraPct) / 100) +
          mods.critChanceFlat / 100,
      )
      heavyCritExpectedMultiplier = Math.max(0, 1 + heavyCritChance * (critMultiplier - 1))
      const ipsFactor = baseTotal > 0 ? (baseTotal + ipsBonus) / baseTotal : 1
      const heavyRaw =
        base.heavyAttackDamage *
        damageMult *
        ipsFactor *
        (1 + elementTotalPct / 100) *
        factionMultiplier
      heavyHitDamage = Math.max(0, heavyRaw * heavyCritExpectedMultiplier)
    }
    return {
      damagePerProjectile,
      critChance,
      critMultiplier,
      critExpectedMultiplier,
      heavyCritChance,
      heavyCritExpectedMultiplier,
      statusChance,
      multishot,
      fireRate,
      magazineSize: null,
      reloadTime: null,
      damagePerShot: lightHit,
      burstDps,
      sustainedDps: null,
      heavyHitDamage,
      meleeRange:
        base.range !== undefined && base.range !== null
          ? Math.max(0, base.range + mods.meleeRangeFlat)
          : null,
      factionMultiplier,
    }
  }

  const damagePerShot = damagePerProjectile * critExpectedMultiplier * multishot
  const burstDps = fireRate > 0 ? damagePerShot * fireRate : null
  let sustainedDps: number | null = null
  if (burstDps !== null && magazineSize !== null && fireRate > 0) {
    const reload = reloadTime ?? 0
    sustainedDps = (damagePerShot * magazineSize) / (magazineSize / fireRate + reload)
  }
  return {
    damagePerProjectile,
    critChance,
    critMultiplier,
    critExpectedMultiplier,
    heavyCritChance: null,
    heavyCritExpectedMultiplier: null,
    statusChance,
    multishot,
    fireRate,
    magazineSize,
    reloadTime,
    damagePerShot,
    burstDps,
    sustainedDps,
    heavyHitDamage: null,
    meleeRange: null,
    factionMultiplier,
  }
}

export const GUN_METRIC_IDS: RivenMetricId[] = ['single', 'burst', 'sustained']
export const MELEE_METRIC_IDS: RivenMetricId[] = ['lightHit', 'lightDps', 'heavyHit']

export function metricValue(effective: RivenEffectiveStats, id: RivenMetricId): number | null {
  switch (id) {
    case 'single':
    case 'lightHit':
      return effective.damagePerShot
    case 'burst':
    case 'lightDps':
      return effective.burstDps
    case 'sustained':
      return effective.sustainedDps
    case 'heavyHit':
      return effective.heavyHitDamage
    default:
      return null
  }
}

export function buildMetricBands(
  kind: 'gun' | 'melee',
  baselineEff: RivenEffectiveStats,
  currentEff: RivenEffectiveStats,
  endpointEffs: RivenEffectiveStats[],
) {
  const ids = kind === 'melee' ? MELEE_METRIC_IDS : GUN_METRIC_IDS
  const bands = []
  for (const id of ids) {
    const baseline = metricValue(baselineEff, id)
    const current = metricValue(currentEff, id)
    if (baseline === null || current === null) continue
    const endpoints: number[] = []
    for (const eff of endpointEffs) {
      const value = metricValue(eff, id)
      if (value !== null) endpoints.push(value)
    }
    const all = endpoints.length ? [...endpoints, current] : [current]
    const min = Math.min(...all)
    const max = Math.max(...all)
    const upliftPct = baseline > 0 ? ((current - baseline) / baseline) * 100 : current > 0 ? 100 : 0
    const positionPct =
      max > min ? Math.min(100, Math.max(0, ((current - min) / (max - min)) * 100)) : 100
    bands.push({ id, baseline, current, min, max, upliftPct, positionPct })
  }
  return bands
}

export interface RivenEndpointEntry {
  stat: RivenStatDef
  endpoints: number[]
}

export function enumerateRivenEndpointModifiers(
  entries: RivenEndpointEntry[],
  weapon: Pick<RivenWeaponDef, 'rivenClass' | 'isBow'>,
): ModifierSet[] {
  let combos: ModifierSet[] = [emptyModifiers()]
  for (const entry of entries) {
    const next: ModifierSet[] = []
    for (const base of combos) {
      for (const value of entry.endpoints) {
        const copy = cloneModifiers(base)
        applyRivenStatValue(copy, entry.stat, value, weapon)
        next.push(copy)
      }
    }
    combos = next
  }
  return combos
}

export function rivenIndexOf(data: RivenData): RivenIndex {
  return getRivenIndex(data)
}
