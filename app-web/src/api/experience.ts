import { http } from '@/api/http'
import type {
  CheckinHeatmapDto,
  CheckinResultDto,
  CheckinsDto,
  ExperienceListDto,
  PointsHistoryDto,
  PrestigeHistoryDto,
} from '@wfnexus/api-schema/experience'
export type * from '@wfnexus/api-schema/experience'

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

export async function fetchPrestigeHistory(page = 1): Promise<PrestigeHistoryDto> {
  const response = await http.get<PrestigeHistoryDto>('/api/v1/prestige', {
    params: { page },
  })
  return response.data
}

export async function fetchPointsHistory(page = 1): Promise<PointsHistoryDto> {
  const response = await http.get<PointsHistoryDto>('/api/v1/points', {
    params: { page },
  })
  return response.data
}
