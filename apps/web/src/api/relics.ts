import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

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

export async function fetchRelics(
  lang: WorldStateLang,
  filters: RelicsListParams = {},
): Promise<RelicsListDto> {
  const params: Record<string, string> = { realm: getActiveRealm(), lang }
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.era && filters.era !== 'all') params.era = filters.era
  if (filters.vaulted && filters.vaulted !== 'all') params.vaulted = filters.vaulted
  const response = await http.get<RelicsListDto>('/api/v1/relics', { params })
  return response.data
}

export async function fetchRelicDetail(lang: WorldStateLang, id: string): Promise<RelicDetailDto> {
  const response = await http.get<RelicDetailDto>(`/api/v1/relics/${encodeURIComponent(id)}`, {
    params: { realm: getActiveRealm(), lang },
  })
  return response.data
}
