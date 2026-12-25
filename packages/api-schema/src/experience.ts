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
  totalPrestige: number
  totalPoints: number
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
  pointsAwarded: number
  streak: number
  createdAt: string
}

export interface CheckinsDto {
  today: string
  checkedIn: boolean
  rewardXp: number
  rewardPoints: number
  totalPoints: number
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
  totalPoints: number
  pointsAwarded: number
  streak: number
  checkedIn: true
  today: string
  nextResetAt: string
  serverTime: string
}

export interface RewardHistoryItemDto {
  id: string
  amount: number
  source: string
  createdAt: string
}

export interface PrestigeHistoryDto {
  totalPrestige: number
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: RewardHistoryItemDto[]
  serverTime: string
}

export interface PointsHistoryDto {
  totalPoints: number
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: RewardHistoryItemDto[]
  serverTime: string
}
