import { describe, expect, it } from 'vitest'
import {
  CODEX_CATEGORY_ICONS,
  CODEX_CATEGORY_KEYS,
  CODEX_CATEGORY_ROUTES,
  MAX_SCANNED_COUNT,
  clampScannedCount,
  formatResistanceModifier,
  isCodexRouteName,
  parseScannedCount,
} from '@/lib/codex'

describe('codex helpers', () => {
  it('defines a route and icon for every category', () => {
    expect(CODEX_CATEGORY_KEYS).toEqual([
      'enemies',
      'fish',
      'conservation',
      'objects',
      'lore',
      'quests',
    ])
    for (const category of CODEX_CATEGORY_KEYS) {
      expect(CODEX_CATEGORY_ROUTES[category]).toBe(`codex-${category}`)
      expect(CODEX_CATEGORY_ICONS[category]).toMatch(/^i-lucide-/)
    }
  })

  it('recognizes codex route names', () => {
    expect(isCodexRouteName('codex-enemies')).toBe(true)
    expect(isCodexRouteName('codex-quests')).toBe(true)
    expect(isCodexRouteName('codex')).toBe(false)
    expect(isCodexRouteName('items')).toBe(false)
    expect(isCodexRouteName(undefined)).toBe(false)
  })

  it('clamps and validates scanned counts', () => {
    expect(clampScannedCount(-5)).toBe(0)
    expect(clampScannedCount(12.9)).toBe(12)
    expect(clampScannedCount(Number.NaN)).toBe(0)
    expect(clampScannedCount(MAX_SCANNED_COUNT + 10)).toBe(MAX_SCANNED_COUNT)
    expect(parseScannedCount(0)).toBe(0)
    expect(parseScannedCount(9999)).toBe(9999)
    expect(parseScannedCount(-1)).toBeNull()
    expect(parseScannedCount(10000)).toBeNull()
    expect(parseScannedCount(Number.NaN)).toBeNull()
  })

  it('formats resistance modifiers as percentages', () => {
    expect(formatResistanceModifier(0.75)).toBe('75%')
    expect(formatResistanceModifier(1.5)).toBe('150%')
    expect(formatResistanceModifier(0)).toBe('0%')
    expect(formatResistanceModifier(0.3333)).toBe('33.3%')
    expect(formatResistanceModifier(Number.NaN)).toBe('—')
  })
})
