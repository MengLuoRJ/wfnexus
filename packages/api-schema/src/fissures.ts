/**
 * Public API contract types for the `fissures` module.
 * Generated from wfnexus-server/src/public-api/fissures.ts — do not edit by hand.
 */

import type { WorldStateLang, WorldStateMeta } from './worldstate'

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
