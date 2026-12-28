import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type { CreateMaterialGoalInput, InventoryConsumeItem, MaterialGoal, MaterialGoalPatch, MaterialGoalsDto, MaterialInventoryDto, MaterialOptionsDto, MaterialOptionsParams, MergeMaterialGoalsInput, MergeMaterialGoalsResponse, PlanningRealm } from '@wfnexus/api-schema/planning'
export type * from '@wfnexus/api-schema/planning'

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
