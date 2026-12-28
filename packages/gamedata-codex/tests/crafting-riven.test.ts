import { describe, expect, it } from 'vitest'
import { validateCraftingSnapshot, validateRivenSnapshot } from '../src/validate.js'
import type { CraftingSnapshot, RivenSnapshot } from '../src/types.js'

function craftingFixture(): CraftingSnapshot {
  return {
    schemaVersion: 2,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-27T00:00:00.000Z',
    sources: [],
    imageBaseUrl: '',
    categories: [{ key: 'warframes', en: 'Warframes', zh: '战甲' }],
    targets: [
      {
        id: 'item-ash-00000001',
        uniqueName: '/Lotus/Powersuits/Ninja/Ninja',
        nameEn: 'Ash',
        nameZh: 'Ash',
        kind: 'item',
        categoryKey: 'warframes',
        categoryNameEn: 'Warframes',
        categoryNameZh: '战甲',
        type: 'Warframe',
        typeNameEn: 'Warframe',
        typeNameZh: '战甲',
        imageName: 'Ash.png',
        isPrime: false,
        tradable: false,
        credits: 25000,
        buildTime: 259200,
      },
    ],
    recipes: {
      '/Lotus/Powersuits/Ninja/Ninja': {
        blueprint: '/Lotus/Types/Recipes/WarframeRecipes/AshBlueprint',
        credits: 25000,
        buildTime: 259200,
        ingredients: [{ uniqueName: '/Lotus/Types/Items/AshComponent', count: 1 }],
      },
    },
    nodes: {
      '/Lotus/Powersuits/Ninja/Ninja': {
        nameEn: 'Ash',
        nameZh: 'Ash',
        kind: 'item',
        isPrime: false,
        entity: { kind: 'item', id: 'item-ash-00000001' },
        imageName: 'Ash.png',
        drops: [],
      },
      '/Lotus/Types/Items/AshComponent': {
        nameEn: 'Ash Component',
        nameZh: 'Ash 部件',
        kind: 'component',
        isPrime: false,
        entity: null,
        imageName: null,
        drops: [],
      },
    },
  }
}

function rivenFixture(): RivenSnapshot {
  return {
    schemaVersion: 2,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-27T00:00:00.000Z',
    sources: [],
    imageBaseUrl: '',
    rulesVersion: 'riven@u45-2026-12-27',
    disposition: 1.2,
    maxRank: 8,
    classes: ['rifle'],
    shapes: [{ key: '++', positives: 2, negatives: 0, bonus: 0.99, malus: null }],
    stats: [
      {
        id: 'damage',
        nameEn: 'Damage',
        nameZh: '伤害',
        prefix: 'Visi',
        suffix: 'Ata',
        b: { rifle: 0.0183333 },
        unit: 'pct',
        polarity: 'both',
        spliced: false,
        section: 'damage',
      },
    ],
    weapons: [
      {
        id: 'item-acceltra-00000001',
        uniqueName: '/Lotus/Weapons/Tenno/LongGuns/SapientPrimary/SapientPrimaryWeapon',
        nameEn: 'Acceltra',
        nameZh: '迅发电浆炮',
        category: 'primary',
        rivenClass: 'rifle',
        isBow: false,
        ips: 'ynn',
        imageName: null,
        baseStats: null,
        scoreSupported: false,
        scoreUnsupportedReason: 'no-base-stats',
      },
    ],
    loadout: {
      mods: [
        {
          id: 'serration',
          kind: 'mod',
          nameEn: 'Serration',
          nameZh: '膛线',
          classes: ['rifle'],
          maxRank: 1,
          ranks: [{ apply: { damagePct: 30 } }, { apply: { damagePct: 90 } }],
          maxStacks: 1,
          defaultStacks: 1,
        },
      ],
      arcanes: [],
    },
    rules: {
      qualityGradeThresholds: [{ min: 9, grade: 'S' }],
      curseScoringDefault: 'mild',
    },
  }
}

describe('crafting and riven validators', () => {
  it('accepts valid fixtures', () => {
    expect(validateCraftingSnapshot(craftingFixture())).toEqual([])
    expect(validateRivenSnapshot(rivenFixture())).toEqual([])
  })

  it('reports broken crafting references and riven classes', () => {
    const crafting = craftingFixture()
    crafting.recipes['/Lotus/Powersuits/Ninja/Ninja']!.ingredients[0]!.uniqueName = '/missing'
    expect(validateCraftingSnapshot(crafting).some((e) => e.includes('missing node'))).toBe(true)
    const riven = rivenFixture()
    riven.weapons[0]!.rivenClass = 'unknown'
    expect(validateRivenSnapshot(riven).some((e) => e.includes('unknown class'))).toBe(true)
  })
})
