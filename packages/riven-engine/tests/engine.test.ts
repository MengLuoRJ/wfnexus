import { describe, expect, it } from 'vitest'
import {
  RivenEngineError,
  analyzeRiven,
  availableStatsForSign,
  buildRivenTable,
  displayValue,
  formatDisplay,
  rangeValue,
  resolveRivenConfig,
} from '../src/index'
import { FIXTURE_DATA } from './fixture'

function expectError(run: () => unknown, code: string): void {
  try {
    run()
    throw new Error(`Expected RivenEngineError ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(RivenEngineError)
    expect((error as RivenEngineError).code).toBe(code)
  }
}

describe('riven engine ranges', () => {
  it('matches the community reference ranges for ordinary and faction stats', () => {
    const crit = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'critChance')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '+',
      8,
      1.2,
    )
    expect([crit.fromText, crit.toText]).toEqual(['+200.5%', '+245.0%'])
    expect(formatDisplay({ id: 'critChance', unit: 'pct' }, displayValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'multishot')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '+',
      0,
      8,
      1.2,
    ))).toBe('+120.3%')

    const ammo = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'ammoMax')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '-',
      8,
      1.2,
    )
    expect([ammo.fromText, ammo.toText]).toEqual(['-26.7%', '-32.6%'])
    expect([ammo.loText, ammo.hiText]).toEqual(['-32.6%', '-26.7%'])

    const faction = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'grineer')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '+',
      8,
      1.2,
    )
    expect([faction.fromText, faction.toText]).toEqual(['×1.60', '×1.74'])
  })

  it('builds the available stat table for a weapon', () => {
    const rows = buildRivenTable(FIXTURE_DATA, 'braton', '++-', 8)
    expect(rows).toHaveLength(12)
    expect(rows.find((row) => row.statId === 'heat')?.negative).toBeNull()
    expect(rows.find((row) => row.statId === 'range')).toBeUndefined()
    const noNeg = buildRivenTable(FIXTURE_DATA, 'braton', '++', 8)
    expect(noNeg.every((row) => row.negative === null)).toBe(true)
  })

  it('filters rollable stats and validates selections', () => {
    const braton = FIXTURE_DATA.weapons.find((weapon) => weapon.id === 'braton')!
    expect(availableStatsForSign(FIXTURE_DATA.stats, braton, '+').map((stat) => stat.id)).toContain('heat')
    expect(availableStatsForSign(FIXTURE_DATA.stats, braton, '+').map((stat) => stat.id)).not.toContain('range')

    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: '', shape: '++-', rank: 8, pos: [], neg: null }), 'INVALID_WEAPON')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'nope', shape: '++-', rank: 8, pos: [], neg: null }), 'WEAPON_NOT_FOUND')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: 'xx', rank: 8, pos: [], neg: null }), 'INVALID_SHAPE')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 9, pos: [], neg: null }), 'INVALID_RANK')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 1.5, pos: [], neg: null }), 'INVALID_RANK')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['critChance', 'critChance'], neg: null }), 'DUPLICATE_STAT')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['heat', 'heat'], neg: null }), 'DUPLICATE_STAT')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['critChance'], neg: 'critChance' }), 'DUPLICATE_STAT')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['range'], neg: null }), 'STAT_NOT_AVAILABLE')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'nikana', shape: '++-', rank: 8, pos: ['multishot'], neg: null }), 'STAT_NOT_AVAILABLE')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['critChance', 'multishot', 'damage'], neg: null }), 'TOO_MANY_POSITIVES')
    expectError(() => resolveRivenConfig(FIXTURE_DATA, { weapon: 'braton', shape: '++-', rank: 8, pos: ['critChance'], neg: 'critChance,multishot' }), 'TOO_MANY_NEGATIVES')
  })
})

describe('riven roll quality', () => {
  it('defaults values to the favorable end and grades roll quality', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: 'ammoMax',
    })
    expect(result.positives.map((stat) => stat.valueText)).toEqual(['+245.0%', '+147.0%'])
    expect(result.negative?.valueText).toBe('-26.7%')
    expect(result.positives.every((stat) => stat.valueSource === 'default')).toBe(true)
    expect(result.positives.every((stat) => stat.qualityPct === 10)).toBe(true)
    expect(result.negative?.qualityPct).toBe(10)
    expect(result.quality).toMatchObject({ overallGrade: 'S', curseScoring: 'mild' })
    expect(result.quality.overallPct).toBeCloseTo(10, 6)
  })

  it('scores roll position and flips curse scoring', () => {
    const critRange = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'critChance')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '+',
      8,
      1.2,
    )
    const multiRange = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'multishot')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '+',
      8,
      1.2,
    )
    const ammoRange = rangeValue(
      FIXTURE_DATA.stats.find((stat) => stat.id === 'ammoMax')!,
      'rifle',
      FIXTURE_DATA.shapes.find((shape) => shape.key === '++-')!,
      '-',
      8,
      1.2,
    )
    const mild = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: 'ammoMax',
      values: {
        critChance: critRange.lo,
        multishot: (multiRange.lo + multiRange.hi) / 2,
        ammoMax: ammoRange.hi,
      },
    })
    expect(mild.positives[0]?.qualityPct).toBeCloseTo(-10, 6)
    expect(mild.positives[0]?.grade).toBe('F')
    expect(mild.positives[1]?.qualityPct).toBeCloseTo(0, 6)
    expect(mild.positives[1]?.grade).toBe('B')
    expect(mild.negative?.qualityPct).toBeCloseTo(10, 6)
    expect(mild.quality.overallPct).toBeCloseTo(0, 6)
    expect(mild.quality.overallGrade).toBe('B')

    const harsh = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: 'ammoMax',
      values: { ammoMax: ammoRange.lo },
    })
    expect(harsh.negative?.qualityPct).toBeCloseTo(-10, 6)

    const sizeScored = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: 'ammoMax',
      values: { ammoMax: ammoRange.lo },
      curseScoring: 'size',
    })
    expect(sizeScored.negative?.qualityPct).toBeCloseTo(10, 6)
  })

  it('clamps out-of-range input values', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance'],
      neg: null,
      values: { critChance: 9999 },
    })
    expect(result.positives[0]).toMatchObject({
      valueSource: 'clamped',
      valueText: '+245.0%',
      qualityPct: 10,
    })
  })
})

describe('riven damage model', () => {
  it('computes single shot, burst and sustained DPS for guns', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: null,
    })
    const bands = result.metrics.bare
    expect(result.metrics.supported).toBe(true)
    expect(result.metrics.kind).toBe('gun')
    expect(bands.map((band) => band.id)).toEqual(['single', 'burst', 'sustained'])

    const crit = result.positives.find((stat) => stat.statId === 'critChance')!
    const multi = result.positives.find((stat) => stat.statId === 'multishot')!
    const critChance = 0.12 * (1 + crit.value / 100)
    const multishot = 1 * (1 + multi.value / 100)
    const single = 35 * (1 + critChance) * multishot
    const burst = single * 9.583334
    const sustained = (single * 75) / (75 / 9.583334 + 2.1500001)
    const singleBand = bands.find((band) => band.id === 'single')!
    expect(singleBand.current / single).toBeCloseTo(1, 3)
    expect(singleBand.baseline).toBeCloseTo(35 * 1.12, 6)
    expect(singleBand.upliftPct).toBeCloseTo(((singleBand.current - singleBand.baseline) / singleBand.baseline) * 100, 6)
    expect(bands.find((band) => band.id === 'burst')!.current / burst).toBeCloseTo(1, 3)
    expect(bands.find((band) => band.id === 'sustained')!.current / sustained).toBeCloseTo(1, 3)
    expect(result.effective.base?.damagePerShot).toBeCloseTo(39.2, 6)
    expect(result.effective.base?.burstDps).toBeCloseTo(39.2 * 9.583334, 4)
  })

  it('enumerates theoretical minimum and maximum DPS across riven endpoints', () => {
    const defaults = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: null,
    })
    const crit = defaults.positives[0]!
    const multi = defaults.positives[1]!
    const defaultSingle = defaults.metrics.bare.find((band) => band.id === 'single')!
    expect(defaultSingle.current).toBeCloseTo(defaultSingle.max, 6)
    expect(defaultSingle.positionPct).toBeCloseTo(100, 6)
    expect(defaultSingle.min).toBeLessThan(defaultSingle.max)

    const worst = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: ['critChance', 'multishot'],
      neg: null,
      values: { critChance: crit.range.lo, multishot: multi.range.lo },
    })
    const worstSingle = worst.metrics.bare.find((band) => band.id === 'single')!
    expect(worstSingle.current).toBeCloseTo(worstSingle.min, 6)
    expect(worstSingle.positionPct).toBeCloseTo(0, 6)
    expect(worstSingle.max).toBeCloseTo(defaultSingle.current, 6)
  })

  it('handles melee light/heavy attacks and the heavy crit quirk', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'nikana',
      shape: '++',
      rank: 8,
      pos: ['critChance', 'damage'],
      neg: null,
    })
    expect(result.metrics.kind).toBe('melee')
    expect(result.metrics.bare.map((band) => band.id)).toEqual(['lightHit', 'lightDps', 'heavyHit'])
    const crit = result.positives.find((stat) => stat.statId === 'critChance')!
    const damage = result.positives.find((stat) => stat.statId === 'damage')!
    const critChance = 0.22 * (1 + crit.value / 100)
    const heavyCritChance = 0.22 * (1 + (crit.value * 2) / 100)
    expect(result.effective.current?.critChance).toBeCloseTo(critChance, 6)
    expect(result.effective.current?.heavyCritChance).toBeCloseTo(heavyCritChance, 6)
    expect(result.effective.current?.heavyCritChance!).toBeGreaterThan(result.effective.current!.critChance)
    const damageMult = 1 + damage.value / 100
    const heavyExpected = 1 + heavyCritChance * (2 - 1)
    expect(result.effective.current?.heavyHitDamage).toBeCloseTo(940 * damageMult * heavyExpected, 4)
    expect(result.metrics.bare.find((band) => band.id === 'heavyHit')!.current).toBeCloseTo(
      result.effective.current!.heavyHitDamage!,
      6,
    )
  })

  it('doubles riven fire rate on bows and applies mod bow penalties', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'dread',
      shape: '++',
      rank: 8,
      pos: ['fireRate'],
      neg: null,
    })
    const fireRate = result.positives[0]!
    expect(result.effective.current?.fireRate).toBeCloseTo(1 * (1 + (fireRate.value * 2) / 100), 6)
    expect(fireRate.quirks).toEqual(['bow'])

    const withMod = analyzeRiven(FIXTURE_DATA, {
      weapon: 'dread',
      shape: '++',
      rank: 8,
      pos: ['fireRate'],
      neg: null,
      loadout: [{ id: 'criticalDelay', rank: 1 }],
    })
    expect(withMod.effective.loadoutCurrent?.fireRate).toBeCloseTo(
      1 * (1 + (fireRate.value * 2) / 100 - 0.4),
      6,
    )
  })

  it('reports unsupported weapons without fabricating base stats', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'zaw-strike',
      shape: '++',
      rank: 8,
      pos: ['damage', 'critChance'],
      neg: null,
    })
    expect(result.metrics).toMatchObject({
      supported: false,
      unsupportedReason: 'no-base-stats',
      kind: 'melee',
      bare: [],
    })
    expect(result.effective).toEqual({ base: null, current: null })
    expect(result.warnings).toContainEqual({ code: 'unsupported-base-stats' })
    expect(result.positives).toHaveLength(2)
    expect(result.quality.overallGrade).toBe('S')
  })

  it('reports non-modeled stats and faction target warnings', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++-',
      rank: 8,
      pos: ['statusChance', 'grineer'],
      neg: 'ammoMax',
    })
    expect(result.notModeledStats).toEqual(['statusChance', 'ammoMax'])
    expect(result.warnings).toContainEqual({ code: 'faction-target-not-selected', statId: 'grineer' })
    expect(result.effective.current?.statusChance).toBeGreaterThan(0.26)
  })
})

describe('riven loadout simulation', () => {
  it('adds mods, arcanes and custom buffs into the same additive groups', () => {
    const base = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: ['damage', 'multishot'],
      neg: null,
    })
    const withLoadout = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: ['damage', 'multishot'],
      neg: null,
      loadout: [
        { id: 'serration', rank: 2 },
        { id: 'splitChamber', rank: 1 },
      ],
    })
    expect(withLoadout.metrics.loadout).toBeDefined()
    const baseBare = base.metrics.bare.find((band) => band.id === 'single')!
    const loadoutBare = withLoadout.metrics.bare.find((band) => band.id === 'single')!
    const loadoutBand = withLoadout.metrics.loadout!.find((band) => band.id === 'single')!
    expect(loadoutBand.baseline / loadoutBare.baseline).toBeCloseTo(2.65 * 1.9, 4)
    expect(loadoutBand.upliftPct).toBeLessThan(baseBare.upliftPct)
    expect(withLoadout.loadoutApplied).toEqual([
      { id: 'serration', kind: 'mod', rank: 2, stacks: 1 },
      { id: 'splitChamber', kind: 'mod', rank: 1, stacks: 1 },
    ])
  })

  it('supports stacking mods and arcanes', () => {
    const full = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: [],
      neg: null,
      loadout: [
        { id: 'galvanizedChamber', rank: 1, stacks: 5 },
        { id: 'primaryMerciless', rank: 1, stacks: 12 },
        { id: 'arcaneAvenger', rank: 1 },
      ],
    })
    expect(full.effective.loadoutCurrent?.multishot).toBeCloseTo(1 + (80 + 30 * 5) / 100, 6)
    expect(full.effective.loadoutCurrent?.critChance).toBeCloseTo(0.12 + 0.45, 6)
    const loadoutBare = full.metrics.loadout!.find((band) => band.id === 'single')!.baseline
    const base = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: [],
      neg: null,
    }).metrics.bare.find((band) => band.id === 'single')!.baseline
    const damageMult = 1 + (30 * 12) / 100
    expect(loadoutBare / base).toBeCloseTo((damageMult * 3.3 * (1 + 0.57)) / 1.12, 3)

    const partial = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: [],
      neg: null,
      loadout: [{ id: 'galvanizedChamber', rank: 1, stacks: 2 }],
    })
    expect(partial.effective.loadoutCurrent?.multishot).toBeCloseTo(1 + (80 + 30 * 2) / 100, 6)
  })

  it('applies custom buffs and target faction bonuses', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'braton',
      shape: '++',
      rank: 8,
      pos: ['grineer'],
      neg: null,
      faction: 'grineer',
      customBuffs: { damagePct: 100, elementPct: 50, critChanceFlat: 15 },
    })
    expect(result.metrics.loadout).toBeDefined()
    expect(result.warnings.find((warning) => warning.code === 'faction-target-not-selected')).toBeUndefined()
    const grineer = result.positives[0]!
    const factionBonus = (grineer.value - 1) * 100
    expect(result.effective.loadoutCurrent?.factionMultiplier).toBeCloseTo(1 + factionBonus / 100, 6)
    expect(result.metrics.bare.find((band) => band.id === 'single')!.upliftPct).toBe(0)
    expect(result.metrics.loadout!.find((band) => band.id === 'single')!.upliftPct).toBeGreaterThan(0)
    expect(result.effective.loadoutCurrent?.critChance).toBeCloseTo(0.12 + 0.15, 6)
    expect(result.effective.loadoutCurrent?.damagePerProjectile).toBeCloseTo(
      35 * 2 * 1.5 * (1 + factionBonus / 100),
      4,
    )
  })

  it('warns on loadout options that do not apply to the weapon class', () => {
    const result = analyzeRiven(FIXTURE_DATA, {
      weapon: 'nikana',
      shape: '++',
      rank: 8,
      pos: ['damage'],
      neg: null,
      loadout: [{ id: 'serration', rank: 2 }],
    })
    expect(result.warnings).toContainEqual({ code: 'loadout-not-applicable', loadoutId: 'serration' })
    expect(result.loadoutApplied).toEqual([])
    expectError(
      () =>
        analyzeRiven(FIXTURE_DATA, {
          weapon: 'braton',
          shape: '++',
          rank: 8,
          pos: ['damage'],
          neg: null,
          loadout: [{ id: 'missing', rank: 1 }],
        }),
      'INVALID_LOADOUT',
    )
  })
})
