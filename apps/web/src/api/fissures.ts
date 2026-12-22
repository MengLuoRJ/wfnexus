import { http } from '@/api/http'
import type { WorldStateLang, WorldStateMeta } from '@/api/worldstate'

export type FissureKind = 'normal' | 'steelPath' | 'voidStorm'
export type FissureEra = 'lith' | 'meso' | 'neo' | 'axi' | 'requiem' | 'omnia'
export type FissurePredictionStatus = 'ok' | 'unconfigured' | 'unavailable' | 'invalid'

export interface Fissure {
  id: string
  kind: FissureKind
  tierKey: string
  tier: string
  era: FissureEra | null
  nodeKey: string
  node: string
  missionTypeKey: string
  missionType: string
  factionKey: string
  faction: string
  activation: string
  expiry: string
}

export interface FissurePrediction {
  id: string
  kind: FissureKind
  tierKey: string
  tier: string
  era: FissureEra | null
  nodeKey: string
  node: string
  missionTypeKey: string
  missionType: string
  factionKey: string
  faction: string
  activation: string
  expiry: string
  confidence: number | null
  note: string | null
}

export interface FissurePredictionSource {
  configured: boolean
  status: FissurePredictionStatus
  source: string | null
  updatedAt: string | null
  disclaimer: 'unofficial-prediction'
}

export interface FissuresDto {
  meta: WorldStateMeta
  fissures: Fissure[]
  predictions: FissurePrediction[]
  predictionSource: FissurePredictionSource
}

export async function fetchFissures(lang: WorldStateLang): Promise<FissuresDto> {
  const response = await http.get<FissuresDto>('/api/v1/fissures', {
    params: { realm: 'global', platform: 'pc', lang },
  })
  return response.data
}
