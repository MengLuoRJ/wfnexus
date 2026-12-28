import { describe, expect, it } from 'vitest'
import type { RelicSummary } from '@/api/relics'
import {
  cardRewards,
  formatChance,
  formatChanceList,
  hiddenRewardCount,
  isMatchedReward,
  isRelicEra,
  isRelicVaultedFilter,
  matchedRewards,
  rarityColor,
  rarityClassName,
  rarityIconUrl,
  relicEraClassName,
  relicEraIconUrl,
} from '@/lib/relics'

const relic: RelicSummary = {
  id: 'axi-a21',
  name: 'Axi A21',
  era: 'axi',
  eraName: 'Axi',
  vaulted: false,
  locationCount: 82,
  rewards: [
    {
      itemId: 'item-1',
      name: 'Boltor Prime Stock',
      rarityKey: 'Rare',
      rarity: 'Rare',
      iconUrl: '/worldstate/relics/rewards/prime-stock.webp',
      ducats: 100,
    },
    {
      itemId: 'item-2',
      name: 'Voruna Prime Chassis',
      rarityKey: 'Uncommon',
      rarity: 'Uncommon',
      iconUrl: '/worldstate/relics/rewards/prime-chassis.webp',
      ducats: 45,
    },
    {
      itemId: 'item-3',
      name: 'Forma Blueprint',
      rarityKey: 'Uncommon',
      rarity: 'Uncommon',
      iconUrl: '/worldstate/rewards/forma.webp',
      ducats: null,
    },
    {
      itemId: 'item-4',
      name: 'Cedo Prime Barrel',
      rarityKey: 'Rare',
      rarity: 'Rare',
      iconUrl: '/worldstate/relics/rewards/prime-barrel.webp',
      ducats: 45,
    },
  ],
}

describe('relic helpers', () => {
  it('validates relic eras and vaulted filters', () => {
    expect(isRelicEra('vanguard')).toBe(true)
    expect(isRelicEra('omnia')).toBe(false)
    expect(isRelicVaultedFilter('unvaulted')).toBe(true)
    expect(isRelicVaultedFilter('all')).toBe(true)
    expect(isRelicVaultedFilter('other')).toBe(false)
  })

  it('formats chances and chance lists', () => {
    expect(formatChance(9.48)).toBe('9.48%')
    expect(formatChance(0.25)).toBe('0.25%')
    expect(formatChance(12.5)).toBe('12.5%')
    expect(formatChance(33.333)).toBe('33.33%')
    expect(formatChance(Number.NaN)).toBe('0%')
    expect(formatChanceList([9.48, 0.25])).toBe('9.48% / 0.25%')
  })

  it('finds rewards matching a query case-insensitively', () => {
    expect(matchedRewards(relic, '').length).toBe(0)
    expect(matchedRewards(relic, '  forma ').map((reward) => reward.itemId)).toEqual(['item-3'])
    expect(matchedRewards(relic, 'PRIME').length).toBe(3)
  })

  it('prefers matched rewards for cards and falls back to preview rewards', () => {
    expect(cardRewards(relic, '', 3).map((reward) => reward.itemId)).toEqual([
      'item-1',
      'item-2',
      'item-3',
    ])
    expect(cardRewards(relic, 'cedo', 3).map((reward) => reward.itemId)).toEqual(['item-4'])
    expect(hiddenRewardCount(relic, '', 3)).toBe(1)
    expect(hiddenRewardCount(relic, 'prime', 3)).toBe(1)
    expect(hiddenRewardCount(relic, 'cedo', 3)).toBe(3)
  })

  it('checks matched reward highlighting', () => {
    expect(isMatchedReward(relic.rewards[2]!, 'forma')).toBe(true)
    expect(isMatchedReward(relic.rewards[2]!, '')).toBe(false)
    expect(isMatchedReward(relic.rewards[2]!, 'cedo')).toBe(false)
  })

  it('maps rarity keys to badge colors', () => {
    expect(rarityColor('Common')).toBe('neutral')
    expect(rarityColor('Uncommon')).toBe('info')
    expect(rarityColor('Rare')).toBe('warning')
    expect(rarityColor('Legendary')).toBe('secondary')
    expect(rarityColor('Unknown')).toBe('neutral')
  })

  it('maps relic eras to era icons and era classes', () => {
    expect(relicEraIconUrl('lith')).toBe('/worldstate/relics/era-lith.webp')
    expect(relicEraIconUrl('requiem')).toBe('/worldstate/relics/era-requiem.webp')
    expect(relicEraIconUrl('vanguard')).toBe('/worldstate/relics/era-vanguard.webp')
    expect(relicEraIconUrl(null)).toBe('/worldstate/relics/era-generic.webp')
    expect(relicEraClassName('lith')).toBe('era-lith')
    expect(relicEraClassName('requiem')).toBe('era-requiem')
    expect(relicEraClassName('omnia')).toBe('era-omnia')
    expect(relicEraClassName('vanguard')).toBe('era-vanguard')
    expect(relicEraClassName(null)).toBe('era-generic')
  })

  it('maps rarity keys to official rarity icons and classes', () => {
    expect(rarityIconUrl('Common')).toBe('/worldstate/relics/rarity-common.webp')
    expect(rarityIconUrl('Uncommon')).toBe('/worldstate/relics/rarity-uncommon.webp')
    expect(rarityIconUrl('Rare')).toBe('/worldstate/relics/rarity-rare.webp')
    expect(rarityIconUrl('Legendary')).toBe('/worldstate/relics/rarity-legendary.webp')
    expect(rarityIconUrl('Unknown')).toBeNull()
    expect(rarityClassName('Common')).toBe('rarity-common')
    expect(rarityClassName('Uncommon')).toBe('rarity-uncommon')
    expect(rarityClassName('Rare')).toBe('rarity-rare')
    expect(rarityClassName('Legendary')).toBe('rarity-legendary')
    expect(rarityClassName('Unknown')).toBe('rarity-common')
  })
})
