import { http } from '@/api/http'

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

export async function fetchExperience(page = 1): Promise<ExperienceListDto> {
  const response = await http.get<ExperienceListDto>('/api/v1/experience', {
    params: { page },
  })
  return response.data
}

export async function fetchCheckins(page = 1): Promise<CheckinsDto> {
  const response = await http.get<CheckinsDto>('/api/v1/checkins', {
    params: { page },
  })
  return response.data
}

export async function fetchCheckinHeatmap(days = 365): Promise<CheckinHeatmapDto> {
  const response = await http.get<CheckinHeatmapDto>('/api/v1/checkins/heatmap', {
    params: { days },
  })
  return response.data
}

export async function createCheckin(): Promise<CheckinResultDto> {
  const response = await http.post<CheckinResultDto>('/api/v1/checkins')
  return response.data
}
