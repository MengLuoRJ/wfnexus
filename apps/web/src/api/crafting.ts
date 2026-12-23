import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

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
