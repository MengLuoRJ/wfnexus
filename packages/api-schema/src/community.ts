/**
 * Public API contract types for the `community` module.
 * Generated from wfnexus-server/src/public-api/community.ts — do not edit by hand.
 */

export type CommunityRealm = 'global' | 'cn'

export type CommunityLang = 'zh-CN' | 'en'

export type SimulatorCategory = 'warframes' | 'primary' | 'secondary' | 'melee' | 'companions'

export type CommunityFeedSort = 'hot' | 'new'

export type CommunityBuildStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'hidden'

export type CommunityReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden'

export type CommunityGuideDeclaration = 'creator' | 'recommender'

export type CommunityLikeTargetType = 'build' | 'guide' | 'review'

export type CommunityCommentStatus = 'published' | 'hidden'

export type CommunityTargetKind = 'item' | 'mod' | 'resource' | 'codex'

export type CommunityCommentTargetKind = 'build' | 'guide' | CommunityTargetKind

export type CommunityReportTargetType = 'build' | 'guide' | 'comment' | 'review'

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

export interface CommunityLoadoutSlotInput {
  slotKey: string
  modId?: string | null
  rank?: number
  polarity?: string | null
}

export interface CommunityLoadoutInput {
  slots: CommunityLoadoutSlotInput[]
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
  slotClass: 'normal' | 'aura' | 'stance' | 'connector'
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
  kind: 'normal' | 'aura' | 'exilus' | 'stance' | 'arcane' | 'connector'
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

export interface CommunityTargetRefDto {
  kind: CommunityTargetKind
  id: string
  name: string
  nameEn: string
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
  reviewNote: string
  loadout: CommunityLoadout
  summary: CommunityBuildSummaryDto
  validation: {
    valid: boolean
    errors: CommunityBuildValidationError[]
  }
  author: CommunityAuthorDto
  isOwn: boolean
  likeCount: number
  likedByMe: boolean
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  reviewedAt: string | null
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

export interface CommunityGuideDto {
  id: string
  realm: CommunityRealm
  target: CommunityTargetRefDto
  title: string
  summary: string
  authorName: string
  url: string
  declaration: CommunityGuideDeclaration
  status: CommunityReviewStatus
  reviewNote: string
  author: CommunityAuthorDto
  isOwn: boolean
  likeCount: number
  likedByMe: boolean
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  reviewedAt: string | null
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

export interface CommunityReviewDto {
  id: string
  realm: CommunityRealm
  target: CommunityTargetRefDto
  body: string
  status: CommunityReviewStatus
  reviewNote: string
  author: CommunityAuthorDto
  isOwn: boolean
  likeCount: number
  likedByMe: boolean
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  reviewedAt: string | null
}

export interface CommunityReviewsListDto {
  realm: CommunityRealm
  lang: CommunityLang
  page: number
  pageSize: number
  total: number
  totalPages: number
  items: CommunityReviewDto[]
  myReview: CommunityReviewDto | null
}

export interface CommunityLikeStateDto {
  liked: boolean
  likeCount: number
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
  loadout: CommunityLoadoutInput
  status?: 'draft' | 'published'
}

export interface CommunityBuildUpdateInput {
  title?: string
  description?: string
  loadout?: CommunityLoadoutInput
  status?: 'draft' | 'published'
}

export interface CommunityReviewCreateInput {
  realm?: CommunityRealm
  targetKind: CommunityTargetKind
  targetId: string
  body: string
}

export interface CommunityReviewUpdateInput {
  body: string
}

export interface CommunityGuideCreateInput {
  realm?: CommunityRealm
  targetKind: CommunityTargetKind
  targetId: string
  title: string
  summary: string
  authorName: string
  url: string
  declaration: CommunityGuideDeclaration
}

export interface CommunityGuideUpdateInput {
  title?: string
  summary?: string
  authorName?: string
  url?: string
  declaration?: CommunityGuideDeclaration
}

export interface CommunityReviewActionInput {
  action: 'approve' | 'reject'
  note?: string
}

export interface CommunityLikeInput {
  realm?: CommunityRealm
  targetType: CommunityLikeTargetType
  targetId: string
  liked: boolean
}

export interface CommunityReportCreateInput {
  realm?: CommunityRealm
  targetType: CommunityReportTargetType
  targetId: string
  reason: CommunityReportReason
  details?: string
}

export interface CommunityReportActionInput {
  action: 'dismiss' | 'hide' | 'delete'
}

export interface CommunityErrorInfo {
  status?: number
  code?: string
  message: string
  errors?: CommunityBuildValidationError[]
}
