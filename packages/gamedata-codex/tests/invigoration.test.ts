import { describe, expect, it } from 'vitest'
import { INVIGORATION_BUFFS } from '../src/build/invigoration.js'
import { validateInvigorationSnapshot } from '../src/validate.js'
import type { InvigorationSnapshot } from '../src/types.js'

function fixture(): InvigorationSnapshot {
  return {
    schemaVersion: 1,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-27T00:00:00.000Z',
    sources: [],
    sourceVersion: 'warframe-public-export-plus@test',
    poolHash: 'abc',
    pool: [
      {
        uniqueName: '/Lotus/Powersuits/Excalibur/ExcaliburBaseSuit',
        codename: 'Excalibur',
        nameEn: 'Excalibur',
        nameZh: 'Excalibur',
        imageUrl: null,
      },
      {
        uniqueName: '/Lotus/Powersuits/IronFrame/IronFrameBaseSuit',
        codename: 'Hildryn',
        nameEn: 'Hildryn',
        nameZh: 'Hildryn',
        imageUrl: null,
        suppressesEnergyBuffs: true,
      },
      {
        uniqueName: '/Lotus/Powersuits/Alchemist/AlchemistBaseSuit',
        codename: 'Lavoisier',
        nameEn: 'Lavos',
        nameZh: 'Lavos',
        imageUrl: null,
        suppressesEnergyBuffs: true,
      },
    ],
    buffs: INVIGORATION_BUFFS.map((buff) => ({ ...buff })),
  }
}

describe('invigoration snapshot', () => {
  it('has 9 offensive, 11 utility and 2 energy-based buffs', () => {
    expect(INVIGORATION_BUFFS.filter((buff) => buff.kind === 'offensive')).toHaveLength(9)
    expect(INVIGORATION_BUFFS.filter((buff) => buff.kind === 'utility')).toHaveLength(11)
    expect(INVIGORATION_BUFFS.filter((buff) => buff.energyBased).map((buff) => buff.uniqueName)).toEqual([
      '/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationEnergy',
      '/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationEnergyRegen',
    ])
    expect(new Set(INVIGORATION_BUFFS.map((buff) => buff.uniqueName)).size).toBe(INVIGORATION_BUFFS.length)
  })

  it('accepts a valid snapshot', () => {
    expect(validateInvigorationSnapshot(fixture())).toEqual([])
  })

  it('reports duplicate suits, non-base suits and missing no-energy warframes', () => {
    const bad = fixture()
    bad.pool[1] = { ...bad.pool[1]!, suppressesEnergyBuffs: undefined }
    bad.pool.push({ ...bad.pool[0]! })
    bad.pool[2] = { ...bad.pool[2]!, uniqueName: '/Lotus/Powersuits/Alchemist/Alchemist' }
    const errors = validateInvigorationSnapshot(bad)
    expect(errors.some((error) => error.includes('duplicate invigoration pool suit'))).toBe(true)
    expect(errors.some((error) => error.includes('not a base suit'))).toBe(true)
    expect(errors.some((error) => error.includes('missing /Lotus/Powersuits/Alchemist/AlchemistBaseSuit'))).toBe(true)
  })

  it('reports invalid buff counts and energy flags', () => {
    const bad = fixture()
    bad.buffs = bad.buffs.filter((buff) => !buff.energyBased)
    const errors = validateInvigorationSnapshot(bad)
    expect(errors.some((error) => error.includes('utility buffs expected 11'))).toBe(true)
    expect(errors.some((error) => error.includes('energy-based buffs'))).toBe(true)
  })
})
