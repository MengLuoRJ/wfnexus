import type { Fissure, FissureEra, FissureKind, FissurePrediction } from '@/api/fissures'

export const FISSURE_KINDS: FissureKind[] = ['normal', 'steelPath', 'voidStorm']
export const FISSURE_ERAS: FissureEra[] = ['lith', 'meso', 'neo', 'axi', 'requiem', 'omnia']

export const FISSURE_ERA_ORDER: Record<FissureEra, number> = {
  lith: 0,
  meso: 1,
  neo: 2,
  axi: 3,
  requiem: 4,
  omnia: 5,
}

export const FISSURE_SOON_MS = 15 * 60_000
export const FISSURE_CRITICAL_MS = 5 * 60_000

export type FissureUrgency = 'normal' | 'soon' | 'critical' | 'ended'

export function isFissureEra(value: unknown): value is FissureEra {
  return typeof value === 'string' && value in FISSURE_ERA_ORDER
}

export function fissureUrgency(remaining: number | null): FissureUrgency {
  if (remaining === null) return 'normal'
  if (remaining <= 0) return 'ended'
  if (remaining <= FISSURE_CRITICAL_MS) return 'critical'
  if (remaining <= FISSURE_SOON_MS) return 'soon'
  return 'normal'
}

export function selectActiveFissures(
  fissures: Fissure[],
  nowMs: number,
  era: FissureEra | 'all' = 'all',
): Fissure[] {
  return fissures
    .filter((fissure) => Date.parse(fissure.expiry) > nowMs)
    .filter((fissure) => era === 'all' || fissure.era === era)
    .sort((a, b) => {
      const eraOrder =
        (a.era ? FISSURE_ERA_ORDER[a.era] : 99) - (b.era ? FISSURE_ERA_ORDER[b.era] : 99)
      if (eraOrder !== 0) return eraOrder
      const expiryOrder = Date.parse(a.expiry) - Date.parse(b.expiry)
      if (expiryOrder !== 0) return expiryOrder
      return a.nodeKey.localeCompare(b.nodeKey)
    })
}

export function groupFissuresByKind(
  fissures: Fissure[],
): { kind: FissureKind; items: Fissure[] }[] {
  return FISSURE_KINDS.map((kind) => ({
    kind,
    items: fissures.filter((fissure) => fissure.kind === kind),
  }))
}

export function countFissuresByEra(fissures: Fissure[]): Record<FissureEra | 'all', number> {
  const counts: Record<FissureEra | 'all', number> = {
    all: fissures.length,
    lith: 0,
    meso: 0,
    neo: 0,
    axi: 0,
    requiem: 0,
    omnia: 0,
  }
  for (const fissure of fissures) {
    if (fissure.era) counts[fissure.era] += 1
  }
  return counts
}

export function selectActivePredictions(
  predictions: FissurePrediction[],
  nowMs: number,
): FissurePrediction[] {
  return predictions
    .filter((prediction) => Date.parse(prediction.expiry) > nowMs)
    .sort(
      (a, b) =>
        Date.parse(a.activation) - Date.parse(b.activation) ||
        Date.parse(a.expiry) - Date.parse(b.expiry) ||
        a.nodeKey.localeCompare(b.nodeKey),
    )
}

export function predictionIsActive(prediction: FissurePrediction, nowMs: number): boolean {
  return Date.parse(prediction.activation) <= nowMs && Date.parse(prediction.expiry) > nowMs
}
