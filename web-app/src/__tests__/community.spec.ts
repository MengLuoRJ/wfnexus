import { describe, expect, it } from 'vitest'
import type {
  CommunityLoadout,
  SimulatorArcaneDto,
  SimulatorModDto,
  SimulatorTargetDto,
} from '@/api/community'
import {
  calculateLoadoutStats,
  collectModifiers,
  collectSpecialEffects,
  entityRouteForTarget,
  formatCommunityDate,
  formatStatValue,
  getModsForSlot,
  isModAllowedInSlot,
  isSimulatableItem,
  normalizeAndValidateLoadout,
  normalizeLoadout,
  parseModifierLine,
  polarityMatches,
  summarizeLoadout,
} from '@/lib/community'

function makeMod(overrides: Partial<SimulatorModDto> = {}): SimulatorModDto {
  return {
    id: 'mod-a',
    name: 'Mod A',
    nameEn: 'Mod A',
    polarity: 'vazarin',
    polarityName: 'Vazarin',
    rarity: 'common',
    baseDrain: 2,
    fusionLimit: 10,
    isExilus: false,
    compatName: 'warframe',
    type: 'Warframe Mod',
    typeName: 'Warframe Mod',
    imageUrl: null,
    slotClass: 'normal',
    effects: [''],
    modifiers: [[]],
    ...overrides,
  }
}

function makeArcane(overrides: Partial<SimulatorArcaneDto> = {}): SimulatorArcaneDto {
  return {
    id: 'arcane-a',
    name: 'Arcane A',
    nameEn: 'Arcane A',
    type: 'Warframe Arcane',
    typeName: 'Warframe Arcane',
    imageUrl: null,
    maxRank: 5,
    effects: [''],
    modifiers: [[]],
    ...overrides,
  }
}

function makeWarframeTarget(): SimulatorTargetDto {
  return {
    id: 'item-excalibur',
    uniqueName: '/Lotus/Powersuits/Excalibur',
    name: 'Excalibur',
    nameEn: 'Excalibur',
    nameZh: '圣剑',
    categoryKey: 'warframes',
    categoryName: 'Warframes',
    type: 'Warframe',
    typeName: 'Warframe',
    imageUrl: null,
    isPrime: false,
    baseStats: {
      health: 270,
      shield: 270,
      armor: 240,
      power: 100,
      sprintSpeed: 1,
      abilityStrength: 100,
      abilityDuration: 100,
      abilityEfficiency: 100,
      abilityRange: 100,
    },
    baseDamage: [],
    baseCapacity: 30,
    polarities: [
      { key: 'none', name: 'None' },
      { key: 'madurai', name: 'Madurai' },
      { key: 'vazarin', name: 'Vazarin' },
      { key: 'naramon', name: 'Naramon' },
    ],
    slots: [
      { key: 'aura', kind: 'aura', index: 0, initialPolarity: 'none' },
      { key: 'normal-0', kind: 'normal', index: 0, initialPolarity: 'vazarin' },
      { key: 'normal-1', kind: 'normal', index: 1, initialPolarity: 'madurai' },
      { key: 'exilus', kind: 'exilus', index: 0, initialPolarity: 'none' },
      { key: 'arcane-0', kind: 'arcane', index: 0, initialPolarity: 'none' },
      { key: 'arcane-1', kind: 'arcane', index: 1, initialPolarity: 'none' },
    ],
    mods: [
      makeMod({
        id: 'aura-mod',
        polarity: 'vazarin',
        baseDrain: -2,
        fusionLimit: 5,
        slotClass: 'aura',
        effects: ['+5% Sprint Speed'],
        modifiers: [[{ stat: 'sprintPct', value: 5 }]],
      }),
      makeMod({
        id: 'vitality',
        effects: ['+9% Health\nAlso grants a bonus effect'],
        modifiers: [[{ stat: 'healthPct', value: 9 }]],
      }),
      makeMod({
        id: 'intensify',
        polarity: 'madurai',
        baseDrain: 4,
        fusionLimit: 5,
        effects: ['+15% Ability Strength'],
        modifiers: [[{ stat: 'abilityStrengthPct', value: 15 }]],
      }),
      makeMod({
        id: 'exilus-mod',
        polarity: 'naramon',
        baseDrain: 4,
        fusionLimit: 5,
        isExilus: true,
        effects: ['+10% Sprint Speed'],
        modifiers: [[{ stat: 'sprintPct', value: 10 }]],
      }),
    ],
    arcanes: [
      makeArcane({
        id: 'arcane-health',
        maxRank: 5,
        effects: Array.from({ length: 6 }, () => '+100% Health'),
        modifiers: Array.from({ length: 6 }, () => [{ stat: 'healthPct', value: 100 }]),
      }),
      makeArcane({
        id: 'arcane-other',
        maxRank: 5,
      }),
    ],
  }
}

function makeRifleTarget(): SimulatorTargetDto {
  const mods: SimulatorModDto[] = [
    makeMod({
      id: 'serration',
      polarity: 'madurai',
      baseDrain: 4,
      fusionLimit: 10,
      effects: ['+100% Damage'],
      modifiers: [[{ stat: 'damagePct', value: 100 }]],
    }),
    makeMod({
      id: 'hellfire',
      polarity: 'naramon',
      baseDrain: 4,
      fusionLimit: 5,
      effects: ['+90% Heat'],
      modifiers: [[{ stat: 'heatPct', value: 90 }]],
    }),
    makeMod({
      id: 'stats',
      polarity: 'madurai',
      baseDrain: 4,
      fusionLimit: 5,
      modifiers: [
        [
          { stat: 'impactPct', value: 50 },
          { stat: 'critChancePct', value: 100 },
          { stat: 'critDamagePct', value: 50 },
          { stat: 'fireRatePct', value: 25 },
          { stat: 'multishotPct', value: 50 },
          { stat: 'statusChancePct', value: 50 },
          { stat: 'magazinePct', value: 50 },
          { stat: 'reloadSpeedPct', value: 100 },
          { stat: 'accuracyPct', value: 10 },
        ],
      ],
    }),
  ]
  return {
    id: 'item-rifle',
    uniqueName: '/Lotus/Weapons/Rifle',
    name: 'Test Rifle',
    nameEn: 'Test Rifle',
    nameZh: '测试步枪',
    categoryKey: 'primary',
    categoryName: 'Primary Weapons',
    type: 'Rifle',
    typeName: 'Rifle',
    imageUrl: null,
    isPrime: false,
    baseStats: {
      fireRate: 5,
      magazineSize: 30,
      reloadTime: 2,
      accuracy: 50,
      criticalChance: 0.2,
      criticalMultiplier: 2,
      procChance: 0.3,
      multishot: 1,
    },
    baseDamage: [
      { key: 'impact', value: 10 },
      { key: 'puncture', value: 20 },
      { key: 'slash', value: 30 },
    ],
    baseCapacity: 30,
    polarities: [{ key: 'none', name: 'None' }],
    slots: [
      ...Array.from({ length: 4 }, (_, index) => ({
        key: `normal-${index}`,
        kind: 'normal' as const,
        index,
        initialPolarity: 'none',
      })),
      { key: 'exilus', kind: 'exilus', index: 0, initialPolarity: 'none' },
      { key: 'arcane-0', kind: 'arcane', index: 0, initialPolarity: 'none' },
    ],
    mods,
    arcanes: [],
  }
}

describe('community loadout helpers', () => {
  it('normalizes loadouts to every target slot', () => {
    const target = makeWarframeTarget()
    const loadout = normalizeLoadout(target, {
      slots: [
        { slotKey: 'normal-0', modId: 'vitality', rank: 10, polarity: 'vazarin' },
        { slotKey: 'arcane-0', modId: 'arcane-health', rank: 5, polarity: '' },
      ],
    })
    expect(loadout.slots).toHaveLength(6)
    expect(loadout.slots[0]).toEqual({
      slotKey: 'aura',
      modId: null,
      rank: 0,
      polarity: 'none',
    })
    expect(loadout.slots[1]).toEqual({
      slotKey: 'normal-0',
      modId: 'vitality',
      rank: 10,
      polarity: 'vazarin',
    })
    expect(loadout.slots[2]).toEqual({
      slotKey: 'normal-1',
      modId: null,
      rank: 0,
      polarity: 'madurai',
    })
    expect(loadout.slots[4]).toEqual({
      slotKey: 'arcane-0',
      modId: 'arcane-health',
      rank: 5,
      polarity: 'none',
    })
    expect(loadout.slots[5]).toEqual({
      slotKey: 'arcane-1',
      modId: null,
      rank: 0,
      polarity: 'none',
    })
  })

  it('computes capacity, aura bonus and forma count', () => {
    const target = makeWarframeTarget()
    const loadout: CommunityLoadout = {
      slots: [
        { slotKey: 'aura', modId: 'aura-mod', rank: 0, polarity: 'vazarin' },
        { slotKey: 'normal-0', modId: 'vitality', rank: 2, polarity: 'vazarin' },
        { slotKey: 'normal-1', modId: 'intensify', rank: 0, polarity: 'naramon' },
        { slotKey: 'exilus', modId: null, rank: 0, polarity: 'none' },
        { slotKey: 'arcane-0', modId: 'arcane-health', rank: 5, polarity: 'none' },
        { slotKey: 'arcane-1', modId: 'arcane-other', rank: 0, polarity: 'none' },
      ],
    }
    const summary = summarizeLoadout(target, loadout)
    expect(summary.modCount).toBe(3)
    expect(summary.arcaneCount).toBe(2)
    expect(summary.capacityMax).toBe(30 + (2 + 0) * 2)
    expect(summary.capacityUsed).toBe(2 + 2 + (4 + 0) * 2)
    expect(summary.formaCount).toBe(2)
  })

  it('checks slot compatibility and polarity matching', () => {
    const target = makeWarframeTarget()
    const auraSlot = target.slots[0]!
    const exilusSlot = target.slots[3]!
    const normalSlot = target.slots[1]!
    const auraMod = target.mods.find((mod) => mod.id === 'aura-mod')!
    const exilusMod = target.mods.find((mod) => mod.id === 'exilus-mod')!
    const normalMod = target.mods.find((mod) => mod.id === 'vitality')!

    expect(isModAllowedInSlot(auraMod, auraSlot)).toBe(true)
    expect(isModAllowedInSlot(normalMod, auraSlot)).toBe(false)
    expect(isModAllowedInSlot(exilusMod, exilusSlot)).toBe(true)
    expect(isModAllowedInSlot(normalMod, exilusSlot)).toBe(false)
    expect(isModAllowedInSlot(auraMod, normalSlot)).toBe(false)
    expect(isModAllowedInSlot(exilusMod, normalSlot)).toBe(true)
    expect(getModsForSlot(target, auraSlot).map((mod) => mod.id)).toEqual(['aura-mod'])
    expect(getModsForSlot(target, exilusSlot).map((mod) => mod.id)).toEqual(['exilus-mod'])

    expect(polarityMatches('vazarin', 'vazarin')).toBe(true)
    expect(polarityMatches('naramon', 'vazarin')).toBe(false)
    expect(polarityMatches('none', 'universal')).toBe(true)
    expect(polarityMatches('none', null)).toBe(true)
  })

  it('reports structural errors and insufficient capacity', () => {
    const target = makeWarframeTarget()
    const result = normalizeAndValidateLoadout(target, {
      slots: [
        { slotKey: 'normal-0', modId: 'vitality', rank: 0, polarity: 'vazarin' },
        { slotKey: 'normal-1', modId: 'vitality', rank: 0, polarity: 'madurai' },
        { slotKey: 'aura', modId: 'vitality', rank: 0, polarity: 'none' },
        { slotKey: 'exilus', modId: 'intensify', rank: 0, polarity: 'none' },
        { slotKey: 'arcane-0', modId: 'arcane-health', rank: 9, polarity: 'none' },
        { slotKey: 'arcane-1', modId: 'arcane-health', rank: 0, polarity: 'none' },
      ],
    })
    const codes = result.errors.map((error) => error.code)
    expect(codes).toContain('DUPLICATE_MOD')
    expect(codes).toContain('MOD_NOT_COMPATIBLE')
    expect(codes).toContain('MOD_NOT_EXILUS')
    expect(codes).toContain('INVALID_RANK')
    expect(codes).toContain('DUPLICATE_ARCANE')
    expect(codes).not.toContain('INSUFFICIENT_CAPACITY')
    expect(result.loadout.slots.find((slot) => slot.slotKey === 'aura')?.modId).toBeNull()

    const overloaded = normalizeAndValidateLoadout(target, {
      slots: [
        { slotKey: 'normal-0', modId: 'vitality', rank: 10, polarity: 'naramon' },
        { slotKey: 'normal-1', modId: 'intensify', rank: 5, polarity: 'naramon' },
        { slotKey: 'exilus', modId: 'exilus-mod', rank: 5, polarity: 'none' },
      ],
    })
    expect(overloaded.errors.map((error) => error.code)).toContain('INSUFFICIENT_CAPACITY')
  })

  it('parses English and Chinese modifier lines', () => {
    expect(parseModifierLine('+30% Ability Strength')).toEqual({
      stat: 'abilityStrengthPct',
      value: 30,
    })
    expect(parseModifierLine('-10% Ability Efficiency')).toEqual({
      stat: 'abilityEfficiencyPct',
      value: -10,
    })
    expect(parseModifierLine('+15% Ability Range (Maxed)')).toEqual({
      stat: 'abilityRangePct',
      value: 15,
    })
    expect(parseModifierLine('+60% 射速（弓类武器效果加倍）')).toEqual({
      stat: 'fireRatePct',
      value: 60,
    })
    expect(parseModifierLine('+100% 生命值')).toEqual({ stat: 'healthPct', value: 100 })
    expect(parseModifierLine('On kill: gain 50 armor')).toBeNull()
    expect(parseModifierLine('When Damaged:\n+5% Resistance to that Damage Type')).toBeNull()
  })

  it('aggregates warframe stats and special effects', () => {
    const target = makeWarframeTarget()
    const loadout: CommunityLoadout = {
      slots: [
        { slotKey: 'aura', modId: 'aura-mod', rank: 0, polarity: 'vazarin' },
        { slotKey: 'normal-0', modId: 'vitality', rank: 0, polarity: 'vazarin' },
        { slotKey: 'normal-1', modId: 'intensify', rank: 0, polarity: 'madurai' },
        { slotKey: 'exilus', modId: 'exilus-mod', rank: 0, polarity: 'none' },
        { slotKey: 'arcane-0', modId: 'arcane-health', rank: 5, polarity: 'none' },
        { slotKey: 'arcane-1', modId: null, rank: 0, polarity: 'none' },
      ],
    }
    expect(collectModifiers(target, loadout)).toMatchObject({
      healthPct: 109,
      abilityStrengthPct: 15,
      sprintPct: 15,
    })
    expect(collectSpecialEffects(target, loadout)).toEqual(['Also grants a bonus effect'])

    const stats = calculateLoadoutStats(target, loadout)
    const byKey = new Map(stats.stats.map((entry) => [entry.key, entry]))
    expect(byKey.get('health')?.value).toBeCloseTo(270 * 2.09, 2)
    expect(byKey.get('abilityStrength')?.value).toBe(115)
    expect(byKey.get('abilityStrength')?.format).toBe('percent')
    expect(stats.damage).toEqual([])
    expect(stats.totalDamage).toBeNull()
  })

  it('computes weapon damage, elements, crit and other stats', () => {
    const target = makeRifleTarget()
    const loadout: CommunityLoadout = {
      slots: [
        { slotKey: 'normal-0', modId: 'serration', rank: 0, polarity: 'madurai' },
        { slotKey: 'normal-1', modId: 'hellfire', rank: 0, polarity: 'naramon' },
        { slotKey: 'normal-2', modId: 'stats', rank: 0, polarity: 'madurai' },
        { slotKey: 'normal-3', modId: null, rank: 0, polarity: 'none' },
        { slotKey: 'exilus', modId: null, rank: 0, polarity: 'none' },
        { slotKey: 'arcane-0', modId: null, rank: 0, polarity: 'none' },
      ],
    }
    const stats = calculateLoadoutStats(target, loadout)
    const damageByKey = new Map(stats.damage.map((entry) => [entry.key, entry.value]))
    expect(damageByKey.get('impact')).toBeCloseTo(30, 2)
    expect(damageByKey.get('puncture')).toBeCloseTo(40, 2)
    expect(damageByKey.get('slash')).toBeCloseTo(60, 2)
    expect(damageByKey.get('heat')).toBeCloseTo(108, 2)
    expect(stats.totalDamage).toBeCloseTo(238, 2)

    const byKey = new Map(stats.stats.map((entry) => [entry.key, entry]))
    expect(byKey.get('criticalChance')?.value).toBeCloseTo(40, 2)
    expect(byKey.get('criticalMultiplier')?.value).toBeCloseTo(3, 2)
    expect(byKey.get('fireRate')?.value).toBeCloseTo(6.25, 2)
    expect(byKey.get('multishot')?.value).toBeCloseTo(1.5, 2)
    expect(byKey.get('statusChance')?.value).toBeCloseTo(45, 2)
    expect(byKey.get('magazineSize')?.value).toBeCloseTo(45, 2)
    expect(byKey.get('reloadTime')?.value).toBeCloseTo(1, 2)
    expect(byKey.get('accuracy')?.value).toBeCloseTo(55, 2)
  })

  it('formats stat values and routes targets', () => {
    expect(formatStatValue({ key: 'health', value: 513.4, format: 'integer' })).toBe('513')
    expect(formatStatValue({ key: 'criticalChance', value: 40, format: 'percent' })).toBe('40%')
    expect(
      formatStatValue({ key: 'criticalMultiplier', value: 3.2, format: 'multiplier' }),
    ).toBe('×3.2')
    expect(formatStatValue({ key: 'reloadTime', value: 1.5, format: 'seconds' })).toBe('1.5s')
    expect(formatStatValue({ key: 'fireRate', value: 6.25, format: 'decimal' })).toBe('6.25')

    expect(entityRouteForTarget({ kind: 'item', id: 'item-1' })).toEqual({
      name: 'codex-item-detail',
      params: { id: 'item-1' },
    })
    expect(entityRouteForTarget({ kind: 'mod', id: 'mod-1' })).toEqual({
      name: 'codex-mod-detail',
      params: { id: 'mod-1' },
    })
    expect(entityRouteForTarget({ kind: 'resource', id: 'res-1' })).toEqual({
      name: 'codex-resource-detail',
      params: { id: 'res-1' },
    })
    expect(entityRouteForTarget({ kind: 'codex', id: 'codex-1' })).toEqual({
      name: 'codex-enemies',
      query: { entry: 'codex-1' },
    })
    expect(isSimulatableItem({ categoryKey: 'warframes', type: 'Warframe' })).toBe(true)
    expect(isSimulatableItem({ categoryKey: 'warframes', type: 'Archwing' })).toBe(false)
    expect(isSimulatableItem({ categoryKey: 'primary', type: 'Rifle' })).toBe(true)
    expect(isSimulatableItem({ categoryKey: 'melee', type: 'Melee' })).toBe(true)
    expect(isSimulatableItem({ categoryKey: 'mods', type: 'Melee Mod' })).toBe(false)
    expect(formatCommunityDate(null, 'zh-CN')).toBe('')
    expect(formatCommunityDate('2026-12-22T12:00:00.000Z', 'en-US')).toMatch(/2026/)
  })

  it('supports companion connector slots and omni polarity', () => {
    const normalMod = makeMod({ id: 'companion-normal', slotClass: 'normal', baseDrain: 4 })
    const postureMod = makeMod({
      id: 'posture-mod',
      slotClass: 'connector',
      polarity: 'omni',
      baseDrain: 1,
      fusionLimit: 3,
    })
    const target: SimulatorTargetDto = {
      id: 'item-carrier-prime',
      uniqueName: '/Lotus/Types/Sentinels/SentinelPowersuits/PrimeCarrierPowerSuit',
      name: 'Carrier Prime',
      nameEn: 'Carrier Prime',
      nameZh: '搬运者 Prime',
      categoryKey: 'companions',
      categoryName: 'Companions',
      type: 'Sentinel',
      typeName: 'Sentinel',
      imageUrl: null,
      isPrime: true,
      baseStats: {},
      baseDamage: [],
      baseCapacity: 30,
      polarities: [],
      slots: [
        { key: 'normal-0', kind: 'normal', index: 0, initialPolarity: 'none' },
        { key: 'connector', kind: 'connector', index: 0, initialPolarity: 'none' },
      ],
      mods: [normalMod, postureMod],
      arcanes: [],
    }
    expect(isSimulatableItem({ categoryKey: 'companions', type: 'Sentinel' })).toBe(true)
    expect(isSimulatableItem({ categoryKey: 'companions', type: 'Pets' })).toBe(true)
    expect(isSimulatableItem({ categoryKey: 'companions', type: 'Pistol' })).toBe(false)

    const connectorSlot = target.slots[1]!
    expect(isModAllowedInSlot(postureMod, connectorSlot)).toBe(true)
    expect(isModAllowedInSlot(normalMod, connectorSlot)).toBe(false)
    expect(getModsForSlot(target, connectorSlot).map((mod) => mod.id)).toEqual(['posture-mod'])
    expect(polarityMatches('omni', 'omni')).toBe(true)

    const valid = normalizeAndValidateLoadout(target, {
      slots: [{ slotKey: 'connector', modId: 'posture-mod', rank: 1, polarity: 'omni' }],
    })
    expect(valid.errors).toEqual([])
    expect(valid.loadout.slots.find((slot) => slot.slotKey === 'connector')).toMatchObject({
      modId: 'posture-mod',
      rank: 1,
      polarity: 'omni',
    })
    expect(summarizeLoadout(target, valid.loadout)).toMatchObject({
      modCount: 1,
      capacityUsed: 2,
      capacityMax: 30,
      formaCount: 1,
    })

    const invalid = normalizeAndValidateLoadout(target, {
      slots: [{ slotKey: 'connector', modId: 'companion-normal', rank: 0, polarity: 'omni' }],
    })
    expect(invalid.errors.map((error) => error.code)).toContain('MOD_NOT_COMPATIBLE')
  })
})
