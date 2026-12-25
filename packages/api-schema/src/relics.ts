/**
 * Public API contract types for the `relics` module.
 * Generated from wfnexus-server/src/public-api/relics.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

export type RelicEra = 'lith' | 'meso' | 'neo' | 'axi' | 'requiem' | 'vanguard'

export type RelicRefinementKey = 'intact' | 'exceptional' | 'flawless' | 'radiant'

export type RelicVaultedFilter = 'all' | 'vaulted' | 'unvaulted'

export interface RelicMeta {
  schemaVersion: 1
  realm: 'global' | 'cn'
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface RelicRewardSummary {
  itemId: string
  name: string
  rarityKey: string
  rarity: string
  iconUrl: string
  ducats: number | null
}

export interface RelicSummary {
  id: string
  name: string
  era: RelicEra
  eraName: string
  vaulted: boolean
  rewards: RelicRewardSummary[]
  locationCount: number
}

export interface RelicsListDto {
  meta: RelicMeta
  filters: {
    q: string | null
    era: RelicEra | null
    vaulted: RelicVaultedFilter
  }
  total: number
  unvaultedCount: number
  items: RelicSummary[]
}

export interface RelicReward extends RelicRewardSummary {
  chances: Record<RelicRefinementKey, number>
}

export interface RelicLocation {
  location: string
  chances: number[]
}

export interface RelicRefinement {
  key: RelicRefinementKey
  name: string
}

export interface RelicDetail {
  id: string
  name: string
  era: RelicEra
  eraName: string
  vaulted: boolean
  refinements: RelicRefinement[]
  rewards: RelicReward[]
  locationCount: number
  locations: RelicLocation[]
}

export interface RelicDetailDto {
  meta: RelicMeta
  relic: RelicDetail
}

export interface RelicsListParams {
  q?: string
  era?: RelicEra | 'all'
  vaulted?: RelicVaultedFilter
}
