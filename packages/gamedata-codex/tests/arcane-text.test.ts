import { describe, expect, it } from 'vitest'
import { arcaneDisplayName, renderArcaneLevelStats } from '../src/sources/arcane-text.js'

const dictEn: Record<string, string> = {
  '/Lotus/Language/Upgrades/CosmeticEnhancerDescriptionWithDuration':
    '|CONDITION|:\n|CHANCE|% chance for |BONUS| for |DURATION|s',
  '/Lotus/Language/Upgrades/OnDamageCondition_Description': 'On Damaged',
  '/Lotus/Language/Upgrades/AvatarFlatArmourModDesc': '|val| Armor',
  '/Lotus/Language/Upgrades/CosmeticEnhancerBonusRevive': '+1 Arcane Revive',
  '/Lotus/Language/Items/ArcaneGuardianName': 'Arcane Guardian',
}

describe('official arcane template rendering', () => {
  it('renders nested templates and stats per rank', () => {
    const levels = [
      [
        {
          tag: '/Lotus/Language/Upgrades/CosmeticEnhancerDescriptionWithDuration',
          sub: {
            CONDITION: '/Lotus/Language/Upgrades/OnDamageCondition_Description',
            CHANCE: '15',
            BONUS: {
              tag: '/Lotus/Language/Upgrades/AvatarFlatArmourModDesc',
              sub: { val: '+150' },
            },
            DURATION: '20',
          },
        },
      ],
      [{ tag: '/Lotus/Language/Upgrades/CosmeticEnhancerBonusRevive', sub: {} }],
    ]
    expect(renderArcaneLevelStats(levels, dictEn)).toEqual([
      'On Damaged:\n15% chance for +150 Armor for 20s',
      '+1 Arcane Revive',
    ])
  })

  it('resolves display names through the dictionary', () => {
    expect(arcaneDisplayName('/Lotus/Language/Items/ArcaneGuardianName', dictEn)).toBe(
      'Arcane Guardian',
    )
    expect(arcaneDisplayName('Plain Name', dictEn)).toBe('Plain Name')
  })
})
