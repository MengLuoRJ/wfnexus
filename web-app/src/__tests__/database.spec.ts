import { describe, expect, it } from 'vitest'
import {
  dropRarityColor,
  entityLinkTarget,
  formatDropChance,
  isArsenalCategory,
  isItemCategory,
  normalizeOptionalQuery,
  pageCountFor,
  parsePageQuery,
  totalFacetCount,
} from '@/lib/database'

describe('database helpers', () => {
  it('validates item categories', () => {
    expect(isItemCategory('warframes')).toBe(true)
    expect(isItemCategory('arcanes')).toBe(true)
    expect(isItemCategory('decorations')).toBe(false)
    expect(isItemCategory(null)).toBe(false)
  })

  it('identifies arsenal categories', () => {
    expect(isArsenalCategory('warframes')).toBe(true)
    expect(isArsenalCategory('primary')).toBe(true)
    expect(isArsenalCategory('secondary')).toBe(true)
    expect(isArsenalCategory('melee')).toBe(true)
    expect(isArsenalCategory('companions')).toBe(true)
    expect(isArsenalCategory('archwing')).toBe(false)
    expect(isArsenalCategory('arcanes')).toBe(false)
    expect(isArsenalCategory('gear')).toBe(false)
    expect(isArsenalCategory(null)).toBe(false)
  })

  it('parses page queries safely', () => {
    expect(parsePageQuery('3')).toBe(3)
    expect(parsePageQuery('12')).toBe(12)
    expect(parsePageQuery('0')).toBe(1)
    expect(parsePageQuery('-2')).toBe(1)
    expect(parsePageQuery('1.5')).toBe(1)
    expect(parsePageQuery('abc', 4)).toBe(4)
    expect(parsePageQuery(undefined)).toBe(1)
    expect(parsePageQuery(['2', '3'])).toBe(1)
    expect(parsePageQuery('999999999999999999999')).toBe(1)
  })

  it('normalizes optional query strings', () => {
    expect(normalizeOptionalQuery('  Ash  ')).toBe('Ash')
    expect(normalizeOptionalQuery('   ')).toBeNull()
    expect(normalizeOptionalQuery('')).toBeNull()
    expect(normalizeOptionalQuery(undefined)).toBeNull()
    expect(normalizeOptionalQuery(['Ash'])).toBeNull()
  })

  it('formats drop chances', () => {
    expect(formatDropChance(33.333)).toBe('33.33%')
    expect(formatDropChance(9.48)).toBe('9.48%')
    expect(formatDropChance(0.25)).toBe('0.25%')
    expect(formatDropChance(Number.NaN)).toBe('0%')
  })

  it('maps rarity keys to badge colors', () => {
    expect(dropRarityColor('Common')).toBe('neutral')
    expect(dropRarityColor('Uncommon')).toBe('info')
    expect(dropRarityColor('Rare')).toBe('warning')
    expect(dropRarityColor('Legendary')).toBe('secondary')
    expect(dropRarityColor('Unknown')).toBe('neutral')
  })

  it('maps drop entities to database links', () => {
    expect(entityLinkTarget({ kind: 'item', id: 'item-1' })).toEqual({
      name: 'codex-item-detail',
      params: { id: 'item-1' },
    })
    expect(entityLinkTarget({ kind: 'mod', id: 'mod-1' })).toEqual({
      name: 'codex-mod-detail',
      params: { id: 'mod-1' },
    })
    expect(entityLinkTarget({ kind: 'resource', id: 'res-1' })).toEqual({
      name: 'codex-resource-detail',
      params: { id: 'res-1' },
    })
  })

  it('sums facet counts and computes page counts', () => {
    expect(totalFacetCount([{ count: 12 }, { count: 8 }])).toBe(20)
    expect(totalFacetCount([])).toBe(0)
    expect(pageCountFor(0, 48)).toBe(1)
    expect(pageCountFor(1, 48)).toBe(1)
    expect(pageCountFor(48, 48)).toBe(1)
    expect(pageCountFor(49, 48)).toBe(2)
    expect(pageCountFor(1700, 10)).toBe(170)
  })
})
