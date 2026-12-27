/**
 * Public API contract types for the `riven` module.
 * Generated from wfnexus-server/src/public-api/riven.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

export type RivenClass = 'rifle' | 'shotgun' | 'pistol' | 'archgun' | 'melee'

export type RivenUnit = 'pct' | 'pctNeg' | 'mult' | 'sec' | 'm' | 'flat'

export type RivenPolarity = 'both' | 'posOnly' | 'negOnly'

export type RivenShapeKey = '++' | '++-' | '+++' | '+++-'

export type RivenSign = '+' | '-'

export type RivenQuirk = 'heavyAttack' | 'bow'

export type RivenEligibility = 'ok' | 'uncertain' | 'vintage'

export type RivenWeaponCategory = 'primary' | 'secondary' | 'melee' | 'archgun' | 'companion'

export type RivenStatSection =
  | 'damage'
  | 'faction'
  | 'other'
  | 'spliced'
  | 'splicedElement'
  | 'splicedFaction'

export type RivenFactionKey = 'grineer' | 'corpus' | 'infested' | 'orokin' | 'scaldra' | 'techrot'

export type RivenCurseScoring = 'mild' | 'size'

export type RivenGrade = 'S' | 'A' | 'B' | 'C' | 'F'

export interface RivenMeta {
  schemaVersion: 2
  realm: 'global' | 'cn'
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface RivenShape {
  key: RivenShapeKey
  positives: number
  negatives: number
  bonus: number
  malus: number | null
}

export interface RivenStat {
  id: string
  name: string
  meleeName: string | null
  prefix: string | null
  suffix: string | null
  unit: RivenUnit
  polarity: RivenPolarity
  meleePolarity: RivenPolarity | null
  spliced: boolean
  from: string[][]
  classes: RivenClass[]
  coeff: Partial<Record<RivenClass, number>>
  sectionKey: RivenStatSection
}

export interface RivenBaseStats {
  damage: [string, number][]
  criticalChance: number
  criticalMultiplier: number
  statusChance: number
  multishot: number
  fireRate: number
  magazineSize: number | null
  reloadTime: number | null
  heavyAttackDamage?: number | null
  range?: number | null
  weaponType?: string | null
  trigger?: string | null
}

export interface RivenWeapon {
  id: string
  name: string
  nameEn: string
  category: RivenWeaponCategory
  rivenClass: RivenClass
  isBow: boolean
  ips: string
  imageUrl: string | null
  baseStats: RivenBaseStats | null
  scoreSupported: boolean
  scoreUnsupportedReason: string | null
}

export interface RivenModifierValues {
  damagePct?: number
  multishotPct?: number
  critChancePct?: number
  critChanceFlat?: number
  critChanceHeavyExtraPct?: number
  critDamagePct?: number
  fireRatePct?: number
  bowExtraFireRatePct?: number
  reloadSpeedPct?: number
  magazinePct?: number
  statusChancePct?: number
  impactPct?: number
  puncturePct?: number
  slashPct?: number
  elementPct?: Record<string, number>
  factionPct?: Partial<Record<RivenFactionKey, number>>
}

export interface RivenLoadoutRankEffect {
  apply?: RivenModifierValues
  perStack?: RivenModifierValues
}

export interface RivenLoadoutDef {
  id: string
  kind: 'mod' | 'arcane'
  name: string
  classes: RivenClass[]
  maxRank: number
  ranks: RivenLoadoutRankEffect[]
  maxStacks: number
  defaultStacks: number
  conditionKey?: string | null
}

export interface RivenLoadoutDto {
  mods: RivenLoadoutDef[]
  arcanes: RivenLoadoutDef[]
}

export interface RivenQualityGradeRule {
  min: number
  grade: RivenGrade
}

export interface RivenRules {
  qualityGradeThresholds: RivenQualityGradeRule[]
  curseScoringDefault: RivenCurseScoring
}

export interface RivenOptionsDto {
  meta: RivenMeta
  disposition: number
  maxRank: number
  classes: RivenClass[]
  shapes: RivenShape[]
  stats: RivenStat[]
  weapons: RivenWeapon[]
  loadout: RivenLoadoutDto
  rules: RivenRules
}

export interface RivenRangeValue {
  from: number
  to: number
  fromText: string
  toText: string
}

export interface RivenStatRange {
  statId: string
  sign: RivenSign
  range: RivenRangeValue
  quirks: RivenQuirk[]
  eligibility: RivenEligibility
}

export interface RivenTableRow {
  statId: string
  positive: RivenRangeValue | null
  negative: RivenRangeValue | null
  eligibility: RivenEligibility
}

export interface RivenRangeDto {
  meta: RivenMeta
  weapon: RivenWeapon
  shape: RivenShape
  rank: number
  positives: RivenStatRange[]
  negative: RivenStatRange | null
  table: RivenTableRow[]
}

export interface RivenRangeParams {
  weapon: string
  shape: RivenShapeKey
  rank: number
  pos: string[]
  neg: string | null
}

export interface RivenLoadoutSelection {
  id: string
  rank?: number
  stacks?: number
}

export interface RivenCustomBuffs {
  damagePct?: number
  multishotPct?: number
  critChancePct?: number
  critChanceFlat?: number
  critDamagePct?: number
  fireRatePct?: number
  reloadSpeedPct?: number
  magazinePct?: number
  statusChancePct?: number
  elementPct?: number
}

export interface RivenAnalyzeParams {
  weapon: string
  shape: RivenShapeKey
  rank: number
  pos: string[]
  neg: string | null
  values?: Record<string, number>
  loadout?: RivenLoadoutSelection[]
  customBuffs?: RivenCustomBuffs
  faction?: RivenFactionKey | null
  curseScoring?: RivenCurseScoring
}

export interface RivenRangeInfo {
  from: number
  to: number
  lo: number
  hi: number
  fromText: string
  toText: string
  loText: string
  hiText: string
}

export interface RivenAnalyzedStat {
  statId: string
  name: string
  sign: RivenSign
  range: RivenRangeInfo
  value: number
  valueText: string
  valueSource: 'input' | 'clamped' | 'default'
  u: number
  rollPct: number
  qualityPct: number
  grade: RivenGrade
  quirks: RivenQuirk[]
  eligibility: RivenEligibility
  notModeled: boolean
}

export type RivenMetricId = 'single' | 'burst' | 'sustained' | 'lightHit' | 'lightDps' | 'heavyHit'

export interface RivenMetricBand {
  id: RivenMetricId
  baseline: number
  current: number
  min: number
  max: number
  upliftPct: number
  positionPct: number
}

export interface RivenEffectiveStats {
  damagePerProjectile: number
  critChance: number
  critMultiplier: number
  critExpectedMultiplier: number
  heavyCritChance: number | null
  heavyCritExpectedMultiplier: number | null
  statusChance: number
  multishot: number
  fireRate: number
  magazineSize: number | null
  reloadTime: number | null
  damagePerShot: number
  burstDps: number | null
  sustainedDps: number | null
  heavyHitDamage: number | null
  meleeRange: number | null
  factionMultiplier: number
}

export interface RivenAppliedLoadoutEntry {
  id: string
  kind: 'mod' | 'arcane'
  rank: number
  stacks: number
}

export interface RivenMetricsResult {
  supported: boolean
  unsupportedReason: string | null
  kind: 'gun' | 'melee'
  bare: RivenMetricBand[]
  loadout?: RivenMetricBand[]
}

export interface RivenEffectiveComparison {
  base: RivenEffectiveStats | null
  current: RivenEffectiveStats | null
  loadoutBase?: RivenEffectiveStats | null
  loadoutCurrent?: RivenEffectiveStats | null
}

export interface RivenWarning {
  code: string
  statId?: string
  loadoutId?: string
}

export interface RivenQualitySummary {
  overallPct: number | null
  overallGrade: RivenGrade | null
  curseScoring: RivenCurseScoring
}

export interface RivenAnalyzeDto {
  meta: RivenMeta
  weapon: RivenWeapon
  shape: RivenShape
  rank: number
  positives: RivenAnalyzedStat[]
  negative: RivenAnalyzedStat | null
  quality: RivenQualitySummary
  metrics: RivenMetricsResult
  effective: RivenEffectiveComparison
  loadoutApplied: RivenAppliedLoadoutEntry[]
  notModeledStats: string[]
  warnings: RivenWarning[]
}
