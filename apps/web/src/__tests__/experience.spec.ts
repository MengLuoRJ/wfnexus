import { describe, expect, it } from 'vitest'
import {
  experienceSourceLabelKey,
  formatCheckinDate,
  formatExperienceDateTime,
  isAlreadyCheckedInError,
} from '@/lib/experience'

describe('experience helpers', () => {
  it('maps known experience sources and falls back for unknown ones', () => {
    expect(experienceSourceLabelKey('daily_checkin')).toBe('settings.experience.sources.dailyCheckin')
    expect(experienceSourceLabelKey('featured_guide')).toBeNull()
  })

  it('formats experience timestamps and returns empty string for invalid input', () => {
    expect(formatExperienceDateTime(null, 'zh-CN')).toBe('')
    expect(formatExperienceDateTime('not-a-date', 'en-US')).toBe('')
    const zh = formatExperienceDateTime('2026-12-22T12:00:00.000Z', 'zh-CN')
    expect(zh).toMatch(/2026/)
    const en = formatExperienceDateTime('2026-12-22T12:00:00.000Z', 'en-US')
    expect(en).toMatch(/2026/)
  })

  it('formats UTC check-in dates without shifting the day', () => {
    expect(formatCheckinDate('2026-12-22', 'en-US')).toBe('Dec 22, 2026')
    expect(formatCheckinDate('2026-12-22', 'zh-CN')).toContain('2026')
    expect(formatCheckinDate('', 'en-US')).toBe('')
  })

  it('detects duplicate check-in errors', () => {
    const conflict = {
      isAxiosError: true,
      response: { status: 409, data: { error: { code: 'ALREADY_CHECKED_IN' } } },
    }
    expect(isAlreadyCheckedInError(conflict)).toBe(true)
    expect(isAlreadyCheckedInError(new Error('boom'))).toBe(false)
  })
})
