/**
 * Public API contract types for the `crafting` module.
 * Generated from wfnexus-server/src/public-api/crafting.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

export type CraftingRealm = 'global' | 'cn'

export type CraftingNodeKind = 'item' | 'resource' | 'component' | 'material'

export type CraftingGoalStatus = 'planned' | 'farming' | 'crafting' | 'done'

export interface CraftingMeta {
  schemaVersion: 1
  realm: CraftingRealm
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface CraftingFacet {
  key: string
  name: string
  count: number
}

export interface CraftingTargetSummary {
  id: string
  uniqueName: string
  name: string
  nameEn: string
  nameZh: string
  categoryKey: string
  categoryName: string
  type: string
  typeName: string
  typeNameEn: string
  typeNameZh: string
  imageUrl: string | null
  isPrime: boolean
  tradable: boolean
  credits: number
  buildTime: number
}

export interface CraftingTargetsDto {
  meta: CraftingMeta
  filters: {
    q: string | null
    category: string | null
  }
  categories: CraftingFacet[]
  total: number
  page: number
  totalPages: number
  pageSize: number
  targets: CraftingTargetSummary[]
}

export interface CraftingEntityRef {
  kind: 'item' | 'resource'
  id: string
}

export interface CraftingDrop {
  place: string
  chance: number
}

export interface CraftingMaterial {
  uniqueName: string
  name: string
  count: number
  kind: CraftingNodeKind
  isPrime: boolean
  entity: CraftingEntityRef | null
  imageUrl: string | null
  drops: CraftingDrop[]
}

export interface CraftingTreeNode {
  uniqueName: string
  name: string
  count: number
  kind: CraftingNodeKind
  isPrime: boolean
  entity: CraftingEntityRef | null
  imageUrl: string | null
  recipe: {
    credits: number
    buildTime: number
    perUnitCredits: number
    perUnitBuildTime: number
  } | null
  children: CraftingTreeNode[]
}

export interface CraftingNotice {
  code: 'argonDecay' | 'consumedItem' | 'primeComponent' | 'componentRequired'
  uniqueName: string
  name: string
  count: number
}

export interface CraftingPlan {
  credits: number
  buildTime: number
  parallelBuildTime: number
  materials: CraftingMaterial[]
  warnings: CraftingNotice[]
}

export interface CraftingPlanResponseDto {
  plan: CraftingPlan
  serverTime: string
}

export interface CraftingTargetDetailDto {
  meta: CraftingMeta
  target: CraftingTargetSummary
  tree: CraftingTreeNode
  plan: CraftingPlan
}

export interface CraftingGoal {
  id: string
  realm: CraftingRealm
  targetId: string
  uniqueName: string
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
  createdAt: string
  updatedAt: string
  target: CraftingTargetSummary
  materials: CraftingMaterial[]
}

export interface CraftingGoalsDto {
  realm: CraftingRealm
  goals: CraftingGoal[]
  plan: CraftingPlan
  serverTime: string
}

export interface CraftingMergeGoal {
  id?: string
  targetId: string
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
}

export interface MergeCraftingGoalsResponse extends CraftingGoalsDto {
  merged: {
    goals: number
    skipped: number
  }
}

export interface CraftingGoalPatch {
  quantity?: number
  status?: CraftingGoalStatus
  finishAt?: string | null
}

export interface CraftingTargetsParams {
  q?: string
  category?: string
  page?: number
}
