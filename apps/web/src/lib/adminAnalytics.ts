import type { DailyAnalytics } from '@/api/admin'

export interface VisitorTrendPoint {
  date: string
  total: number
  anonymous: number
  authenticated: number
}

export interface DailyVisitRow extends VisitorTrendPoint {
  pageViews: number
}

export function buildDailyVisitRows(daily: DailyAnalytics[]): DailyVisitRow[] {
  return daily.map((day) => {
    let anonymous = 0
    let authenticated = 0
    for (const segment of day.segments) {
      if (segment.audience === 'anonymous') anonymous += segment.uniqueVisitors
      else authenticated += segment.uniqueVisitors
    }
    return {
      date: day.date,
      total: day.uniqueVisitors,
      anonymous,
      authenticated,
      pageViews: day.pageViews,
    }
  })
}
