import { describe, expect, it } from 'vitest'
import { damageIconColor, damageIconUrl, normalizeDamageKey } from '@/lib/damage'

describe('damage helpers', () => {
  it('maps damage keys to bundled official icons', () => {
    expect(damageIconUrl('puncture')).toBe('/codex/damage/puncture.png')
    expect(damageIconUrl('heat')).toBe('/codex/damage/heat.png')
    expect(damageIconUrl('toxin')).toBe('/codex/damage/toxin.png')
    expect(damageIconUrl('unknown')).toBeNull()
    expect(damageIconUrl(null)).toBeNull()
  })

  it('normalizes aliases and provides tint colors', () => {
    expect(normalizeDamageKey('Poison')).toBe('toxin')
    expect(normalizeDamageKey('Sentient')).toBe('tau')
    expect(normalizeDamageKey('Finisher')).toBe('true')
    expect(damageIconColor('heat')).toMatch(/^#/)
    expect(damageIconColor('unknown')).toMatch(/^#/)
  })
})
