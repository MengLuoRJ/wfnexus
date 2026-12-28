import axios from 'axios'

const EXPERIENCE_SOURCE_LABEL_KEYS: Record<string, string> = {
  daily_checkin: 'settings.experience.sources.dailyCheckin',
  community_review: 'settings.experience.sources.communityReview',
  community_guide_recommender: 'settings.experience.sources.communityGuideRecommender',
  community_guide_creator: 'settings.experience.sources.communityGuideCreator',
  community_build: 'settings.experience.sources.communityBuild',
}

export function experienceSourceLabelKey(source: string): string | null {
  return EXPERIENCE_SOURCE_LABEL_KEYS[source] ?? null
}

export function isAlreadyCheckedInError(error: unknown): boolean {
  if (axios.isAxiosError(error)) {
    const code = (error.response?.data as { error?: { code?: string } } | undefined)?.error?.code
    if (code === 'ALREADY_CHECKED_IN') return true
    return error.response?.status === 409
  }
  return false
}

function toSupportedLocale(locale: string): string {
  return locale === 'en-US' ? 'en-US' : 'zh-CN'
}

export function formatExperienceDateTime(value: string | null | undefined, locale: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(toSupportedLocale(locale), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatCheckinDate(value: string | null | undefined, locale: string): string {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(toSupportedLocale(locale), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
