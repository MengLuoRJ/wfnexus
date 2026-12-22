import axios from 'axios'
import { http } from '@/api/http'

export type CommunityRealm = 'global' | 'cn'
export type CommunityLang = 'zh-CN' | 'en'

export type SimulatorCategory = 'warframes' | 'primary' | 'secondary' | 'melee'
export type CommunityBuildStatus = 'draft' | 'published' | 'hidden'
export type CommunityGuideStatus = 'draft' | 'published' | 'hidden'
export type CommunityCommentStatus = 'published' | 'hidden'
export type CommunityTargetKind = 'item' | 'mod' | 'resource' | 'codex'
export type CommunityCommentTargetKind = 'build' | 'guide' | CommunityTargetKind
export type CommunityReportTargetType = 'build' | 'guide' | 'comment'
export type CommunityReportReason = 'spam' | 'abuse' | 'misleading' | 'other'
export type CommunityReportStatus = 'open' | 'resolved' | 'dismissed'

export interface CommunityLoadoutSlot {
  slotKey: string
  modId: string | null
  rank: number
  polarity: string
}

export interface CommunityLoadout {
  slots: CommunityLoadoutSlot[]
}

export interface SimulatorModifierDto {
  stat: string
  value: number
}

export interface SimulatorModDto {
  id: string
  name: string
  nameEn: string
  polarity: string | null
  polarityName: string | null
  rarity: string | null
  baseDrain: number
  fusionLimit: number
  isExilus: boolean
  compatName: string | null
  type: string
  typeName: string
  imageUrl: string | null
  slotClass: 'normal' | 'aura' | 'stance'
  effects: string[]
  modifiers: SimulatorModifierDto[][]
}

export interface SimulatorArcaneDto {
  id: string
  name: string
  nameEn: string
  type: string
  typeName: string
  imageUrl: string | null
  maxRank: number
  effects: string[]
  modifiers: SimulatorModifierDto[][]
}

export interface SimulatorSlotDto {
  key: string
  kind: 'normal' | 'aura' | 'exilus' | 'stance' | 'arcane'
  index: number
  initialPolarity: string
}

export interface SimulatorPolarityDto {
  key: string
  name: string
}

export interface SimulatorTargetDto {
  id: string
  uniqueName: string
  name: string
  nameEn: string
  nameZh: string
  categoryKey: SimulatorCategory
  categoryName: string
  type: string
  typeName: string
  imageUrl: string | null
  isPrime: boolean
  baseStats: Record<string, number>
  baseDamage: { key: string; value: number }[]
  baseCapacity: number
  polarities: SimulatorPolarityDto[]
  slots: SimulatorSlotDto[]
  mods: SimulatorModDto[]
  arcanes: SimulatorArcaneDto[]
}

export interface SimulatorConfigDto {
  realm: CommunityRealm
  lang: CommunityLang
  serverTime: string
  target: SimulatorTargetDto
}

export interface SimulatorTargetSummaryDto {
  id: string
  name: string
  nameEn: string
  categoryKey: SimulatorCategory
  categoryName: string
  typeName: string
  imageUrl: string | null
  isPrime: boolean
}

export interface SimulatorTargetsListDto {
  realm: CommunityRealm
  lang: CommunityLang
  category: SimulatorCategory | null
  total: number
  page: number
  totalPages: number
  items: SimulatorTargetSummaryDto[]
}

export interface CommunityBuildValidationError {
  slotKey: string | null
  code: string
  message: string
}

export interface CommunityBuildSummaryDto {
  modCount: number
  arcaneCount: number
  capacityUsed: number
  capacityMax: number
  formaCount: number
}

export interface CommunityAuthorDto {
  id: string
  name: string
}

export interface CommunityBuildDto {
  id: string
  realm: CommunityRealm
  targetId: string
  targetUniqueName: string
  targetName: string
  targetNameEn: string
  targetCategory: SimulatorCategory | string
  targetCategoryName: string
  targetImageUrl: string | null
  title: string
  description: string
  status: CommunityBuildStatus
  loadout: CommunityLoadout
  summary: CommunityBuildSummaryDto
  validation: {
    valid: boolean
    errors: CommunityBuildValidationError[]
  }
  author: CommunityAuthorDto
  isOwn: boolean
  createdAt: string
  updatedAt: string
  publishedAt: string | null
}

export interface CommunityBuildsListDto {
  realm: CommunityRealm
  lang: CommunityLang
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CommunityBuildDto[]
}

export interface CommunityGuideTargetDto {
  kind: CommunityTargetKind
  id: string
  name: string
  nameEn: string
}

export interface CommunityGuideDto {
  id: string
  realm: CommunityRealm
  target: CommunityGuideTargetDto
  title: string
  body: string
  status: CommunityGuideStatus
  author: CommunityAuthorDto
  isOwn: boolean
  createdAt: string
  updatedAt: string
  publishedAt: string | null
}

export interface CommunityGuidesListDto {
  realm: CommunityRealm
  lang: CommunityLang
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CommunityGuideDto[]
}

export interface CommunityCommentDto {
  id: string
  realm: CommunityRealm
  targetKind: CommunityCommentTargetKind
  targetId: string
  body: string
  status: CommunityCommentStatus
  author: CommunityAuthorDto
  isOwn: boolean
  createdAt: string
  updatedAt: string
}

export interface CommunityCommentsListDto {
  realm: CommunityRealm
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CommunityCommentDto[]
}

export interface CommunityReportDto {
  id: string
  realm: CommunityRealm
  targetType: CommunityReportTargetType
  targetId: string
  reason: CommunityReportReason
  details: string
  status: CommunityReportStatus
  reporter: CommunityAuthorDto
  createdAt: string
  resolvedAt: string | null
  target: {
    kind: CommunityReportTargetType
    id: string
    title: string
    body: string
    status: string
    authorName: string | null
    targetLabel: string | null
  } | null
}

export interface CommunityReportsListDto {
  realm: CommunityRealm
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CommunityReportDto[]
}

export interface CommunityTargetSearchDto {
  kind: CommunityTargetKind
  id: string
  name: string
  nameEn: string
  categoryName: string | null
  imageUrl: string | null
}

export interface CommunityTargetSearchListDto {
  realm: CommunityRealm
  lang: CommunityLang
  items: CommunityTargetSearchDto[]
}

export interface CommunityBuildCreateInput {
  realm?: CommunityRealm
  targetId: string
  title: string
  description?: string
  loadout: CommunityLoadout
  status?: 'draft' | 'published'
}

export interface CommunityBuildUpdateInput {
  title?: string
  description?: string
  loadout?: CommunityLoadout
  status?: 'draft' | 'published'
}

export interface CommunityGuideCreateInput {
  realm?: CommunityRealm
  targetKind: CommunityTargetKind
  targetId: string
  title: string
  body: string
  status?: 'draft' | 'published'
}

export interface CommunityGuideUpdateInput {
  title?: string
  body?: string
  status?: 'draft' | 'published'
}

export interface CommunityErrorInfo {
  status?: number
  code?: string
  message: string
  errors?: CommunityBuildValidationError[]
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
    filters: { q?: string; targetId?: string; category?: string | null; page: number },
  ) =>
    [
      'community',
      'builds',
      realm,
      lang,
      filters.q ?? '',
      filters.targetId ?? '',
      filters.category ?? 'all',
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
      filters.page,
    ] as const,
  myGuides: (realm: CommunityRealm, lang: CommunityLang, page: number) =>
    ['community', 'guides', 'mine', realm, lang, page] as const,
  guide: (realm: CommunityRealm, lang: CommunityLang, id: string) =>
    ['community', 'guide', realm, lang, id] as const,
  comments: (
    realm: CommunityRealm,
    lang: CommunityLang,
    targetKind: CommunityCommentTargetKind,
    targetId: string,
    page: number,
  ) => ['community', 'comments', realm, lang, targetKind, targetId, page] as const,
  adminReports: (realm: CommunityRealm, lang: CommunityLang, status: string, page: number) =>
    ['community', 'admin', 'reports', realm, lang, status, page] as const,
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
  input: {
    realm?: CommunityRealm
    targetType: CommunityReportTargetType
    targetId: string
    reason: CommunityReportReason
    details?: string
  },
  params: { lang: CommunityLang },
): Promise<CommunityReportDto> {
  const { data } = await http.post<{ report: CommunityReportDto }>(
    '/api/v1/community/reports',
    input,
    { params },
  )
  return data.report
}

export async function fetchAdminReports(params: {
  realm: CommunityRealm
  lang: CommunityLang
  status: string
  page: number
}): Promise<CommunityReportsListDto> {
  const { data } = await http.get<CommunityReportsListDto>('/api/v1/community/admin/reports', {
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
