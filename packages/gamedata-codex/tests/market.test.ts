import { describe, expect, it } from 'vitest'
import { validateMarketSnapshot } from '../src/validate.js'
import type { MarketSnapshot } from '../src/types.js'

function fixture(): MarketSnapshot {
  return {
    schemaVersion: 2,
    source: 'warframe.market/v2/items',
    dataVersion: '2026-12-18T08:56:57',
    dataGeneratedAt: '2026-12-27T00:00:00.000Z',
    sources: [],
    excludedTags: ['riven', 'riven_mod', 'veiled_riven'],
    items: [
      {
        id: '54e644ffe779897594fa68d2',
        slug: 'abating_link',
        gameRef: '/Lotus/Powersuits/Trinity/LinkAugmentCard',
        tags: ['mod', 'warframe', 'trinity'],
        nameEn: 'Abating Link',
        nameZh: '耗弱链接',
        iconUrl: 'https://example.test/icon.png',
        maxRank: 3,
        bulkTradable: false,
        subtypes: [],
        maxAmberStars: null,
        maxCyanStars: null,
        vaulted: false,
        ducats: null,
        libraryRef: { kind: 'mod', id: 'mod-abating-link-00000001' },
        modMeta: {
          rarityKey: 'Rare',
          typeName: 'Trinity',
          baseDrain: 6,
          fusionLimit: 3,
          compatName: 'Trinity',
          polarity: 'vazarin',
          effectZh: '示例效果',
          effectEn: 'Example effect',
        },
      },
    ],
  }
}

describe('market validation', () => {
  it('accepts a valid market snapshot', () => {
    expect(validateMarketSnapshot(fixture())).toEqual([])
  })

  it('reports duplicate slugs and invalid libraryRef', () => {
    const snapshot = fixture()
    snapshot.items.push({ ...snapshot.items[0]!, id: 'other-id' })
    snapshot.items[0]!.libraryRef = { kind: '', id: '' }
    const errors = validateMarketSnapshot(snapshot)
    expect(errors.some((error) => error.includes('duplicate market item slug'))).toBe(true)
    expect(errors.some((error) => error.includes('invalid libraryRef'))).toBe(true)
  })
})
