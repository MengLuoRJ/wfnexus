import { describe, expect, it } from 'vitest'
import {
  isCatalogDropEntry,
  normalizeDroptablePlace,
  normalizeDroptableRarity,
  normalizedDropRowKey,
  officialDropRowKey,
  officialEntryPlace,
  mergeDropSources,
} from '../src/merge/drops.js'

describe('droptables normalization', () => {
  it('normalizes official rarity labels to catalog keys', () => {
    expect(normalizeDroptableRarity('Very Common')).toBe('Common')
    expect(normalizeDroptableRarity('Ultra Rare')).toBe('Rare')
    expect(normalizeDroptableRarity('Beyond Legendary (Under Review)')).toBe('Legendary')
    expect(normalizeDroptableRarity('Uncommon')).toBe('Uncommon')
  })

  it('normalizes places and builds stable keys', () => {
    expect(normalizeDroptablePlace('Event: Mercury/Neruda (Caches)')).toBe(
      'Mercury/Neruda (Caches)',
    )
    expect(normalizeDroptablePlace('Venus/Bifrost Echo (Skirmish) Extra')).toBe(
      'Venus/Bifrost Echo (Skirmish)',
    )
    const official = {
      section: 'missionRewards',
      source: 'Mercury/Apollodorus (Survival)',
      rotation: 'Rotation A',
      item: '100 Endo',
      rarity: 'Very Common',
      chance: 50,
    }
    const wfcd = normalizedDropRowKey({
      place: 'Mercury/Apollodorus (<b>Survival</b>), Rotation A',
      item: '100 Endo',
      rarity: 'Common',
      chance: 50,
    })
    expect(officialEntryPlace(official)).toBe('Mercury/Apollodorus (Survival), Rotation A')
    expect(officialDropRowKey(official)).toBe(wfcd)
  })

  it('excludes duplicate views and relic rewards from catalog drop rows', () => {
    expect(isCatalogDropEntry({ section: 'missionRewards' })).toBe(true)
    expect(isCatalogDropEntry({ section: 'modByDrop' })).toBe(false)
    expect(isCatalogDropEntry({ section: 'blueprintByDrop' })).toBe(false)
    expect(isCatalogDropEntry({ section: 'resourceByDrop' })).toBe(false)
    expect(isCatalogDropEntry({ section: 'relicRewards' })).toBe(false)
  })
})

describe('mergeDropSources', () => {
  it('prefers official rows and keeps WFCD-only sources', () => {
    const sections = [
      {
        entries: [
          {
            section: 'missionRewards',
            source: 'Mercury/Apollodorus (Survival)',
            rotation: 'Rotation A',
            item: '100 Endo',
            rarity: 'Very Common',
            chance: 50,
          },
          {
            section: 'modByDrop',
            source: 'Tusk Thumper Bull',
            item: 'Target Acquired',
            rarity: 'Uncommon',
            chance: 12.5,
            group: 'Target Acquired',
          },
        ],
      },
    ]
    const rows = mergeDropSources(sections, [
      {
        place: 'Mercury/Apollodorus (<b>Survival</b>), Rotation A',
        item: '100 Endo',
        rarity: 'Common',
        chance: 50,
      },
      {
        place: 'Steel Meridian, General',
        item: 'Steel Essence',
        rarity: 'Common',
        chance: 100,
      },
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      place: 'Mercury/Apollodorus (Survival), Rotation A',
      rarity: 'Common',
      source: 'official',
    })
    expect(rows[1]).toMatchObject({
      place: 'Steel Meridian, General',
      item: 'Steel Essence',
      source: 'wfcd',
    })
  })
})
