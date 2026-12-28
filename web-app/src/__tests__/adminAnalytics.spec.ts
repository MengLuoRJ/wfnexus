import { describe, expect, it } from 'vitest'
import type { DailyAnalytics } from '@/api/admin'
import { buildDailyVisitRows } from '@/lib/adminAnalytics'

describe('buildDailyVisitRows', () => {
  it('aggregates anonymous and authenticated visitors from daily segments', () => {
    const daily: DailyAnalytics[] = [
      {
        date: '2026-12-26',
        uniqueVisitors: 10,
        pageViews: 25,
        segments: [
          {
            platform: 'web',
            audience: 'anonymous',
            key: 'web:anonymous',
            uniqueVisitors: 4,
            pageViews: 9,
          },
          {
            platform: 'web',
            audience: 'authenticated',
            key: 'web:authenticated',
            uniqueVisitors: 3,
            pageViews: 8,
          },
          {
            platform: 'app_android',
            audience: 'anonymous',
            key: 'app_android:anonymous',
            uniqueVisitors: 2,
            pageViews: 5,
          },
          {
            platform: 'app_ios',
            audience: 'authenticated',
            key: 'app_ios:authenticated',
            uniqueVisitors: 1,
            pageViews: 3,
          },
        ],
      },
    ]

    expect(buildDailyVisitRows(daily)).toEqual([
      {
        date: '2026-12-26',
        total: 10,
        anonymous: 6,
        authenticated: 4,
        pageViews: 25,
      },
    ])
  })

  it('keeps empty daily ranges as zero rows', () => {
    const daily: DailyAnalytics[] = [
      { date: '2026-12-27', uniqueVisitors: 0, pageViews: 0, segments: [] },
    ]

    expect(buildDailyVisitRows(daily)).toEqual([
      { date: '2026-12-27', total: 0, anonymous: 0, authenticated: 0, pageViews: 0 },
    ])
    expect(buildDailyVisitRows([])).toEqual([])
  })
})
