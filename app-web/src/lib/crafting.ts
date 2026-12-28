import type {
  CraftingGoalStatus,
  CraftingMergeGoal,
  CraftingTargetSummary,
  CraftingTreeNode,
} from '@/api/crafting'
import type { WorldStateLang } from '@/api/worldstate'
import { getActiveRealm } from '@/lib/app-context'
import type { AppRealm } from '@/lib/locale'
import { readRealmScopedItem, realmStorageKey } from '@/lib/realm-storage'

export const GUEST_CRAFTING_STORAGE_KEY = 'wfnexus.guestCrafting.v1'
export function guestCraftingStorageKey(realm: AppRealm = getActiveRealm()): string {
  return realmStorageKey(GUEST_CRAFTING_STORAGE_KEY, realm)
}
export const MAX_ACTIVE_CRAFTING_GOALS = 30
export const CRAFTING_GOAL_STATUSES: CraftingGoalStatus[] = [
  'planned',
  'farming',
  'crafting',
  'done',
]

export interface GuestCraftingGoal {
  id: string
  targetId: string
  uniqueName: string
  nameEn: string
  nameZh: string
  typeNameEn: string
  typeNameZh: string
  typeName: string
  imageUrl: string | null
  isPrime: boolean
  buildTime: number
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
  createdAt: string
  updatedAt: string
}

export interface GuestCraftingState {
  goals: GuestCraftingGoal[]
}

export interface GuestCraftingGoalInput {
  targetId: string
  uniqueName: string
  nameEn: string
  nameZh: string
  typeNameEn: string
  typeNameZh: string
  typeName?: string
  imageUrl: string | null
  isPrime: boolean
  buildTime: number
  quantity?: number
}

export interface GuestCraftingPatch {
  quantity?: number
  status?: CraftingGoalStatus
  finishAt?: string | null
}

export interface CraftingTreeRow {
  node: CraftingTreeNode
  depth: number
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function emptyGuestCrafting(): GuestCraftingState {
  return { goals: [] }
}

function defaultStorage(): StorageLike | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function isCraftingGoalStatus(value: unknown): value is CraftingGoalStatus {
  return typeof value === 'string' && (CRAFTING_GOAL_STATUSES as string[]).includes(value)
}

function clampQuantity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > 999) return null
  return value
}

function parseGuestGoal(value: unknown): GuestCraftingGoal | null {
  if (!isRecord(value)) return null
  if (
    typeof value.id !== 'string' ||
    !UUID_PATTERN.test(value.id) ||
    typeof value.targetId !== 'string' ||
    !value.targetId.trim() ||
    typeof value.uniqueName !== 'string' ||
    !value.uniqueName.trim() ||
    typeof value.nameEn !== 'string' ||
    !value.nameEn.trim() ||
    typeof value.nameZh !== 'string' ||
    !value.nameZh.trim()
  ) {
    return null
  }
  const quantity = clampQuantity(value.quantity)
  if (quantity === null) return null
  const status = isCraftingGoalStatus(value.status) ? value.status : 'planned'
  const buildTime =
    typeof value.buildTime === 'number' && Number.isFinite(value.buildTime) && value.buildTime >= 0
      ? value.buildTime
      : 0
  const createdAt =
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
      ? value.createdAt
      : new Date().toISOString()
  const updatedAt =
    typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt))
      ? value.updatedAt
      : createdAt
  const startedAt =
    typeof value.startedAt === 'string' && Number.isFinite(Date.parse(value.startedAt))
      ? value.startedAt
      : null
  const finishAt =
    typeof value.finishAt === 'string' && Number.isFinite(Date.parse(value.finishAt))
      ? value.finishAt
      : null
  const legacyTypeName = typeof value.typeName === 'string' ? value.typeName : ''
  return {
    id: value.id,
    targetId: value.targetId.trim(),
    uniqueName: value.uniqueName,
    nameEn: value.nameEn.trim(),
    nameZh: value.nameZh.trim(),
    typeNameEn:
      typeof value.typeNameEn === 'string' && value.typeNameEn.trim()
        ? value.typeNameEn.trim()
        : legacyTypeName,
    typeNameZh:
      typeof value.typeNameZh === 'string' && value.typeNameZh.trim()
        ? value.typeNameZh.trim()
        : legacyTypeName,
    typeName: legacyTypeName,
    imageUrl: typeof value.imageUrl === 'string' && value.imageUrl ? value.imageUrl : null,
    isPrime: value.isPrime === true,
    buildTime,
    quantity,
    status,
    startedAt: status === 'crafting' ? startedAt : null,
    finishAt: status === 'crafting' ? finishAt : null,
    createdAt,
    updatedAt,
  }
}

export function loadGuestCrafting(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): GuestCraftingState {
  if (!storage) return emptyGuestCrafting()
  let raw: string | null
  try {
    raw = readRealmScopedItem(storage, GUEST_CRAFTING_STORAGE_KEY, realm, [
      GUEST_CRAFTING_STORAGE_KEY,
    ])
  } catch {
    return emptyGuestCrafting()
  }
  if (!raw) return emptyGuestCrafting()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.goals)) return emptyGuestCrafting()
    const goals: GuestCraftingGoal[] = []
    const seenTargets = new Set<string>()
    for (const entry of parsed.goals) {
      const goal = parseGuestGoal(entry)
      if (!goal || seenTargets.has(goal.targetId)) continue
      seenTargets.add(goal.targetId)
      goals.push(goal)
    }
    return { goals }
  } catch {
    return emptyGuestCrafting()
  }
}

export function saveGuestCrafting(
  state: GuestCraftingState,
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.setItem(guestCraftingStorageKey(realm), JSON.stringify(state))
  } catch {
    // Storage may be unavailable or full; guest mode keeps working in memory.
  }
}

export function clearGuestCrafting(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.removeItem(guestCraftingStorageKey(realm))
  } catch {
    // Ignore storage removal failures.
  }
}

export function hasGuestCrafting(state: GuestCraftingState): boolean {
  return state.goals.length > 0
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const random = Math.random().toString(16).slice(2).padEnd(12, '0')
  return `00000000-0000-4000-8000-${random.slice(0, 12)}`
}

function addSeconds(iso: string, seconds: number): string {
  const base = Date.parse(iso)
  const safeBase = Number.isFinite(base) ? base : Date.now()
  return new Date(safeBase + Math.max(0, seconds) * 1000).toISOString()
}

export function activeCraftingGoals<T extends { status: CraftingGoalStatus }>(goals: T[]): T[] {
  return goals.filter((goal) => goal.status !== 'done')
}

export function canAddCraftingGoal(
  goals: Array<{ targetId: string; status: CraftingGoalStatus }>,
  targetId: string,
): boolean {
  if (goals.some((goal) => goal.targetId === targetId)) return false
  return activeCraftingGoals(goals).length < MAX_ACTIVE_CRAFTING_GOALS
}

export function guestGoalInputFromTarget(target: CraftingTargetSummary): GuestCraftingGoalInput {
  return {
    targetId: target.id,
    uniqueName: target.uniqueName,
    nameEn: target.nameEn || target.name,
    nameZh: target.nameZh || target.name,
    typeNameEn: target.typeNameEn || target.type,
    typeNameZh: target.typeNameZh || target.typeName,
    typeName: target.typeName,
    imageUrl: target.imageUrl,
    isPrime: target.isPrime,
    buildTime: target.buildTime,
  }
}

export function addGuestCraftingGoal(
  state: GuestCraftingState,
  input: GuestCraftingGoalInput,
  now: string = new Date().toISOString(),
): GuestCraftingState {
  if (state.goals.some((goal) => goal.targetId === input.targetId)) return state
  if (activeCraftingGoals(state.goals).length >= MAX_ACTIVE_CRAFTING_GOALS) return state
  const goal: GuestCraftingGoal = {
    id: createClientId(),
    targetId: input.targetId,
    uniqueName: input.uniqueName,
    nameEn: input.nameEn,
    nameZh: input.nameZh,
    typeNameEn: input.typeNameEn,
    typeNameZh: input.typeNameZh,
    typeName: input.typeName ?? input.typeNameZh,
    imageUrl: input.imageUrl,
    isPrime: input.isPrime,
    buildTime: input.buildTime,
    quantity: clampQuantity(input.quantity) ?? 1,
    status: 'planned',
    startedAt: null,
    finishAt: null,
    createdAt: now,
    updatedAt: now,
  }
  return { ...state, goals: [...state.goals, goal] }
}

export function updateGuestCraftingGoal(
  state: GuestCraftingState,
  id: string,
  patch: GuestCraftingPatch,
  now: string = new Date().toISOString(),
): GuestCraftingState {
  if (!state.goals.some((goal) => goal.id === id)) return state
  return {
    ...state,
    goals: state.goals.map((goal) => {
      if (goal.id !== id) return goal
      const quantity = patch.quantity !== undefined ? clampQuantity(patch.quantity) : null
      const status = patch.status ?? goal.status
      let startedAt = goal.startedAt
      let finishAt = goal.finishAt

      if (patch.status !== undefined) {
        if (patch.status === 'crafting') {
          if (goal.status !== 'crafting') {
            startedAt = now
            finishAt =
              patch.finishAt !== undefined && patch.finishAt !== null
                ? patch.finishAt
                : addSeconds(now, goal.buildTime)
          } else if (patch.finishAt !== undefined) {
            if (patch.finishAt !== null) {
              finishAt = patch.finishAt
            } else {
              startedAt = now
              finishAt = addSeconds(now, goal.buildTime)
            }
          }
        } else {
          startedAt = null
          finishAt = null
        }
      } else if (patch.finishAt !== undefined && status === 'crafting') {
        if (patch.finishAt !== null) {
          startedAt = startedAt ?? now
          finishAt = patch.finishAt
        } else {
          startedAt = now
          finishAt = addSeconds(now, goal.buildTime)
        }
      }

      return {
        ...goal,
        quantity: quantity ?? goal.quantity,
        status,
        startedAt: status === 'crafting' ? startedAt : null,
        finishAt: status === 'crafting' ? finishAt : null,
        updatedAt: now,
      }
    }),
  }
}

export function deleteGuestCraftingGoal(state: GuestCraftingState, id: string): GuestCraftingState {
  return { ...state, goals: state.goals.filter((goal) => goal.id !== id) }
}

export function guestCraftingGoalName(
  goal: Pick<GuestCraftingGoal, 'nameEn' | 'nameZh'>,
  lang: WorldStateLang,
): string {
  return lang === 'zh-CN' ? goal.nameZh || goal.nameEn : goal.nameEn || goal.nameZh
}

export function guestCraftingGoalType(
  goal: Pick<GuestCraftingGoal, 'typeName' | 'typeNameEn' | 'typeNameZh'>,
  lang: WorldStateLang,
): string {
  return lang === 'zh-CN'
    ? goal.typeNameZh || goal.typeName || goal.typeNameEn
    : goal.typeNameEn || goal.typeName || goal.typeNameZh
}

export function toGuestCraftingMergePayload(state: GuestCraftingState): CraftingMergeGoal[] {
  return state.goals.map((goal) => ({
    id: goal.id,
    targetId: goal.targetId,
    quantity: goal.quantity,
    status: goal.status,
    startedAt: goal.startedAt,
    finishAt: goal.finishAt,
  }))
}

export function flattenCraftingTree(root: CraftingTreeNode): CraftingTreeRow[] {
  const rows: CraftingTreeRow[] = []
  function walk(node: CraftingTreeNode, depth: number) {
    rows.push({ node, depth })
    for (const child of node.children) walk(child, depth + 1)
  }
  walk(root, 0)
  return rows
}

export function formatBuildSeconds(
  totalSeconds: number,
  units: { d: string; h: string; m: string; s: string },
): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  const parts: string[] = []
  if (days > 0) parts.push(`${days}${units.d}`)
  if (hours > 0) parts.push(`${hours}${units.h}`)
  if (days === 0 && minutes > 0) parts.push(`${minutes}${units.m}`)
  if (parts.length === 0) parts.push(`${seconds}${units.s}`)
  return parts.join(' ')
}
