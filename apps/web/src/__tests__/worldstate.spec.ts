import { describe, expect, it } from 'vitest'
import {
  clampPercent,
  clanWeeklyRewardPercents,
  computeClockOffset,
  factionColor,
  formatDuration,
  remainingMs,
  resolveCalendarDate,
  splitInvasionProgress,
} from '@/lib/worldstate'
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

  it('computes clan weekly reward percentages from contribution thresholds', () => {
    expect(
      clanWeeklyRewardPercents([
        { pointsRequired: 500 },
        { pointsRequired: 1000 },
        { pointsRequired: 1500 },
        { pointsRequired: 2000 },
      ]),
    ).toEqual([25, 50, 75, 100])
    expect(clanWeeklyRewardPercents([{ pointsRequired: null }, { pointsRequired: 0 }])).toEqual([
      null,
      null,
    ])
    expect(clanWeeklyRewardPercents([])).toEqual([])
    expect(clanWeeklyRewardPercents(null)).toEqual([])
  })

  it('splits invasion progress between attacker and defender', () => {
    expect(splitInvasionProgress(50)).toEqual({ attacker: 50, defender: 50, leader: null })
    expect(splitInvasionProgress(84)).toEqual({ attacker: 84, defender: 16, leader: 'attacker' })
    expect(splitInvasionProgress(-40)).toEqual({ attacker: 0, defender: 100, leader: 'defender' })
    expect(splitInvasionProgress(33.8)).toEqual({ attacker: 34, defender: 66, leader: 'defender' })
    expect(splitInvasionProgress(Number.NaN)).toEqual({ attacker: 0, defender: 100, leader: 'defender' })
  })

  it('resolves faction colors with fallback', () => {
    expect(factionColor('corpus')).toBe('#4a90e2')
    expect(factionColor('Grineer')).toBe('#d9534f')
    expect(factionColor('infested')).toBe('#5fb85f')
    expect(factionColor('unknown-faction')).toBe('#94a3b8')
    expect(factionColor(null)).toBe('#94a3b8')
  })

  it('maps elapsed season time onto the 1999 calendar', () => {
    const season = {
      activation: '2026-12-21T00:00:00.000Z',
      expiry: '2026-12-28T00:00:00.000Z',
      months: [4, 5, 6],
    }
    expect(resolveCalendarDate(season, Date.parse('2026-12-21T00:00:00.000Z'))).toEqual({
      date: '1999-04-01',
      month: 4,
      day: 1,
    })
    const midweek = resolveCalendarDate(season, Date.parse('2026-12-24T12:00:00.000Z'))
    expect(midweek?.date).toBe('1999-05-16')
    expect(midweek?.month).toBe(5)
    expect(resolveCalendarDate(season, Date.parse('2026-12-28T00:00:00.000Z'))).toEqual({
      date: '1999-06-30',
      month: 6,
      day: 30,
    })
    expect(resolveCalendarDate({ ...season, months: [] }, Date.now())).toBeNull()
    expect(resolveCalendarDate({ ...season, expiry: season.activation }, Date.now())).toBeNull()
  })
})
