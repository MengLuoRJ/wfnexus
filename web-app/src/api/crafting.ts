import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type { CraftingGoal, CraftingGoalPatch, CraftingGoalsDto, CraftingMergeGoal, CraftingPlanResponseDto, CraftingRealm, CraftingTargetDetailDto, CraftingTargetsDto, CraftingTargetsParams, MergeCraftingGoalsResponse } from '@wfnexus/api-schema/crafting'
export type * from '@wfnexus/api-schema/crafting'

export function craftingTargetsQueryKey(
  lang: WorldStateLang,
  params: { q?: string; category?: string; page?: number },
) {
  return [
    'crafting',
    'targets',
    getActiveRealm(),
    lang,
    params.q ?? '',
    params.category ?? '',
    params.page ?? 1,
  ] as const
}

export function craftingTargetQueryKey(lang: WorldStateLang, id: string) {
  return ['crafting', 'target', getActiveRealm(), lang, id] as const
}

export function craftingGoalsQueryKey(
  realm: CraftingRealm,
  userId: string,
  lang: WorldStateLang,
) {
  return ['crafting', 'goals', realm, userId, lang] as const
}

export function craftingPlanQueryKey(
  lang: WorldStateLang,
  targets: Array<{ targetId: string; quantity: number }>,
) {
  const signature = targets
    .map((entry) => `${entry.targetId}:${entry.quantity}`)
    .sort()
    .join(',')
  return ['crafting', 'plan', getActiveRealm(), lang, signature] as const
}

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchCraftingTargets(
  lang: WorldStateLang,
  params: CraftingTargetsParams = {},
): Promise<CraftingTargetsDto> {
  const query: Record<string, string> = baseParams(lang)
  if (params.q) query.q = params.q
  if (params.category) query.category = params.category
  if (params.page && params.page > 1) query.page = String(params.page)
  const response = await http.get<CraftingTargetsDto>('/api/v1/crafting/targets', {
    params: query,
  })
  return response.data
}

export async function fetchCraftingTarget(
  lang: WorldStateLang,
  id: string,
): Promise<CraftingTargetDetailDto> {
  const response = await http.get<CraftingTargetDetailDto>(
    `/api/v1/crafting/targets/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchCraftingPlan(
  lang: WorldStateLang,
  targets: Array<{ targetId: string; quantity: number }>,
): Promise<CraftingPlanResponseDto> {
  const query: Record<string, string> = baseParams(lang)
  if (targets.length) {
    query.targets = targets
      .map((entry) => `${entry.targetId}:${entry.quantity}`)
      .join(',')
  }
  const response = await http.get<CraftingPlanResponseDto>('/api/v1/crafting/plan', {
    params: query,
  })
  return response.data
}

export async function fetchCraftingGoals(
  lang: WorldStateLang,
  realm: CraftingRealm = getActiveRealm(),
): Promise<CraftingGoalsDto> {
  const response = await http.get<CraftingGoalsDto>('/api/v1/crafting/goals', {
    params: { realm, lang },
  })
  return response.data
}

export async function createCraftingGoal(
  lang: WorldStateLang,
  input: { realm?: CraftingRealm; targetId: string; quantity?: number },
): Promise<{ goal: CraftingGoal }> {
  const response = await http.post<{ goal: CraftingGoal }>(
    '/api/v1/crafting/goals',
    {
      realm: input.realm ?? getActiveRealm(),
      targetId: input.targetId,
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    },
    { params: { lang } },
  )
  return response.data
}

export async function updateCraftingGoal(
  lang: WorldStateLang,
  id: string,
  patch: CraftingGoalPatch,
): Promise<{ goal: CraftingGoal }> {
  const response = await http.patch<{ goal: CraftingGoal }>(
    `/api/v1/crafting/goals/${encodeURIComponent(id)}`,
    patch,
    { params: { lang } },
  )
  return response.data
}

export async function deleteCraftingGoal(lang: WorldStateLang, id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(
    `/api/v1/crafting/goals/${encodeURIComponent(id)}`,
    { params: { lang } },
  )
  return response.data
}

export async function mergeCraftingGoals(
  lang: WorldStateLang,
  input: { realm?: CraftingRealm; goals: CraftingMergeGoal[] },
): Promise<MergeCraftingGoalsResponse> {
  const response = await http.post<MergeCraftingGoalsResponse>(
    '/api/v1/crafting/goals/merge',
    {
      realm: input.realm ?? getActiveRealm(),
      goals: input.goals,
    },
    { params: { lang } },
  )
  return response.data
}
