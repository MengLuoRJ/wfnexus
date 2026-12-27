import { describe, expect, it } from 'vitest'
import { hashId, sha1Hex, sha256Hex } from '../src/util/hash.js'

describe('hash helpers', () => {
  it('derives stable ids from official uniqueName', () => {
    expect(hashId('item', '/Lotus/Powersuits/Ninja/Ninja')).toBe('item-ninja-519e3c7f')
    expect(hashId('mod', '/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod')).toMatch(
      /^mod-weapon-damage-amount-mod-[0-9a-f]{8}$/,
    )
    expect(hashId('item', '/Lotus/Powersuits/Ninja/Ninja')).toBe(
      hashId('item', '/Lotus/Powersuits/Ninja/Ninja'),
    )
  })

  it('returns hex digests of requested length', () => {
    expect(sha1Hex('/Lotus/Types/Enemies/Test', 12)).toMatch(/^[0-9a-f]{12}$/)
    expect(sha256Hex('abc')).toHaveLength(64)
  })
})
