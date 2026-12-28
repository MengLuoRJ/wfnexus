import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { AppRealm } from '@wfnexus/desktop-shared/types/desktop.type'
import type {
  CraftingGoalStatus,
  CraftingMaterial,
  CraftingTargetDetailDto,
  CraftingTargetSummary,
} from '@/api/crafting'
import type { MaterialOption } from '@/api/planning'
import { mergeCraftingGoals, type CraftingMergeGoal } from '@/api/crafting'
import { mergeMaterialGoals } from '@/api/planning'
import { mergeTodos } from '@/api/todos'
import type { WorldStateLang } from '@/api/worldstate'

export type GuestTodoCategory = 'daily' | 'weekly' | 'limited'

export interface GuestTodo {
  id: string
  category: GuestTodoCategory
  recurring: boolean
  title: string
  note: string | null
  dueAt: string | null
  completed: boolean
  quantity: number
  progress: number
  createdAt: string
  updatedAt: string
}

export interface GuestCraftingGoal {
  id: string
  targetId: string
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
  createdAt: string
  updatedAt: string
  target: CraftingTargetSummary
  materials: CraftingMaterial[]
}

export interface GuestMaterialGoal {
  id: string
  resourceId: string
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
  updatedAt: string
  resource: MaterialOption
}

export interface GuestInventoryItem {
  uniqueName: string
  quantity: number
}

const KEY_TODOS = 'wfnexus.guestTodos.v1'
const KEY_CRAFTING = 'wfnexus.guestCrafting.v1'
const KEY_MATERIALS = 'wfnexus.guestMaterials.v1'
const KEY_INVENTORY = 'wfnexus.guestInventory.v1'

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeArray(key: string, value: unknown[]): void {
  try {
    if (value.length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage failures keep the guest data in memory for the current session.
  }
}

function nowIso(): string {
  return new Date().toISOString()
}

export const useGuestPlanningStore = defineStore('guestPlanning', () => {
  const loaded = ref(false)
  const realm = ref<AppRealm>('global')
  const todos = ref<GuestTodo[]>([])
  const craftingGoals = ref<GuestCraftingGoal[]>([])
  const materialGoals = ref<GuestMaterialGoal[]>([])
  const inventory = ref<GuestInventoryItem[]>([])

  const hasData = computed(
    () =>
      todos.value.length > 0 ||
      craftingGoals.value.length > 0 ||
      materialGoals.value.length > 0 ||
      inventory.value.some((item) => item.quantity > 0),
  )

  function key(base: string, targetRealm: AppRealm): string {
    return `${base}.${targetRealm}`
  }

  function load(targetRealm: AppRealm): void {
    realm.value = targetRealm
    todos.value = readArray<GuestTodo>(key(KEY_TODOS, targetRealm))
    craftingGoals.value = readArray<GuestCraftingGoal>(key(KEY_CRAFTING, targetRealm))
    materialGoals.value = readArray<GuestMaterialGoal>(key(KEY_MATERIALS, targetRealm))
    inventory.value = readArray<GuestInventoryItem>(key(KEY_INVENTORY, targetRealm))
    loaded.value = true
  }

  function persist(): void {
    if (!loaded.value) return
    writeArray(key(KEY_TODOS, realm.value), todos.value)
    writeArray(key(KEY_CRAFTING, realm.value), craftingGoals.value)
    writeArray(key(KEY_MATERIALS, realm.value), materialGoals.value)
    writeArray(key(KEY_INVENTORY, realm.value), inventory.value)
  }

  watch([todos, craftingGoals, materialGoals, inventory], persist, { deep: true })

  // ---------- Todos ----------
  function addTodo(input: {
    title: string
    category?: GuestTodoCategory
    recurring?: boolean
    quantity?: number
    note?: string | null
  }): void {
    const now = nowIso()
    todos.value = [
      {
        id: crypto.randomUUID(),
        category: input.category ?? 'daily',
        recurring: input.recurring ?? false,
        title: input.title.trim(),
        note: input.note?.trim() || null,
        dueAt: null,
        completed: false,
        quantity: Math.max(1, Math.floor(input.quantity ?? 1)),
        progress: 0,
        createdAt: now,
        updatedAt: now,
      },
      ...todos.value,
    ]
  }

  function patchTodo(id: string, patch: Partial<GuestTodo>): void {
    todos.value = todos.value.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: nowIso() } : item,
    )
  }

  function removeTodo(id: string): void {
    todos.value = todos.value.filter((item) => item.id !== id)
  }

  // ---------- Crafting ----------
  function addCrafting(detail: CraftingTargetDetailDto, quantity = 1): void {
    const now = nowIso()
    const qty = Math.max(1, Math.min(999, Math.floor(quantity)))
    const goal: GuestCraftingGoal = {
      id: crypto.randomUUID(),
      targetId: detail.target.id,
      quantity: qty,
      status: 'planned',
      startedAt: null,
      finishAt: null,
      createdAt: now,
      updatedAt: now,
      target: detail.target,
      materials: detail.plan.materials.map((material) => ({
        ...material,
        count: material.count * qty,
      })),
    }
    craftingGoals.value = [goal, ...craftingGoals.value]
  }

  function patchCrafting(id: string, patch: Partial<GuestCraftingGoal>): void {
    craftingGoals.value = craftingGoals.value.map((goal) =>
      goal.id === id ? { ...goal, ...patch, updatedAt: nowIso() } : goal,
    )
  }

  function removeCrafting(id: string): void {
    craftingGoals.value = craftingGoals.value.filter((goal) => goal.id !== id)
  }

  // ---------- Materials ----------
  function addMaterial(resource: MaterialOption, quantity = 1): void {
    if (materialGoals.value.some((goal) => goal.resourceId === resource.id)) return
    const now = nowIso()
    const goal: GuestMaterialGoal = {
      id: crypto.randomUUID(),
      resourceId: resource.id,
      quantity: Math.max(1, Math.floor(quantity)),
      progress: 0,
      completed: false,
      createdAt: now,
      updatedAt: now,
      resource,
    }
    materialGoals.value = [goal, ...materialGoals.value]
  }

  function patchMaterial(id: string, patch: Partial<GuestMaterialGoal>): void {
    materialGoals.value = materialGoals.value.map((goal) =>
      goal.id === id ? { ...goal, ...patch, updatedAt: nowIso() } : goal,
    )
  }

  function removeMaterial(id: string): void {
    materialGoals.value = materialGoals.value.filter((goal) => goal.id !== id)
  }

  function setInventory(uniqueName: string, quantity: number): void {
    const value = Math.max(0, Math.floor(quantity))
    const existing = inventory.value.find((item) => item.uniqueName === uniqueName)
    if (existing) {
      inventory.value = inventory.value.map((item) =>
        item.uniqueName === uniqueName ? { ...item, quantity: value } : item,
      )
    } else if (value > 0) {
      inventory.value = [...inventory.value, { uniqueName, quantity: value }]
    }
  }

  async function mergeToAccount(
    targetRealm: AppRealm,
    lang: WorldStateLang,
  ): Promise<{ todos: number; goals: number; materials: number } | null> {
    if (!hasData.value) return null
    const custom = todos.value.map((item) => ({
      id: item.id,
      category: item.category,
      recurring: item.recurring,
      title: item.title,
      note: item.note,
      quantity: item.quantity,
      progress: item.progress,
      completed: item.completed,
    }))
    const todoResult = await mergeTodos({ realm: targetRealm, custom, system: [] })
    const goals: CraftingMergeGoal[] = craftingGoals.value.map((goal) => ({
      targetId: goal.targetId,
      quantity: goal.quantity,
      status: goal.status,
      startedAt: goal.startedAt,
      finishAt: goal.finishAt,
    }))
    let mergedGoals = 0
    if (goals.length > 0) {
      const result = await mergeCraftingGoals(lang, { realm: targetRealm, goals })
      mergedGoals = result.merged.goals
    }
    let mergedMaterials = 0
    const materials = materialGoals.value.map((goal) => ({
      resourceId: goal.resourceId,
      quantity: goal.quantity,
      progress: goal.progress,
      completed: goal.completed,
    }))
    const inv = inventory.value.filter((item) => item.quantity > 0)
    if (materials.length > 0 || inv.length > 0) {
      const result = await mergeMaterialGoals(lang, {
        realm: targetRealm,
        materials,
        inventory: inv.map((item) => ({ uniqueName: item.uniqueName, quantity: item.quantity })),
      })
      mergedMaterials = result.merged.materials
    }
    todos.value = []
    craftingGoals.value = []
    materialGoals.value = []
    inventory.value = []
    persist()
    return {
      todos: todoResult.merged.custom + todoResult.merged.system,
      goals: mergedGoals,
      materials: mergedMaterials,
    }
  }

  return {
    loaded,
    realm,
    todos,
    craftingGoals,
    materialGoals,
    inventory,
    hasData,
    load,
    addTodo,
    patchTodo,
    removeTodo,
    addCrafting,
    patchCrafting,
    removeCrafting,
    addMaterial,
    patchMaterial,
    removeMaterial,
    setInventory,
    mergeToAccount,
  }
})
