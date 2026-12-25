/**
 * Public API contract types for the `community` module.
 * Generated from wfnexus-server/src/public-api/community.ts — do not edit by hand.
 */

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
