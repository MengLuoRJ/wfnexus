import { describe, expect, it } from 'vitest'
import type { RivenStat, RivenWeapon } from '@/api/riven'
import {
  availableStatsForSign,
  canOpenRivenCalculator,
  canStatRoll,
  eligibilityBadgeKey,
  filterRivenWeapons,
  getRivenPolarity,
  groupRivenStats,
  groupRivenTable,
  parseRivenRank,
  parseRivenShape,
  parseRivenStatList,
  parseRivenText,
  rivenShapeLabelKey,
  splicedRecipeNames,
  statDisplayName,
  weaponCanRollStat,
  withPositiveAt,
} from '@/lib/riven'

function makeStat(
  input: Partial<RivenStat> & Pick<RivenStat, 'id' | 'name' | 'classes' | 'sectionKey'>,
): RivenStat {
  const coeff: Partial<Record<RivenStat['classes'][number], number>> = {}
  for (const cls of input.classes) coeff[cls] = 1
  return {
    meleeName: null,
    prefix: null,
    suffix: null,
    unit: 'pct',
    polarity: 'both',
    meleePolarity: null,
    spliced: false,
    from: [],
    coeff,
    ...input,
  }
}

function makeWeapon(
  input: Partial<RivenWeapon> &
    Pick<RivenWeapon, 'id' | 'name' | 'rivenClass' | 'ips'>,
): RivenWeapon {
  return {
    nameEn: input.nameEn ?? input.name,
    category: 'primary',
    isBow: false,
    imageUrl: null,
    baseStats: null,
    scoreSupported: true,
    scoreUnsupportedReason: null,
    ...input,
  }
}

const range = { from: 1, to: 2, fromText: '+1.0%', toText: '+2.0%' }

describe('riven query parsing helpers', () => {
  it('parses shape, rank and stat lists with safe fallbacks', () => {
    expect(parseRivenShape('+++')).toBe('+++')
    expect(parseRivenShape('+++-')).toBe('+++-')
    expect(parseRivenShape('bad')).toBe('++-')
    expect(parseRivenShape(undefined)).toBe('++-')

    expect(parseRivenRank('0')).toBe(0)
    expect(parseRivenRank('8')).toBe(8)
    expect(parseRivenRank('9')).toBe(8)
    expect(parseRivenRank('-1')).toBe(8)
    expect(parseRivenRank('abc')).toBe(8)
    expect(parseRivenRank(undefined)).toBe(8)
    expect(parseRivenRank(undefined, 8, 5)).toBe(5)
    expect(parseRivenRank('3', 8, 5)).toBe(3)

    expect(parseRivenText('  Braton ')).toBe('Braton')
    expect(parseRivenText('')).toBeNull()
    expect(parseRivenText(undefined)).toBeNull()

    expect(parseRivenStatList(' critChance, multishot ,critChance,,', 2)).toEqual([
      'critChance',
      'multishot',
    ])
    expect(parseRivenStatList(undefined)).toEqual([])
  })

  it('maps shapes to translation label keys', () => {
    expect(rivenShapeLabelKey('++')).toBe('twoPositive')
    expect(rivenShapeLabelKey('++-')).toBe('twoPositiveOneNegative')
    expect(rivenShapeLabelKey('+++')).toBe('threePositive')
    expect(rivenShapeLabelKey('+++-')).toBe('threePositiveOneNegative')
  })
})

describe('riven stat availability', () => {
  const damage = makeStat({
    id: 'damage',
    name: '伤害',
    meleeName: '近战伤害',
    meleePolarity: 'posOnly',
    classes: ['rifle', 'melee'],
    sectionKey: 'damage',
  })
  const cold = makeStat({
    id: 'cold',
    name: '冰冻',
    polarity: 'posOnly',
    classes: ['rifle', 'melee'],
    sectionKey: 'damage',
  })
  const comboChance = makeStat({
    id: 'chanceToGainCombo',
    name: '获得连击计数几率',
    polarity: 'negOnly',
    classes: ['melee'],
    sectionKey: 'other',
  })
  const impact = makeStat({
    id: 'impact',
    name: '冲击',
    classes: ['rifle', 'melee'],
    sectionKey: 'damage',
  })
  const puncture = makeStat({
    id: 'puncture',
    name: '穿刺',
    classes: ['rifle'],
    sectionKey: 'damage',
  })
  const ammoEfficiency = makeStat({
    id: 'ammoEfficiency',
    name: '弹药效率',
    polarity: 'posOnly',
    spliced: true,
    classes: ['rifle'],
    sectionKey: 'spliced',
  })
  const rifle = makeWeapon({
    id: 'braton',
    name: '布莱顿',
    nameEn: 'Braton',
    rivenClass: 'rifle',
    ips: 'ynn',
  })
  const melee = makeWeapon({
    id: 'ack',
    name: '制式斧盾',
    nameEn: 'Ack & Brunt',
    category: 'melee',
    rivenClass: 'melee',
    ips: 'y?y',
  })

  it('resolves melee polarities and roll rules', () => {
    expect(getRivenPolarity(damage, 'melee')).toBe('posOnly')
    expect(getRivenPolarity(damage, 'rifle')).toBe('both')

    expect(canStatRoll(damage, rifle, '-')).toBe(true)
    expect(canStatRoll(damage, melee, '-')).toBe(false)
    expect(canStatRoll(damage, melee, '+')).toBe(true)

    expect(canStatRoll(cold, rifle, '-')).toBe(false)
    expect(canStatRoll(comboChance, melee, '+')).toBe(false)
    expect(canStatRoll(comboChance, melee, '-')).toBe(true)
    expect(canStatRoll(ammoEfficiency, rifle, '+')).toBe(true)
    expect(canStatRoll(ammoEfficiency, rifle, '-')).toBe(false)
  })

  it('filters stats by class and IPS eligibility codes', () => {
    expect(weaponCanRollStat('impact', 'ynn')).toBe('y')
    expect(weaponCanRollStat('puncture', 'ynn')).toBe('n')
    expect(weaponCanRollStat('puncture', 'y?y')).toBe('?')
    expect(weaponCanRollStat('puncture', 'yvy')).toBe('v')
    expect(weaponCanRollStat('critChance', 'nnn')).toBe('y')

    expect(availableStatsForSign([impact, puncture, cold], rifle, '+').map((stat) => stat.id)).toEqual([
      'impact',
      'cold',
    ])
    expect(
      availableStatsForSign([damage, cold, comboChance], melee, '-').map((stat) => stat.id),
    ).toEqual(['chanceToGainCombo'])

    expect(statDisplayName(damage, 'melee')).toBe('近战伤害')
    expect(statDisplayName(damage, 'rifle')).toBe('伤害')
    expect(eligibilityBadgeKey('ok')).toBeNull()
    expect(eligibilityBadgeKey('uncertain')).toBe('uncertain')
    expect(eligibilityBadgeKey('vintage')).toBe('vintage')
  })
})

describe('riven selection and table helpers', () => {
  it('searches weapons by localized and English names with a limit', () => {
    const weapons = [
      makeWeapon({ id: 'b', name: '布莱顿', nameEn: 'Braton', rivenClass: 'rifle', ips: 'yyy' }),
      makeWeapon({ id: 'p', name: '帕里斯', nameEn: 'Paris', rivenClass: 'rifle', ips: 'yyy' }),
      makeWeapon({ id: 's', name: '制式霰弹', nameEn: 'Strun', rivenClass: 'shotgun', ips: 'yyy' }),
    ]
    expect(filterRivenWeapons(weapons, '').total).toBe(3)
    expect(filterRivenWeapons(weapons, 'brat').items.map((weapon) => weapon.id)).toEqual(['b'])
    expect(filterRivenWeapons(weapons, '里').items.map((weapon) => weapon.id)).toEqual(['p'])
    expect(filterRivenWeapons(weapons, 'r', 2)).toMatchObject({
      total: 3,
      items: [{ id: 'b' }, { id: 'p' }],
    })
  })

  it('updates positive slots with compaction and deduplication', () => {
    expect(withPositiveAt([], 0, 'critChance', 3)).toEqual(['critChance'])
    expect(withPositiveAt(['critChance'], 2, 'multishot', 3)).toEqual(['critChance', 'multishot'])
    expect(withPositiveAt(['critChance', 'multishot'], 0, null, 2)).toEqual(['multishot'])
    expect(withPositiveAt(['critChance'], 1, 'critChance', 2)).toEqual(['critChance'])
    expect(withPositiveAt(['a', 'b', 'c'], 0, 'd', 2)).toEqual(['d', 'b'])
  })

  it('resolves spliced recipes with localized names', () => {
    const magazine = makeStat({
      id: 'magazine',
      name: '弹匣容量',
      classes: ['rifle', 'melee'],
      sectionKey: 'other',
    })
    const reload = makeStat({
      id: 'reloadSpeed',
      name: '装填速度',
      classes: ['rifle', 'melee'],
      sectionKey: 'other',
    })
    const recoil = makeStat({
      id: 'recoil',
      name: '后坐力',
      classes: ['rifle'],
      sectionKey: 'other',
    })
    const ammoMax = makeStat({
      id: 'ammoMax',
      name: '弹药上限',
      classes: ['rifle'],
      sectionKey: 'other',
    })
    const ammoEfficiency = makeStat({
      id: 'ammoEfficiency',
      name: '弹药效率',
      polarity: 'posOnly',
      spliced: true,
      from: [
        ['magazine', 'reloadSpeed'],
        ['recoil', 'ammoMax'],
      ],
      classes: ['rifle'],
      sectionKey: 'spliced',
    })
    const statsById = new Map(
      [magazine, reload, recoil, ammoMax, ammoEfficiency].map((stat) => [stat.id, stat]),
    )
    expect(splicedRecipeNames(ammoEfficiency, 'rifle', statsById)).toEqual([
      ['弹匣容量', '装填速度'],
      ['后坐力', '弹药上限'],
    ])
  })

  it('groups stats and table rows by section order', () => {
    const impact = makeStat({ id: 'impact', name: '冲击', classes: ['rifle'], sectionKey: 'damage' })
    const cold = makeStat({ id: 'cold', name: '冰冻', classes: ['rifle'], sectionKey: 'damage' })
    const combo = makeStat({
      id: 'chanceToGainCombo',
      name: '获得连击计数几率',
      classes: ['rifle'],
      sectionKey: 'other',
    })
    const ammo = makeStat({
      id: 'ammoEfficiency',
      name: '弹药效率',
      spliced: true,
      classes: ['rifle'],
      sectionKey: 'spliced',
    })
    const stats = [ammo, impact, cold, combo]

    expect(groupRivenStats(stats).map((group) => group.sectionKey)).toEqual([
      'damage',
      'other',
      'spliced',
    ])

    const groups = groupRivenTable(
      [
        { statId: 'cold', positive: range, negative: null, eligibility: 'ok' },
        { statId: 'ammoEfficiency', positive: range, negative: null, eligibility: 'uncertain' },
        { statId: 'missing', positive: range, negative: null, eligibility: 'ok' },
      ],
      stats,
    )
    expect(groups.map((group) => group.sectionKey)).toEqual(['damage', 'spliced'])
    expect(groups[0]?.rows.map((item) => item.stat.id)).toEqual(['cold'])
    expect(groups[1]?.rows[0]?.row.eligibility).toBe('uncertain')
  })

  it('decides which item details get a Riven calculator link', () => {
    expect(canOpenRivenCalculator({ nameEn: 'Braton', type: 'Rifle', categoryKey: 'primary' })).toBe(
      true,
    )
    expect(
      canOpenRivenCalculator({ nameEn: 'Corvas', type: 'Arch-Gun', categoryKey: 'archwing' }),
    ).toBe(true)
    expect(
      canOpenRivenCalculator({
        nameEn: 'Artax',
        type: 'Companion Weapon',
        categoryKey: 'companions',
      }),
    ).toBe(true)
    expect(
      canOpenRivenCalculator({ nameEn: 'Balla', type: 'Zaw Component', categoryKey: 'melee' }),
    ).toBe(true)

    expect(
      canOpenRivenCalculator({ nameEn: 'Sirocco', type: 'Pistol', categoryKey: 'primary' }),
    ).toBe(false)
    expect(
      canOpenRivenCalculator({ nameEn: 'Grimoire', type: 'Pistol', categoryKey: 'secondary' }),
    ).toBe(false)
    expect(
      canOpenRivenCalculator({
        nameEn: 'Ekwana Jai',
        type: 'Zaw Component',
        categoryKey: 'melee',
      }),
    ).toBe(false)
    expect(
      canOpenRivenCalculator({ nameEn: 'Agkuza', type: 'Arch-Melee', categoryKey: 'archwing' }),
    ).toBe(false)
    expect(
      canOpenRivenCalculator({ nameEn: 'Odonata', type: 'Archwing', categoryKey: 'archwing' }),
    ).toBe(false)
    expect(
      canOpenRivenCalculator({ nameEn: 'Ash', type: 'Warframe', categoryKey: 'warframes' }),
    ).toBe(false)
  })
})
