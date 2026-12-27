import { describe, expect, it } from 'vitest'
import {
  cleanOfficialName,
  cleanOfficialZhDescription,
  cleanOfficialZhName,
  cleanText,
  finiteNumber,
  humanizeVariant,
  normalizeName,
  roundChance,
} from '../src/util/text.js'

describe('text utilities', () => {
  it('cleans official zh names with English annotations', () => {
    expect(cleanOfficialZhName('布莱顿 Prime （英文：BRATON PRIME）')).toBe('布莱顿 Prime')
    expect(cleanOfficialZhName('布莱顿 Prime (英文: BRATON PRIME)')).toBe('布莱顿 Prime')
    expect(cleanOfficialZhName('Ash')).toBe('Ash')
    expect(cleanOfficialZhName('<ARCHWING> 圣使')).toBe('圣使')
    expect(cleanOfficialName('<ARCHWING> Amesha')).toBe('Amesha')
    expect(cleanOfficialZhDescription('（英文：BRATON PRIME）布莱顿是一把步枪。')).toBe('布莱顿是一把步枪。')
    expect(cleanOfficialZhDescription('（英文：ASH）')).toBe('')
  })

  it('cleans Warframe rich text markup', () => {
    expect(cleanText('<DT_SLASH_COLOR>Cut &amp; slash</DT_SLASH_COLOR>\r\nline')).toBe(
      'Cut & slash\nline',
    )
  })

  it('normalizes names and numbers', () => {
    expect(normalizeName('  Ash Prime  ')).toBe('ash prime')
    expect(finiteNumber('12.5')).toBe(12.5)
    expect(finiteNumber('abc')).toBeNull()
    expect(finiteNumber(undefined)).toBeNull()
    expect(roundChance(25.333333)).toBe(25.33)
    expect(humanizeVariant('/Lotus/Types/Enemies/FooBarAgent')).toBe('Foo Bar Agent')
  })
})
