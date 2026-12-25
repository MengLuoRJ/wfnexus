/**
 * Public API contract types for the `experience` module.
 * Generated from wfnexus-server/src/public-api/experience.ts — do not edit by hand.
 */

export interface ExperienceItemDto {
  id: string
  amount: number
  source: string
  createdAt: string
}

export interface ExperienceListDto {
  totalXp: number
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: ExperienceItemDto[]
  serverTime: string
}

export interface CheckinItemDto {
  id: string
  checkinDate: string
  xpAwarded: number
  createdAt: string
}

export interface CheckinsDto {
  today: string
  checkedIn: boolean
  rewardXp: number
  nextResetAt: string
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CheckinItemDto[]
  serverTime: string
}

export interface CheckinHeatmapDto {
  startDate: string
  endDate: string
  days: number
  checkedDates: string[]
  total: number
  serverTime: string
}

export interface CheckinResultDto {
  checkin: CheckinItemDto
  totalXp: number
  checkedIn: true
  today: string
  nextResetAt: string
  serverTime: string
}
