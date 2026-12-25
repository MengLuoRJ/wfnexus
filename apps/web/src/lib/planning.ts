import type {
  GuestInventoryMergeItem,
  GuestMaterialMergeItem,
  MaterialSource,
} from '@/api/planning'
import { getActiveRealm } from '@/lib/app-context'
import type { AppRealm } from '@/lib/locale'
import { readRealmScopedItem, realmStorageKey } from '@/lib/realm-storage'
import type { WorldStateLang } from '@/api/worldstate'

export const GUEST_MATERIALS_STORAGE_KEY = 'wfnexus.guestMaterials.v1'
export function guestMaterialsStorageKey(realm: AppRealm = getActiveRealm()): string {
  return realmStorageKey(GUEST_MATERIALS_STORAGE_KEY, realm)
}
export const MAX_MATERIAL_AMOUNT = 2_147_483_647

export interface GuestMaterialGoal {
  id: string
  resourceId: string
  uniqueName: string
  nameEn: string
  nameZh: string
  typeNameEn: string
  typeNameZh: string
  imageUrl: string | null
  dropCount: number
  source: MaterialSource
  craftingTargetId: string | null
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface GuestMaterialState {
  materials: GuestMaterialGoal[]
  inventory: Record<string, number>
}

export interface GuestMaterialGoalInput {
  resourceId: string
  uniqueName: string
  nameEn: string
  nameZh: string
  typeNameEn: string
  typeNameZh: string
  imageUrl: string | null
  dropCount?: number
  source?: MaterialSource
  craftingTargetId?: string | null
  quantity?: number
}

export interface GuestMaterialPatch {
  quantity?: number
  progress?: number
  completed?: boolean
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function emptyGuestMaterials(): GuestMaterialState {
  return { materials: [], inventory: {} }
}

function defaultStorage(): StorageLike | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function clampQuantity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > MAX_MATERIAL_AMOUNT) return null
  return value
}

function clampCollected(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 0 || value > MAX_MATERIAL_AMOUNT) return null
  return value
}

function parseInventory(value: unknown): Record<string, number> {
  const inventory: Record<string, number> = {}
  if (!isRecord(value)) return inventory
  for (const [uniqueName, raw] of Object.entries(value)) {
    if (!uniqueName.trim()) continue
    const quantity = clampCollected(raw)
    if (quantity === null || quantity <= 0) continue
    inventory[uniqueName] = quantity
  }
  return inventory
}

function parseGuestMaterial(value: unknown): GuestMaterialGoal | null {
  if (!isRecord(value)) return null
  if (
    typeof value.id !== 'string' ||
    !UUID_PATTERN.test(value.id) ||
    typeof value.resourceId !== 'string' ||
    !value.resourceId.trim() ||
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
  const rawProgress =
    typeof value.progress === 'number' && Number.isFinite(value.progress)
      ? Math.floor(value.progress)
      : value.completed === true
        ? quantity
        : 0
  const progress = Math.max(0, Math.min(rawProgress, quantity))
  const createdAt =
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
      ? value.createdAt
      : new Date().toISOString()
  const updatedAt =
    typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt))
      ? value.updatedAt
      : createdAt
  return {
    id: value.id,
    resourceId: value.resourceId.trim(),
    uniqueName: value.uniqueName,
    nameEn: value.nameEn.trim(),
    nameZh: value.nameZh.trim(),
    typeNameEn:
      typeof value.typeNameEn === 'string' && value.typeNameEn.trim()
        ? value.typeNameEn.trim()
        : typeof value.typeNameZh === 'string'
          ? value.typeNameZh.trim()
          : '',
    typeNameZh:
      typeof value.typeNameZh === 'string' && value.typeNameZh.trim()
        ? value.typeNameZh.trim()
        : typeof value.typeNameEn === 'string'
          ? value.typeNameEn.trim()
          : '',
    imageUrl: typeof value.imageUrl === 'string' && value.imageUrl ? value.imageUrl : null,
    dropCount:
      typeof value.dropCount === 'number' && Number.isFinite(value.dropCount) && value.dropCount >= 0
        ? Math.floor(value.dropCount)
        : 0,
    source: value.source === 'crafting' ? 'crafting' : 'resource',
    craftingTargetId:
      typeof value.craftingTargetId === 'string' && value.craftingTargetId.trim()
        ? value.craftingTargetId.trim()
        : null,
    quantity,
    progress,
    completed: progress >= quantity,
    createdAt,
    updatedAt,
  }
}

export function loadGuestMaterials(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): GuestMaterialState {
  if (!storage) return emptyGuestMaterials()
  let raw: string | null
  try {
    raw = readRealmScopedItem(storage, GUEST_MATERIALS_STORAGE_KEY, realm, [
      GUEST_MATERIALS_STORAGE_KEY,
    ])
  } catch {
    return emptyGuestMaterials()
  }
  if (!raw) return emptyGuestMaterials()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.materials)) return emptyGuestMaterials()
    const materials: GuestMaterialGoal[] = []
    const seenResources = new Set<string>()
    for (const entry of parsed.materials) {
      const material = parseGuestMaterial(entry)
      if (!material || seenResources.has(material.resourceId)) continue
      seenResources.add(material.resourceId)
      materials.push(material)
    }
    return { materials, inventory: parseInventory(parsed.inventory) }
  } catch {
    return emptyGuestMaterials()
  }
}

export function saveGuestMaterials(
  state: GuestMaterialState,
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.setItem(guestMaterialsStorageKey(realm), JSON.stringify(state))
  } catch {
    // Storage may be unavailable or full; guest mode keeps working in memory.
  }
}

export function clearGuestMaterials(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.removeItem(guestMaterialsStorageKey(realm))
  } catch {
    // Ignore storage removal failures.
  }
}

export function hasGuestMaterials(state: GuestMaterialState): boolean {
  return state.materials.length > 0 || Object.keys(state.inventory).length > 0
}

export function guestCollected(
  state: GuestMaterialState,
  uniqueName: string,
): number {
  return state.inventory[uniqueName] ?? 0
}

export function setGuestCollected(
  state: GuestMaterialState,
  uniqueName: string,
  quantity: number,
): GuestMaterialState {
  const next = clampCollected(quantity) ?? 0
  const inventory = { ...state.inventory }
  if (next <= 0) delete inventory[uniqueName]
  else inventory[uniqueName] = next
  return { ...state, inventory }
}

export function consumeGuestInventory(
  state: GuestMaterialState,
  items: Array<{ uniqueName: string; count: number }>,
): GuestMaterialState | null {
  const required = new Map<string, number>()
  for (const item of items) {
    required.set(item.uniqueName, (required.get(item.uniqueName) ?? 0) + item.count)
  }
  for (const [uniqueName, count] of required) {
    if ((state.inventory[uniqueName] ?? 0) < count) return null
  }
  const inventory = { ...state.inventory }
  for (const [uniqueName, count] of required) {
    const next = (inventory[uniqueName] ?? 0) - count
    if (next <= 0) delete inventory[uniqueName]
    else inventory[uniqueName] = next
  }
  return { ...state, inventory }
}

export function guestInventoryMergeItems(state: GuestMaterialState): GuestInventoryMergeItem[] {
  return Object.entries(state.inventory)
    .filter(([, quantity]) => quantity > 0)
    .map(([uniqueName, quantity]) => ({ uniqueName, quantity }))
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const random = Math.random().toString(16).slice(2).padEnd(12, '0')
  return `00000000-0000-4000-8000-${random.slice(0, 12)}`
}

export function addGuestMaterialGoal(
  state: GuestMaterialState,
  input: GuestMaterialGoalInput,
  now: string = new Date().toISOString(),
): GuestMaterialState {
  if (state.materials.some((item) => item.resourceId === input.resourceId)) return state
  const material: GuestMaterialGoal = {
    id: createClientId(),
    resourceId: input.resourceId,
    uniqueName: input.uniqueName,
    nameEn: input.nameEn,
    nameZh: input.nameZh,
    typeNameEn: input.typeNameEn,
    typeNameZh: input.typeNameZh,
    imageUrl: input.imageUrl,
    dropCount: input.dropCount ?? 0,
    source: input.source ?? 'resource',
    craftingTargetId: input.craftingTargetId?.trim() || null,
    quantity: clampQuantity(input.quantity) ?? 1,
    progress: 0,
    completed: false,
    createdAt: now,
    updatedAt: now,
  }
  return { ...state, materials: [...state.materials, material] }
}

export function updateGuestMaterialGoal(
  state: GuestMaterialState,
  id: string,
  patch: GuestMaterialPatch,
  now: string = new Date().toISOString(),
): GuestMaterialState {
  const target = state.materials.find((item) => item.id === id)
  if (!target) return state
  let nextState = state
  const currentCollected = guestCollected(state, target.uniqueName)
  if (patch.progress !== undefined) {
    nextState = setGuestCollected(state, target.uniqueName, patch.progress)
  } else if (patch.completed !== undefined) {
    const nextQuantity =
      patch.quantity !== undefined ? (clampQuantity(patch.quantity) ?? target.quantity) : target.quantity
    nextState = setGuestCollected(
      state,
      target.uniqueName,
      patch.completed ? Math.max(currentCollected, nextQuantity) : 0,
    )
  }
  return {
    ...nextState,
    materials: nextState.materials.map((item) => {
      if (item.id !== id) return item
      const quantity = patch.quantity !== undefined ? clampQuantity(patch.quantity) : null
      const nextQuantity = quantity ?? item.quantity
      const collected = guestCollected(nextState, item.uniqueName)
      const progress = Math.min(collected, nextQuantity)
      return {
        ...item,
        quantity: nextQuantity,
        progress,
        completed: progress >= nextQuantity,
        updatedAt: now,
      }
    }),
  }
}

export function deleteGuestMaterialGoal(
  state: GuestMaterialState,
  id: string,
): GuestMaterialState {
  return { ...state, materials: state.materials.filter((item) => item.id !== id) }
}

export function guestMaterialGoalName(
  material: Pick<GuestMaterialGoal, 'nameEn' | 'nameZh'>,
  lang: WorldStateLang,
): string {
  return lang === 'zh-CN' ? material.nameZh || material.nameEn : material.nameEn || material.nameZh
}

export function guestMaterialGoalType(
  material: Pick<GuestMaterialGoal, 'typeNameEn' | 'typeNameZh'>,
  lang: WorldStateLang,
): string {
  return lang === 'zh-CN'
    ? material.typeNameZh || material.typeNameEn
    : material.typeNameEn || material.typeNameZh
}

export function toGuestMaterialMergePayload(state: GuestMaterialState): GuestMaterialMergeItem[] {
  return state.materials.map((item) => ({
    id: item.id,
    resourceId: item.resourceId,
    quantity: item.quantity,
    progress: item.progress,
    completed: item.completed,
  }))
}

export function sortMaterialGoals<T extends { completed: boolean; createdAt: string }>(
  materials: T[],
): T[] {
  return [...materials].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    return Date.parse(a.createdAt) - Date.parse(b.createdAt)
  })
}
