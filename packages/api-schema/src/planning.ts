/**
 * Public API contract types for the `planning` module.
 * Generated from wfnexus-server/src/public-api/planning.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

export type PlanningRealm = 'global' | 'cn'

export type MaterialSource = 'resource' | 'crafting'

export interface MaterialOption {
  id: string
  uniqueName: string
  name: string
  nameEn: string
  nameZh: string
  type: string
  typeName: string
  typeNameEn: string
  typeNameZh: string
  imageUrl: string | null
  dropCount: number
  source: MaterialSource
  craftingTargetId: string | null
}

export interface MaterialInventoryItem {
  uniqueName: string
  quantity: number
  updatedAt: string
}

export interface MaterialInventoryDto {
  realm: PlanningRealm
  items: MaterialInventoryItem[]
  serverTime: string
}

export interface InventoryConsumeItem {
  uniqueName: string
  count: number
}

export interface MaterialOptionsDto {
  realm: PlanningRealm
  filters: {
    q: string | null
    type: string | null
  }
  types: { key: string; name: string; count: number }[]
  total: number
  page: number
  totalPages: number
  pageSize: number
  items: MaterialOption[]
  serverTime: string
}

export interface MaterialOptionsParams {
  q?: string
  type?: string
  page?: number
}

export type MaterialGoalResource = MaterialOption

export interface MaterialGoal {
  id: string
  realm: PlanningRealm
  resourceId: string
  uniqueName: string
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
  updatedAt: string
  resource: MaterialGoalResource
}

export interface MaterialGoalsDto {
  realm: PlanningRealm
  materials: MaterialGoal[]
  serverTime: string
}

export interface CreateMaterialGoalInput {
  realm?: PlanningRealm
  resourceId: string
  quantity?: number
}

export interface MaterialGoalPatch {
  quantity?: number
  progress?: number
  completed?: boolean
}

export interface GuestMaterialMergeItem {
  id?: string
  resourceId: string
  quantity: number
  progress?: number
  completed: boolean
}

export interface GuestInventoryMergeItem {
  uniqueName: string
  quantity: number
}

export interface MergeMaterialGoalsInput {
  realm?: PlanningRealm
  materials: GuestMaterialMergeItem[]
  inventory?: GuestInventoryMergeItem[]
}

export interface MergeMaterialGoalsResponse extends MaterialGoalsDto {
  merged: {
    materials: number
    skipped: number
  }
}
