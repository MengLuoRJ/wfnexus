import axios from 'axios'
import { http } from '@/api/http'
import type { SubmissionAuditDto } from '@/api/audit'
import type {
  CommunityBuildCreateInput,
  CommunityBuildDto,
  CommunityBuildStatus,
  CommunityBuildUpdateInput,
  CommunityBuildValidationError,
  CommunityBuildsListDto,
  CommunityCommentDto,
  CommunityCommentTargetKind,
  CommunityCommentsListDto,
  CommunityErrorInfo,
  CommunityFeedSort,
  CommunityGuideCreateInput,
  CommunityGuideDto,
  CommunityGuideUpdateInput,
  CommunityGuidesListDto,
  CommunityLang,
  CommunityLikeInput,
  CommunityLikeStateDto,
  CommunityRealm,
  CommunityReportCreateInput,
  CommunityReportDto,
  CommunityReportsListDto,
  CommunityReviewActionInput,
  CommunityReviewCreateInput,
  CommunityReviewDto,
  CommunityReviewStatus,
  CommunityReviewUpdateInput,
  CommunityReviewsListDto,
  CommunityTargetKind,
  CommunityTargetSearchListDto,
  SimulatorConfigDto,
  SimulatorTargetsListDto,
} from '@wfnexus/api-schema/community'
export type * from '@wfnexus/api-schema/community'

export type AdminCommunityBuildDto = CommunityBuildDto & {
  submissionAudit?: SubmissionAuditDto | null
}
export type AdminCommunityGuideDto = CommunityGuideDto & {
  submissionAudit?: SubmissionAuditDto | null
}
export type AdminCommunityReviewDto = CommunityReviewDto & {
  submissionAudit?: SubmissionAuditDto | null
}
export type AdminCommunityReportTargetDto = NonNullable<CommunityReportDto['target']> & {
  submissionAudit?: SubmissionAuditDto | null
}
export type AdminCommunityReportDto = Omit<CommunityReportDto, 'target'> & {
  submissionAudit?: SubmissionAuditDto | null
  target: AdminCommunityReportTargetDto | null
}
export interface AdminCommunityBuildsListDto extends Omit<CommunityBuildsListDto, 'items'> {
  items: AdminCommunityBuildDto[]
}
export interface AdminCommunityGuidesListDto extends Omit<CommunityGuidesListDto, 'items'> {
  items: AdminCommunityGuideDto[]
}
export interface AdminCommunityReviewsListDto extends Omit<CommunityReviewsListDto, 'items'> {
  items: AdminCommunityReviewDto[]
}
export interface AdminCommunityReportsListDto extends Omit<CommunityReportsListDto, 'items'> {
  items: AdminCommunityReportDto[]
}

export function getCommunityErrorInfo(error: unknown): CommunityErrorInfo {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          error?: {
            code?: string
            message?: string
            details?: { errors?: CommunityBuildValidationError[] }
          }
        }
      | undefined
    return {
      status: error.response?.status,
      code: data?.error?.code,
      message: data?.error?.message ?? error.message,
      errors: data?.error?.details?.errors,
    }
  }
  if (error instanceof Error) return { message: error.message }
  return { message: '' }
}

export interface CommunityReportStats {
  total: number
  open: number
  resolved: number
  dismissed: number
}

export interface CommunityReviewStats {
  total: number
  pending: number
  approved: number
  rejected: number
  hidden: number
}

export interface CommunityBuildStats extends CommunityReviewStats {
  draft: number
}

export interface CommunityModerationStatsDto {
  realm: CommunityRealm
  reports: CommunityReportStats
  reviews: CommunityReviewStats
  guides: CommunityReviewStats
  builds: CommunityBuildStats
}

export const communityKeys = {
  root: ['community'] as const,
  simulatorConfig: (realm: CommunityRealm, lang: CommunityLang, itemId: string) =>
    ['community', 'simulator', 'config', realm, lang, itemId] as const,
  simulatorTargets: (
    realm: CommunityRealm,
    lang: CommunityLang,
    q: string,
    category: string | null,
    page: number,
  ) => ['community', 'simulator', 'targets', realm, lang, q, category ?? 'all', page] as const,
  targetSearch: (realm: CommunityRealm, lang: CommunityLang, q: string, kind: string | null) =>
    ['community', 'target-search', realm, lang, q, kind ?? 'all'] as const,
  builds: (
    realm: CommunityRealm,
    lang: CommunityLang,
    filters: {
      q?: string
      targetId?: string
      category?: string | null
      sort?: CommunityFeedSort
      page: number
    },
  ) =>
    [
      'community',
      'builds',
      realm,
      lang,
      filters.q ?? '',
      filters.targetId ?? '',
      filters.category ?? 'all',
      filters.sort ?? 'new',
      filters.page,
    ] as const,
  myBuilds: (realm: CommunityRealm, lang: CommunityLang, page: number) =>
    ['community', 'builds', 'mine', realm, lang, page] as const,
  build: (realm: CommunityRealm, lang: CommunityLang, id: string) =>
    ['community', 'build', realm, lang, id] as const,
  guides: (
    realm: CommunityRealm,
    lang: CommunityLang,
    filters: {
      q?: string
      targetKind?: string | null
      targetId?: string
      sort?: CommunityFeedSort
      page: number
    },
  ) =>
    [
      'community',
      'guides',
      realm,
      lang,
      filters.q ?? '',
      filters.targetKind ?? 'all',
      filters.targetId ?? '',
      filters.sort ?? 'new',
      filters.page,
    ] as const,
  myGuides: (realm: CommunityRealm, lang: CommunityLang, page: number) =>
    ['community', 'guides', 'mine', realm, lang, page] as const,
  guide: (realm: CommunityRealm, lang: CommunityLang, id: string) =>
    ['community', 'guide', realm, lang, id] as const,
  reviews: (
    realm: CommunityRealm,
    lang: CommunityLang,
    targetKind: CommunityTargetKind,
    targetId: string,
    page: number,
  ) => ['community', 'reviews', realm, lang, targetKind, targetId, page] as const,
  comments: (
    realm: CommunityRealm,
    lang: CommunityLang,
    targetKind: CommunityCommentTargetKind,
    targetId: string,
    page: number,
  ) => ['community', 'comments', realm, lang, targetKind, targetId, page] as const,
  adminStats: (realm: CommunityRealm) => ['community', 'admin', 'stats', realm] as const,
  adminReports: (realm: CommunityRealm, lang: CommunityLang, status: string, page: number) =>
    ['community', 'admin', 'reports', realm, lang, status, page] as const,
  adminReviews: (
    realm: CommunityRealm,
    lang: CommunityLang,
    status: string,
    q: string,
    page: number,
  ) => ['community', 'admin', 'reviews', realm, lang, status, q, page] as const,
  adminGuides: (
    realm: CommunityRealm,
    lang: CommunityLang,
    status: string,
    q: string,
    page: number,
  ) => ['community', 'admin', 'guides', realm, lang, status, q, page] as const,
  adminBuilds: (
    realm: CommunityRealm,
    lang: CommunityLang,
    status: string,
    q: string,
    page: number,
  ) => ['community', 'admin', 'builds', realm, lang, status, q, page] as const,
}

export async function fetchSimulatorConfig(params: {
  realm: CommunityRealm
  lang: CommunityLang
  itemId: string
}): Promise<SimulatorConfigDto> {
  const { data } = await http.get<SimulatorConfigDto>('/api/v1/community/simulator/config', {
    params,
  })
  return data
}

export async function fetchSimulatorTargets(params: {
  realm: CommunityRealm
  lang: CommunityLang
  q?: string
  category?: string | null
  page?: number
}): Promise<SimulatorTargetsListDto> {
  const { data } = await http.get<SimulatorTargetsListDto>('/api/v1/community/simulator/targets', {
    params,
  })
  return data
}

export async function searchCommunityTargets(params: {
  realm: CommunityRealm
  lang: CommunityLang
  q: string
  kind?: string | null
}): Promise<CommunityTargetSearchListDto> {
  const { data } = await http.get<CommunityTargetSearchListDto>(
    '/api/v1/community/targets/search',
    { params },
  )
  return data
}

export async function fetchCommunityBuilds(params: {
  realm: CommunityRealm
  lang: CommunityLang
  q?: string
  targetId?: string
  category?: string | null
  sort?: CommunityFeedSort
  page: number
}): Promise<CommunityBuildsListDto> {
  const { data } = await http.get<CommunityBuildsListDto>('/api/v1/community/builds', { params })
  return data
}

export async function fetchMyCommunityBuilds(params: {
  realm: CommunityRealm
  lang: CommunityLang
  page: number
}): Promise<CommunityBuildsListDto> {
  const { data } = await http.get<CommunityBuildsListDto>('/api/v1/community/builds/mine', {
    params,
  })
  return data
}

export async function fetchCommunityBuild(
  id: string,
  params: { realm: CommunityRealm; lang: CommunityLang },
): Promise<CommunityBuildDto> {
  const { data } = await http.get<CommunityBuildDto>(`/api/v1/community/builds/${id}`, { params })
  return data
}

export async function createCommunityBuild(
  input: CommunityBuildCreateInput,
  params: { lang: CommunityLang },
): Promise<CommunityBuildDto> {
  const { data } = await http.post<{ build: CommunityBuildDto }>(
    '/api/v1/community/builds',
    input,
    { params },
  )
  return data.build
}

export async function updateCommunityBuild(
  id: string,
  input: CommunityBuildUpdateInput,
  params: { lang: CommunityLang },
): Promise<CommunityBuildDto> {
  const { data } = await http.patch<{ build: CommunityBuildDto }>(
    `/api/v1/community/builds/${id}`,
    input,
    { params },
  )
  return data.build
}

export async function deleteCommunityBuild(id: string): Promise<void> {
  await http.delete(`/api/v1/community/builds/${id}`)
}

export async function fetchCommunityGuides(params: {
  realm: CommunityRealm
  lang: CommunityLang
  q?: string
  targetKind?: string | null
  targetId?: string
  sort?: CommunityFeedSort
  page: number
}): Promise<CommunityGuidesListDto> {
  const { data } = await http.get<CommunityGuidesListDto>('/api/v1/community/guides', { params })
  return data
}

export async function fetchMyCommunityGuides(params: {
  realm: CommunityRealm
  lang: CommunityLang
  page: number
}): Promise<CommunityGuidesListDto> {
  const { data } = await http.get<CommunityGuidesListDto>('/api/v1/community/guides/mine', {
    params,
  })
  return data
}

export async function fetchCommunityGuide(
  id: string,
  params: { realm: CommunityRealm; lang: CommunityLang },
): Promise<CommunityGuideDto> {
  const { data } = await http.get<CommunityGuideDto>(`/api/v1/community/guides/${id}`, { params })
  return data
}

export async function createCommunityGuide(
  input: CommunityGuideCreateInput,
  params: { lang: CommunityLang },
): Promise<CommunityGuideDto> {
  const { data } = await http.post<{ guide: CommunityGuideDto }>(
    '/api/v1/community/guides',
    input,
    { params },
  )
  return data.guide
}

export async function updateCommunityGuide(
  id: string,
  input: CommunityGuideUpdateInput,
  params: { lang: CommunityLang },
): Promise<CommunityGuideDto> {
  const { data } = await http.patch<{ guide: CommunityGuideDto }>(
    `/api/v1/community/guides/${id}`,
    input,
    { params },
  )
  return data.guide
}

export async function deleteCommunityGuide(id: string): Promise<void> {
  await http.delete(`/api/v1/community/guides/${id}`)
}

export async function fetchCommunityReviews(params: {
  realm: CommunityRealm
  lang: CommunityLang
  targetKind: CommunityTargetKind
  targetId: string
  sort?: 'hot' | 'new'
  page: number
}): Promise<CommunityReviewsListDto> {
  const { data } = await http.get<CommunityReviewsListDto>('/api/v1/community/reviews', {
    params,
  })
  return data
}

export async function createCommunityReview(
  input: CommunityReviewCreateInput,
  params: { lang: CommunityLang },
): Promise<CommunityReviewDto> {
  const { data } = await http.post<{ review: CommunityReviewDto }>(
    '/api/v1/community/reviews',
    input,
    { params },
  )
  return data.review
}

export async function updateCommunityReview(
  id: string,
  input: CommunityReviewUpdateInput,
  params: { lang: CommunityLang },
): Promise<CommunityReviewDto> {
  const { data } = await http.patch<{ review: CommunityReviewDto }>(
    `/api/v1/community/reviews/${id}`,
    input,
    { params },
  )
  return data.review
}

export async function likeCommunityTarget(
  input: CommunityLikeInput,
  params: { lang: CommunityLang },
): Promise<CommunityLikeStateDto> {
  const { data } = await http.post<{ like: CommunityLikeStateDto }>(
    '/api/v1/community/likes',
    input,
    { params },
  )
  return data.like
}

export async function fetchCommunityComments(params: {
  realm: CommunityRealm
  lang: CommunityLang
  targetKind: CommunityCommentTargetKind
  targetId: string
  page: number
}): Promise<CommunityCommentsListDto> {
  const { data } = await http.get<CommunityCommentsListDto>('/api/v1/community/comments', {
    params,
  })
  return data
}

export async function createCommunityComment(
  input: {
    realm?: CommunityRealm
    targetKind: CommunityCommentTargetKind
    targetId: string
    body: string
  },
  params: { lang: CommunityLang },
): Promise<CommunityCommentDto> {
  const { data } = await http.post<{ comment: CommunityCommentDto }>(
    '/api/v1/community/comments',
    input,
    { params },
  )
  return data.comment
}

export async function updateCommunityComment(
  id: string,
  body: string,
): Promise<CommunityCommentDto> {
  const { data } = await http.patch<{ comment: CommunityCommentDto }>(
    `/api/v1/community/comments/${id}`,
    { body },
  )
  return data.comment
}

export async function deleteCommunityComment(id: string): Promise<void> {
  await http.delete(`/api/v1/community/comments/${id}`)
}

export async function createCommunityReport(
  input: CommunityReportCreateInput,
  params: { lang: CommunityLang },
): Promise<CommunityReportDto> {
  const { data } = await http.post<{ report: CommunityReportDto }>(
    '/api/v1/community/reports',
    input,
    { params },
  )
  return data.report
}

export async function fetchAdminCommunityModerationStats(params: {
  realm: CommunityRealm
}): Promise<CommunityModerationStatsDto> {
  const { data } = await http.get<CommunityModerationStatsDto>(
    '/api/v1/community/admin/moderation/stats',
    { params },
  )
  return data
}

export async function fetchAdminReports(params: {
  realm: CommunityRealm
  lang: CommunityLang
  status: string
  page: number
}): Promise<AdminCommunityReportsListDto> {
  const { data } = await http.get<AdminCommunityReportsListDto>('/api/v1/community/admin/reports', {
    params,
  })
  return data
}

export async function adminReportAction(
  id: string,
  action: 'dismiss' | 'hide' | 'delete',
  params: { lang: CommunityLang },
): Promise<CommunityReportDto> {
  const { data } = await http.post<{ ok: boolean; action: string; report: CommunityReportDto }>(
    `/api/v1/community/admin/reports/${id}/action`,
    { action },
    { params },
  )
  return data.report
}

export async function fetchAdminReviews(params: {
  realm: CommunityRealm
  lang: CommunityLang
  status: CommunityReviewStatus | 'all'
  q?: string
  page: number
}): Promise<AdminCommunityReviewsListDto> {
  const { data } = await http.get<AdminCommunityReviewsListDto>('/api/v1/community/admin/reviews', {
    params,
  })
  return data
}

export async function adminReviewAction(
  id: string,
  input: CommunityReviewActionInput,
  params: { lang: CommunityLang },
): Promise<CommunityReviewDto> {
  const { data } = await http.post<{ ok: boolean; action: string; review: CommunityReviewDto }>(
    `/api/v1/community/admin/reviews/${id}/action`,
    input,
    { params },
  )
  return data.review
}

export async function fetchAdminGuides(params: {
  realm: CommunityRealm
  lang: CommunityLang
  status: CommunityReviewStatus | 'all'
  q?: string
  page: number
}): Promise<AdminCommunityGuidesListDto> {
  const { data } = await http.get<AdminCommunityGuidesListDto>('/api/v1/community/admin/guides', {
    params,
  })
  return data
}

export async function adminGuideAction(
  id: string,
  input: CommunityReviewActionInput,
  params: { lang: CommunityLang },
): Promise<CommunityGuideDto> {
  const { data } = await http.post<{ ok: boolean; action: string; guide: CommunityGuideDto }>(
    `/api/v1/community/admin/guides/${id}/action`,
    input,
    { params },
  )
  return data.guide
}

export async function fetchAdminBuilds(params: {
  realm: CommunityRealm
  lang: CommunityLang
  status: CommunityBuildStatus | 'all'
  q?: string
  page: number
}): Promise<AdminCommunityBuildsListDto> {
  const { data } = await http.get<AdminCommunityBuildsListDto>('/api/v1/community/admin/builds', {
    params,
  })
  return data
}

export async function adminBuildAction(
  id: string,
  input: CommunityReviewActionInput,
  params: { lang: CommunityLang },
): Promise<CommunityBuildDto> {
  const { data } = await http.post<{ ok: boolean; action: string; build: CommunityBuildDto }>(
    `/api/v1/community/admin/builds/${id}/action`,
    input,
    { params },
  )
  return data.build
}
