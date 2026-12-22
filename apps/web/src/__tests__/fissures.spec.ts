import { describe, expect, it } from 'vitest'
import type { Fissure, FissurePrediction } from '@/api/fissures'
import {
  FISSURE_CRITICAL_MS,
  FISSURE_SOON_MS,
  countFissuresByEra,
  fissureUrgency,
  groupFissuresByKind,
  isFissureEra,
  predictionIsActive,
  selectActiveFissures,
  selectActivePredictions,
} from '@/lib/fissures'

function makeFissure(overrides: Partial<Fissure>): Fissure {
  return {
    id: 'f-1',
    kind: 'normal',
    tierKey: 'VoidT1',
    tier: 'Lith',
    era: 'lith',
    nodeKey: 'SolNode1',
    node: 'Node 1',
    missionTypeKey: 'MT_SURVIVAL',
    missionType: 'Survival',
    factionKey: 'FC_GRINEER',
    faction: 'Grineer',
    activation: '2026-12-22T12:00:00.000Z',
    expiry: '2026-12-22T13:00:00.000Z',
    ...overrides,
  }
}

function makePrediction(overrides: Partial<FissurePrediction>): FissurePrediction {
  return {
    ...makeFissure({ id: 'p-1' }),
    confidence: 0.6,
    note: null,
    ...overrides,
  }
}

describe('fissure helpers', () => {
  it('validates fissure eras', () => {
    expect(isFissureEra('lith')).toBe(true)
    expect(isFissureEra('omnia')).toBe(true)
    expect(isFissureEra('vanguard')).toBe(false)
    expect(isFissureEra(undefined)).toBe(false)
  })

  it('classifies urgency by remaining time', () => {
    expect(fissureUrgency(null)).toBe('normal')
    expect(fissureUrgency(0)).toBe('ended')
    expect(fissureUrgency(FISSURE_CRITICAL_MS)).toBe('critical')
    expect(fissureUrgency(FISSURE_CRITICAL_MS + 1)).toBe('soon')
    expect(fissureUrgency(FISSURE_SOON_MS)).toBe('soon')
    expect(fissureUrgency(FISSURE_SOON_MS + 1)).toBe('normal')
  })

  it('filters expired fissures and selected era, then sorts by era, expiry and node', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z')
    const fissures = [
      makeFissure({ id: 'axi', era: 'axi', expiry: '2026-12-22T12:30:00.000Z' }),
      makeFissure({ id: 'lith-late', era: 'lith', expiry: '2026-12-22T12:50:00.000Z' }),
      makeFissure({ id: 'lith-early', era: 'lith', expiry: '2026-12-22T12:10:00.000Z' }),
      makeFissure({ id: 'expired', era: 'lith', expiry: '2026-12-22T11:59:59.000Z' }),
      makeFissure({ id: 'omnia', era: 'omnia', expiry: '2026-12-22T12:05:00.000Z' }),
    ]

    expect(selectActiveFissures(fissures, now).map((item) => item.id)).toEqual([
      'lith-early',
      'lith-late',
      'axi',
      'omnia',
    ])
    expect(selectActiveFissures(fissures, now, 'lith').map((item) => item.id)).toEqual([
      'lith-early',
      'lith-late',
    ])
  })

  it('groups fissures by kind in fixed order', () => {
    const fissures = [
      makeFissure({ id: 'storm', kind: 'voidStorm' }),
      makeFissure({ id: 'steel', kind: 'steelPath' }),
      makeFissure({ id: 'normal', kind: 'normal' }),
    ]
    const groups = groupFissuresByKind(fissures)
    expect(groups.map((group) => group.kind)).toEqual(['normal', 'steelPath', 'voidStorm'])
    expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
      ['normal'],
      ['steel'],
      ['storm'],
    ])
  })

  it('counts fissures by era including all', () => {
    const counts = countFissuresByEra([
      makeFissure({ id: '1', era: 'lith' }),
      makeFissure({ id: '2', era: 'lith' }),
      makeFissure({ id: '3', era: 'axi' }),
      makeFissure({ id: '4', era: null }),
    ])
    expect(counts.all).toBe(4)
    expect(counts.lith).toBe(2)
    expect(counts.axi).toBe(1)
    expect(counts.omnia).toBe(0)
  })

  it('filters and sorts predictions, and reports active status', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z')
    const predictions = [
      makePrediction({
        id: 'later',
        activation: '2026-12-22T12:30:00.000Z',
        expiry: '2026-12-22T13:00:00.000Z',
      }),
      makePrediction({
        id: 'active',
        activation: '2026-12-22T11:30:00.000Z',
        expiry: '2026-12-22T12:30:00.000Z',
      }),
      makePrediction({
        id: 'expired',
        activation: '2026-12-22T11:00:00.000Z',
        expiry: '2026-12-22T12:00:00.000Z',
      }),
    ]

    expect(selectActivePredictions(predictions, now).map((item) => item.id)).toEqual([
      'active',
      'later',
    ])
    expect(predictionIsActive(predictions[0]!, now)).toBe(false)
    expect(predictionIsActive(predictions[1]!, now)).toBe(true)
    expect(predictionIsActive(predictions[2]!, now)).toBe(false)
  })
})
