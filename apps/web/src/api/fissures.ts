import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang, WorldStateMeta } from '@/api/worldstate'

export type FissureKind = 'normal' | 'steelPath' | 'voidStorm'
export type FissureEra = 'lith' | 'meso' | 'neo' | 'axi' | 'requiem' | 'omnia'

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

export interface FissuresDto {
  meta: WorldStateMeta
  fissures: Fissure[]
}

export async function fetchFissures(lang: WorldStateLang): Promise<FissuresDto> {
  const response = await http.get<FissuresDto>('/api/v1/fissures', {
    params: { realm: getActiveRealm(), platform: 'pc', lang },
  })
  return response.data
}
