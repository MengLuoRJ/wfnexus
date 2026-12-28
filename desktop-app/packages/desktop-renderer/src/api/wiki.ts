import axios from 'axios'
import { http } from '@/api/http'
import type { SubmissionAuditDto } from '@/api/audit'
import type {
  WikiAdminLlmReviewDto,
  WikiAdminPageListDto,
  WikiAdminRevisionListDto,
  WikiAdminRevisionListItemDto,
  WikiEntityKind,
  WikiErrorInfo,
  WikiLocale,
  WikiPageDto,
  WikiPageResponseDto,
  WikiPreviewResultDto,
  WikiRevisionDetailDto,
  WikiRevisionStatus,
  WikiRevisionSummaryDto,
  WikiSubmitResultDto,
} from '@wfnexus/api-schema/wiki'
export type * from '@wfnexus/api-schema/wiki'

export interface AdminWikiRevisionListItemDto extends WikiAdminRevisionListItemDto {
  submissionAudit?: SubmissionAuditDto | null
}
export interface AdminWikiRevisionListDto extends Omit<WikiAdminRevisionListDto, 'items'> {
  items: AdminWikiRevisionListItemDto[]
}

export interface WikiAdminRevisionStatsDto {
  total: number
  pending: number
  approved: number
  rejected: number
}

export const wikiKeys = {
  all: ['wiki'] as const,
  page: (entityKind: WikiEntityKind, entityId: string, locale: WikiLocale) =>
    ['wiki', 'page', entityKind, entityId, locale] as const,
  revisions: (pageId: string) => ['wiki', 'revisions', pageId] as const,
  revision: (revisionId: string) => ['wiki', 'revision', revisionId] as const,
  adminStats: () => ['wiki', 'admin', 'stats'] as const,
  adminRevisions: (status: string, page: number) =>
    ['wiki', 'admin', 'revisions', status, page] as const,
  adminPages: (q: string, page: number) => ['wiki', 'admin', 'pages', q, page] as const,
}

export async function fetchWikiPage(params: {
  entityKind: WikiEntityKind
  entityId: string
  locale: WikiLocale
}): Promise<WikiPageResponseDto> {
  const { data } = await http.get<WikiPageResponseDto>('/api/v1/wiki/page', { params })
  return data
}

export async function submitWikiEdit(input: {
  entityKind: WikiEntityKind
  entityId: string
  locale: WikiLocale
  contentMd: string
  editSummary?: string
  baseRevisionId?: string | null
}): Promise<WikiSubmitResultDto> {
  const { data } = await http.put<WikiSubmitResultDto>('/api/v1/wiki/page', input)
  return data
}

export async function previewWikiMarkdown(input: {
  entityKind?: WikiEntityKind
  entityId?: string
  locale: WikiLocale
  contentMd: string
}): Promise<WikiPreviewResultDto> {
  const { data } = await http.post<WikiPreviewResultDto>('/api/v1/wiki/preview', input)
  return data
}

export async function fetchWikiRevisions(
  pageId: string,
): Promise<{ revisions: WikiRevisionSummaryDto[] }> {
  const { data } = await http.get<{ revisions: WikiRevisionSummaryDto[] }>(
    `/api/v1/wiki/pages/${encodeURIComponent(pageId)}/revisions`,
  )
  return data
}

export async function fetchWikiRevision(revisionId: string): Promise<WikiRevisionDetailDto> {
  const { data } = await http.get<WikiRevisionDetailDto>(
    `/api/v1/wiki/revisions/${encodeURIComponent(revisionId)}`,
  )
  return data
}

export async function fetchAdminWikiRevisionStats(): Promise<WikiAdminRevisionStatsDto> {
  const { data } = await http.get<WikiAdminRevisionStatsDto>('/api/v1/admin/wiki/revisions/stats')
  return data
}

export async function fetchAdminWikiRevisions(params: {
  status?: WikiRevisionStatus | 'all'
  page?: number
}): Promise<AdminWikiRevisionListDto> {
  const { data } = await http.get<AdminWikiRevisionListDto>('/api/v1/admin/wiki/revisions', {
    params,
  })
  return data
}

export async function approveWikiRevision(
  revisionId: string,
  note?: string,
): Promise<{ revision: WikiRevisionSummaryDto; page: WikiPageDto }> {
  const { data } = await http.post<{ revision: WikiRevisionSummaryDto; page: WikiPageDto }>(
    `/api/v1/admin/wiki/revisions/${encodeURIComponent(revisionId)}/approve`,
    { note },
  )
  return data
}

export async function rejectWikiRevision(
  revisionId: string,
  note?: string,
): Promise<{ revision: WikiRevisionSummaryDto }> {
  const { data } = await http.post<{ revision: WikiRevisionSummaryDto }>(
    `/api/v1/admin/wiki/revisions/${encodeURIComponent(revisionId)}/reject`,
    { note },
  )
  return data
}

export async function aiReviewWikiRevision(revisionId: string): Promise<WikiAdminLlmReviewDto> {
  const { data } = await http.post<WikiAdminLlmReviewDto>(
    `/api/v1/admin/wiki/revisions/${encodeURIComponent(revisionId)}/ai-review`,
  )
  return data
}

export async function fetchAdminWikiPages(params: {
  q?: string
  page?: number
}): Promise<WikiAdminPageListDto> {
  const { data } = await http.get<WikiAdminPageListDto>('/api/v1/admin/wiki/pages', { params })
  return data
}

export async function updateAdminWikiPage(
  pageId: string,
  patch: { isHidden?: boolean; isProtected?: boolean },
): Promise<WikiPageDto> {
  const { data } = await http.patch<WikiPageDto>(
    `/api/v1/admin/wiki/pages/${encodeURIComponent(pageId)}`,
    patch,
  )
  return data
}

export async function revertWikiPageRevision(
  pageId: string,
  revisionId: string,
  note?: string,
): Promise<WikiPageDto> {
  const { data } = await http.post<WikiPageDto>(
    `/api/v1/admin/wiki/pages/${encodeURIComponent(pageId)}/revert`,
    { revisionId, note },
  )
  return data
}

export function getWikiErrorInfo(error: unknown): WikiErrorInfo {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          error?: {
            code?: string
            message?: string
            details?: { errors?: unknown }
          }
        }
      | undefined
    const errors = Array.isArray(data?.error?.details?.errors)
      ? (data!.error!.details!.errors as unknown[]).map(String)
      : undefined
    return {
      status: error.response?.status,
      code: data?.error?.code,
      message: data?.error?.message ?? error.message,
      errors,
    }
  }
  if (error instanceof Error) return { message: error.message }
  return { message: '' }
}
