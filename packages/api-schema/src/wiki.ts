/**
 * Public API contract types for the `wiki` module.
 * Generated from wfnexus-server/src/public-api/wiki.ts — do not edit by hand.
 */

export type WikiLocale = 'zh-CN' | 'en-US' | 'zh-Hans'

export type WikiEntityKind =
  | 'item'
  | 'mod'
  | 'resource'
  | 'codex'
  | 'quest'
  | 'relic'
  | 'glyph'
  | 'palette'
  | 'title'

export type WikiRevisionStatus = 'pending' | 'approved' | 'rejected'

export type WikiLlmVerdict = 'approve' | 'review' | 'reject'

export interface WikiEntityInfo {
  kind: WikiEntityKind
  id: string
  title: string
  nameEn: string
  nameZh: string
  path: string
  category?: string
}

export interface WikiContributorDto {
  id: string | null
  name: string
  edits: number
}

export interface WikiRevisionSummaryDto {
  id: string
  pageId: string
  revisionNo: number
  editSummary: string
  status: WikiRevisionStatus
  author: { id: string | null; name: string }
  baseRevisionId: string | null
  createdAt: string
  reviewedAt: string | null
  reviewNote: string | null
  llmReview: {
    verdict: WikiLlmVerdict
    reason: string
    model: string
    reviewedAt: string
  } | null
}

export interface WikiRevisionDetailDto extends WikiRevisionSummaryDto {
  contentMd: string
  html: string
}

export interface WikiPageDto {
  id: string
  entityKind: WikiEntityKind
  entityId: string
  locale: WikiLocale
  entity: WikiEntityInfo
  currentRevision: WikiRevisionDetailDto | null
  revisionsCount: number
  contributors: WikiContributorDto[]
  lastEditor: { id: string | null; name: string } | null
  isHidden: boolean
  isProtected: boolean
  canEdit: boolean
  createdAt: string
  updatedAt: string
}

export interface WikiPageResponseDto {
  entity: WikiEntityInfo
  page: WikiPageDto | null
  canEdit: boolean
  myPendingRevision: WikiRevisionSummaryDto | null
}

export interface WikiSubmitResultDto {
  revision: WikiRevisionSummaryDto
  published: boolean
  page: WikiPageDto | null
}

export interface WikiPreviewResultDto {
  html: string
  valid: boolean
  errors: string[]
}

export interface WikiAdminRevisionListItemDto {
  revision: WikiRevisionSummaryDto
  page: {
    id: string
    entityKind: WikiEntityKind
    entityId: string
    locale: WikiLocale
    isHidden: boolean
    isProtected: boolean
    currentRevisionId: string | null
  }
  entity: WikiEntityInfo | null
}

export interface WikiAdminRevisionListDto {
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: WikiAdminRevisionListItemDto[]
}

export interface WikiAdminPageListItemDto extends WikiPageDto {
  pendingRevisionCount: number
}

export interface WikiAdminPageListDto {
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: WikiAdminPageListItemDto[]
}

export interface WikiAdminLlmReviewDto {
  revision: WikiRevisionSummaryDto
  configured: boolean
}

export interface WikiErrorInfo {
  status?: number
  code?: string
  message: string
  errors?: string[]
}
