import { describe, expect, it } from 'vitest'
import { buildIdMap, mergeIdMaps } from '../src/merge/ids.js'

describe('id maps', () => {
  it('records official uniqueNames and legacy aliases', () => {
    const map = buildIdMap(
      [
        { id: 'relic-abc', uniqueName: '/Lotus/Types/Game/Projections/Test', legacyIds: ['lith-a1'] },
        { id: 'item-xyz', uniqueName: '/Lotus/Types/Items/Foo' },
      ],
      '2026-12-26T00:00:00.000Z',
    )
    expect(map.uniqueNameById['relic-abc']).toBe('/Lotus/Types/Game/Projections/Test')
    expect(map.legacyIdMap['lith-a1']).toBe('relic-abc')
    const merged = mergeIdMaps('now', [map, buildIdMap([{ id: 'mod-1', uniqueName: '/Lotus/Upgrades/Mods/Test', legacyIds: ['mod-1'] }], 'now')])
    expect(merged.uniqueNameById['mod-1']).toBe('/Lotus/Upgrades/Mods/Test')
    expect(merged.legacyIdMap['lith-a1']).toBe('relic-abc')
  })
})
