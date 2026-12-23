import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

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

export interface RivenMeta {
  schemaVersion: 1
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
  sectionKey: RivenStatSection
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
}

export interface RivenOptionsDto {
  meta: RivenMeta
  disposition: number
  maxRank: number
  classes: RivenClass[]
  shapes: RivenShape[]
  stats: RivenStat[]
  weapons: RivenWeapon[]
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

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchRivenOptions(lang: WorldStateLang): Promise<RivenOptionsDto> {
  const response = await http.get<RivenOptionsDto>('/api/v1/riven/options', {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchRivenRange(
  lang: WorldStateLang,
  params: RivenRangeParams,
): Promise<RivenRangeDto> {
  const query: Record<string, string> = {
    ...baseParams(lang),
    weapon: params.weapon,
    shape: params.shape,
    rank: String(params.rank),
  }
  if (params.pos.length) query.pos = params.pos.join(',')
  if (params.neg) query.neg = params.neg
  const response = await http.get<RivenRangeDto>('/api/v1/riven/range', {
    params: query,
  })
  return response.data
}
