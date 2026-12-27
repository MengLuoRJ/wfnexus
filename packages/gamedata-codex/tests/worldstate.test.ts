import { describe, expect, it } from 'vitest'
import { validateWorldstateHelpers } from '../src/validate.js'
import type { WorldstateHelpersSnapshot } from '../src/types.js'

function fixture(): WorldstateHelpersSnapshot {
  return {
    schemaVersion: 2,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-27T00:00:00.000Z',
    sources: [],
    nodeLevels: { SolNode1: [27, 29] },
    nodeNames: { source: 'test', cnByKey: {}, cnByEnglish: {}, globalByEnglish: { alator: '暗猎区' } },
    hubs: { generated: { cetus: {} } },
    marketZh: { '/Lotus/Test': '测试' },
    rewards: {
      sortie: [{ item: 'Forma', zh: 'Forma', cn: 'Forma', rarity: 'Rare', chance: 2.5 }],
      archonShards: { amar: { en: "Archon Amar's Shard", zh: '测试' } },
      bounties: { cetus: { '5-15': { rotations: { A: [] } } } },
    },
    schedules: {
      arbitration: {
        sourceUrl: 'https://example.test/arbys.txt',
        sha256: 'abc',
        entries: [{ startSeconds: 1727884800, nodeKey: 'SolNode1' }],
      },
      incursions: {
        sourceUrl: 'https://example.test/incursions.txt',
        sha256: 'def',
        entries: [{ startSeconds: 1736726400, nodes: ['SolNode27'] }],
      },
    },
  }
}

describe('worldstate helpers validation', () => {
  it('accepts valid helper data', () => {
    expect(validateWorldstateHelpers(fixture())).toEqual([])
  })

  it('reports invalid node levels and schedule entries', () => {
    const bad = fixture()
    bad.nodeLevels = { SolNode1: [1] as never }
    bad.schedules.arbitration.entries[0]!.nodeKey = ''
    const errors = validateWorldstateHelpers(bad)
    expect(errors.some((error) => error.includes('nodeLevels invalid'))).toBe(true)
    expect(errors.some((error) => error.includes('arbitration schedule entry'))).toBe(true)
  })
})
