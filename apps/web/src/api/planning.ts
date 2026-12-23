import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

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

export function materialGoalsQueryKey(
  realm: PlanningRealm,
  userId: string,
  lang: WorldStateLang,
) {
  return ['planning', 'materials', realm, userId, lang] as const
}

export function materialInventoryQueryKey(
  realm: PlanningRealm,
  userId: string,
) {
  return ['planning', 'inventory', realm, userId] as const
}

export function materialOptionsQueryKey(
  lang: WorldStateLang,
  params: MaterialOptionsParams = {},
) {
  return [
    'planning',
    'material-options',
    getActiveRealm(),
    lang,
    params.q ?? '',
    params.type ?? '',
    params.page ?? 1,
  ] as const
}

export async function fetchMaterialOptions(
  lang: WorldStateLang,
  params: MaterialOptionsParams = {},
): Promise<MaterialOptionsDto> {
  const query: Record<string, string> = { realm: getActiveRealm(), lang }
  if (params.q) query.q = params.q
  if (params.type) query.type = params.type
  if (params.page && params.page > 1) query.page = String(params.page)
  const response = await http.get<MaterialOptionsDto>('/api/v1/planning/material-options', {
    params: query,
  })
  return response.data
}

export async function fetchMaterialGoals(
  lang: WorldStateLang,
  realm: PlanningRealm = getActiveRealm(),
): Promise<MaterialGoalsDto> {
  const response = await http.get<MaterialGoalsDto>('/api/v1/planning/materials', {
    params: { realm, lang },
  })
  return response.data
}

export async function fetchMaterialInventory(
  realm: PlanningRealm = getActiveRealm(),
): Promise<MaterialInventoryDto> {
  const response = await http.get<MaterialInventoryDto>('/api/v1/planning/inventory', {
    params: { realm },
  })
  return response.data
}

export async function updateMaterialInventory(
  items: Array<{ uniqueName: string; quantity: number }>,
  realm: PlanningRealm = getActiveRealm(),
): Promise<MaterialInventoryDto> {
  const response = await http.patch<MaterialInventoryDto>(
    '/api/v1/planning/inventory',
    { realm, items },
  )
  return response.data
}

export async function consumeMaterialInventory(
  items: InventoryConsumeItem[],
  realm: PlanningRealm = getActiveRealm(),
): Promise<MaterialInventoryDto> {
  const response = await http.post<MaterialInventoryDto>(
    '/api/v1/planning/inventory/consume',
    { realm, items },
  )
  return response.data
}

export async function createMaterialGoal(
  lang: WorldStateLang,
  input: CreateMaterialGoalInput,
): Promise<{ material: MaterialGoal }> {
  const response = await http.post<{ material: MaterialGoal }>(
    '/api/v1/planning/materials',
    {
      realm: input.realm ?? getActiveRealm(),
      resourceId: input.resourceId,
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    },
    { params: { lang } },
  )
  return response.data
}

export async function updateMaterialGoal(
  lang: WorldStateLang,
  id: string,
  patch: MaterialGoalPatch,
): Promise<{ material: MaterialGoal }> {
  const response = await http.patch<{ material: MaterialGoal }>(
    `/api/v1/planning/materials/${encodeURIComponent(id)}`,
    patch,
    { params: { lang } },
  )
  return response.data
}

export async function deleteMaterialGoal(lang: WorldStateLang, id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(
    `/api/v1/planning/materials/${encodeURIComponent(id)}`,
    { params: { lang } },
  )
  return response.data
}

export async function mergeMaterialGoals(
  lang: WorldStateLang,
  input: MergeMaterialGoalsInput,
): Promise<MergeMaterialGoalsResponse> {
  const response = await http.post<MergeMaterialGoalsResponse>(
    '/api/v1/planning/materials/merge',
    {
      realm: input.realm ?? getActiveRealm(),
      materials: input.materials,
    },
    { params: { lang } },
  )
  return response.data
}
