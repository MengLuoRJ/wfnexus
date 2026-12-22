import { describe, expect, it } from 'vitest'
import { clampPercent, computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { toWorldStateLang } from '@/api/worldstate'

const units = { d: 'd', h: 'h', m: 'm', s: 's' }

describe('worldstate helpers', () => {
  it('maps app locales to API languages', () => {
    expect(toWorldStateLang('zh-CN')).toBe('zh-CN')
    expect(toWorldStateLang('en-US')).toBe('en')
  })

  it('formats durations using at most two units', () => {
    expect(formatDuration(-5000, units)).toBe('0s')
    expect(formatDuration(45_000, units)).toBe('45s')
    expect(formatDuration(125_000, units)).toBe('2m 5s')
    expect(formatDuration(3_665_000, units)).toBe('1h 1m')
    expect(formatDuration(90_000_000, units)).toBe('1d 1h')
  })

  it('computes clock offset from server time', () => {
    const clientNow = Date.parse('2026-12-21T15:16:47.000Z')
    expect(computeClockOffset('2026-12-21T15:16:52.000Z', clientNow)).toBe(5000)
    expect(computeClockOffset('invalid', clientNow)).toBe(0)
  })

  it('computes remaining time', () => {
    const now = Date.parse('2026-12-21T15:16:47.000Z')
    expect(remainingMs('2026-12-21T16:16:47.000Z', now)).toBe(3_600_000)
    expect(remainingMs('2026-12-21T14:00:00.000Z', now)).toBeLessThan(0)
    expect(remainingMs(null, now)).toBeNull()
    expect(remainingMs('invalid', now)).toBeNull()
  })

  it('clamps percentages', () => {
    expect(clampPercent(-10)).toBe(0)
    expect(clampPercent(42.6)).toBe(43)
    expect(clampPercent(150)).toBe(100)
    expect(clampPercent(Number.NaN)).toBe(0)
  })
})
