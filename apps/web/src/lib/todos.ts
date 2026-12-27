import type { TodoCategory, TodoItem } from '@/api/todos'
import type { WorldStateDto } from '@/api/worldstate'
import { getActiveRealm } from '@/lib/app-context'
import type { AppRealm } from '@/lib/locale'
import { readRealmScopedItem, realmStorageKey } from '@/lib/realm-storage'

export const GUEST_TODOS_STORAGE_KEY = 'wfnexus.guestTodos.v1'
export function guestTodosStorageKey(realm: AppRealm = getActiveRealm()): string {
  return realmStorageKey(GUEST_TODOS_STORAGE_KEY, realm)
}

export type SystemTaskCategory = TodoCategory
export type { TodoCategory }

export const SYSTEM_TASK_CATEGORIES: SystemTaskCategory[] = ['daily', 'weekly', 'limited']

export interface SystemTask {
  sourceKey: string
  cycleKey: string
  category: SystemTaskCategory
  title: string
  subtitle: string | null
  dueAt: string | null
}

export type TranslateFn = (key: string, params?: Record<string, unknown>) => string

export interface GuestCustomTodo {
  id: string
  category: TodoCategory
  recurring: boolean
  cycleKey: string | null
  title: string
  note: string | null
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface GuestSystemTodo {
  sourceKey: string
  cycleKey: string
  category: TodoCategory
  recurring: boolean
  title: string
  dueAt: string | null
  completed: boolean
  updatedAt: string
}

export interface GuestTodoState {
  custom: GuestCustomTodo[]
  system: GuestSystemTodo[]
}

export interface GuestMergePayload {
  custom: Array<{
    id: string
    category: TodoCategory
    recurring: boolean
    cycleKey: string | null
    title: string
    note: string | null
    quantity: number
    progress: number
    completed: boolean
  }>
  system: Array<{
    sourceKey: string
    cycleKey: string
    category: TodoCategory
    recurring: boolean
    title: string
    dueAt: string | null
    completed: boolean
  }>
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const DAILY_SYSTEM_SOURCES = new Set([
  'sortie',
  'arbitration',
  'steelPathIncursions',
  'nightwaveDaily',
])
const WEEKLY_SYSTEM_SOURCES = new Set([
  'archonHunt',
  'nightwaveWeekly',
  'descendia',
  'steelPathShop',
  'clanWeekly',
])

export function inferSystemCategory(sourceKey: string): TodoCategory {
  if (DAILY_SYSTEM_SOURCES.has(sourceKey)) return 'daily'
  if (WEEKLY_SYSTEM_SOURCES.has(sourceKey) || sourceKey.startsWith('archimedea.')) {
    return 'weekly'
  }
  return 'limited'
}

export function currentDailyCycleKey(nowMs: number): string {
  const date = new Date(nowMs)
  const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
  return new Date(next).toISOString()
}

export function currentWeeklyCycleKey(nowMs: number): string {
  const date = new Date(nowMs)
  const day = date.getUTCDay()
  const daysUntilMonday = (8 - day) % 7 || 7
  const next = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + daysUntilMonday,
  )
  return new Date(next).toISOString()
}

export function currentCycleKeyFor(
  category: TodoCategory,
  dailyReset: string | null | undefined,
  weeklyReset: string | null | undefined,
  nowMs: number,
): string | null {
  if (category === 'limited') return null
  if (category === 'daily') return dailyReset || currentDailyCycleKey(nowMs)
  return weeklyReset || currentWeeklyCycleKey(nowMs)
}

export function isCycleCompleted(
  completed: boolean,
  storedCycleKey: string | null,
  currentCycleKey: string | null,
): boolean {
  if (!completed) return false
  if (currentCycleKey === null) return true
  return storedCycleKey === currentCycleKey
}

export function emptyGuestTodos(): GuestTodoState {
  return { custom: [], system: [] }
}

function defaultStorage(): StorageLike | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseCategory(value: unknown, fallback: TodoCategory): TodoCategory {
  if (value === 'daily' || value === 'weekly' || value === 'limited') return value
  return fallback
}

function parseGuestCustom(value: unknown): GuestCustomTodo | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || typeof value.title !== 'string') return null
  const title = value.title.trim()
  if (!title) return null
  const category = parseCategory(value.category, 'limited')
  const recurring = category === 'limited' ? false : value.recurring === true
  const cycleKey =
    category === 'limited'
      ? null
      : typeof value.cycleKey === 'string' && value.cycleKey.trim()
        ? value.cycleKey.trim()
        : null
  const rawQuantity = typeof value.quantity === 'number' ? Math.floor(value.quantity) : 1
  const quantity = rawQuantity >= 1 && rawQuantity <= 999 ? rawQuantity : 1
  const rawProgress =
    typeof value.progress === 'number' && Number.isFinite(value.progress)
      ? Math.floor(value.progress)
      : value.completed === true
        ? quantity
        : 0
  const progress = Math.max(0, Math.min(rawProgress, quantity))
  return {
    id: value.id,
    category,
    recurring,
    cycleKey,
    title,
    note: typeof value.note === 'string' && value.note.trim() ? value.note.trim() : null,
    quantity,
    progress,
    completed: progress >= quantity,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  }
}

function parseGuestSystem(value: unknown): GuestSystemTodo | null {
  if (!isRecord(value)) return null
  if (
    typeof value.sourceKey !== 'string' ||
    typeof value.cycleKey !== 'string' ||
    typeof value.title !== 'string'
  ) {
    return null
  }
  if (!value.sourceKey.trim() || !value.cycleKey.trim() || !value.title.trim()) return null
  const sourceKey = value.sourceKey.trim()
  return {
    sourceKey,
    cycleKey: value.cycleKey.trim(),
    category: parseCategory(value.category, inferSystemCategory(sourceKey)),
    recurring: value.recurring !== false,
    title: value.title.trim(),
    dueAt: typeof value.dueAt === 'string' ? value.dueAt : null,
    completed: value.completed === true,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  }
}

export function loadGuestTodos(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): GuestTodoState {
  if (!storage) return emptyGuestTodos()
  let raw: string | null
  try {
    raw = readRealmScopedItem(storage, GUEST_TODOS_STORAGE_KEY, realm, [GUEST_TODOS_STORAGE_KEY])
  } catch {
    return emptyGuestTodos()
  }
  if (!raw) return emptyGuestTodos()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return emptyGuestTodos()
    const custom = Array.isArray(parsed.custom)
      ? parsed.custom.map(parseGuestCustom).filter((item): item is GuestCustomTodo => Boolean(item))
      : []
    const system = Array.isArray(parsed.system)
      ? parsed.system.map(parseGuestSystem).filter((item): item is GuestSystemTodo => Boolean(item))
      : []
    return { custom, system }
  } catch {
    return emptyGuestTodos()
  }
}

export function saveGuestTodos(
  state: GuestTodoState,
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.setItem(guestTodosStorageKey(realm), JSON.stringify(state))
  } catch {
    // Local storage may be unavailable or full; guest mode keeps working in memory.
  }
}

export function clearGuestTodos(
  storage: StorageLike | null = defaultStorage(),
  realm: AppRealm = getActiveRealm(),
): void {
  if (!storage) return
  try {
    storage.removeItem(guestTodosStorageKey(realm))
  } catch {
    // Ignore storage removal failures.
  }
}

export function hasGuestTodos(state: GuestTodoState): boolean {
  return state.custom.length > 0 || state.system.length > 0
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const random = Math.random().toString(16).slice(2).padEnd(12, '0')
  return `00000000-0000-4000-8000-${random.slice(0, 12)}`
}

export function addGuestCustomTodo(
  state: GuestTodoState,
  input: {
    title: string
    note?: string | null
    category?: TodoCategory
    recurring?: boolean
    cycleKey?: string | null
    quantity?: number
  },
  now: string = new Date().toISOString(),
): GuestTodoState {
  const title = input.title.trim()
  if (!title) return state
  const category = input.category ?? 'limited'
  const recurring = category === 'limited' ? false : input.recurring === true
  const cycleKey = category === 'limited' ? null : (input.cycleKey ?? null)
  const rawQuantity = input.quantity !== undefined ? Math.floor(input.quantity) : 1
  const quantity = rawQuantity >= 1 && rawQuantity <= 999 ? rawQuantity : 1
  const note = input.note?.trim() ? input.note.trim() : null
  const todo: GuestCustomTodo = {
    id: createClientId(),
    category,
    recurring,
    cycleKey,
    title,
    note,
    quantity,
    progress: 0,
    completed: false,
    createdAt: now,
    updatedAt: now,
  }
  return { ...state, custom: [...state.custom, todo] }
}

export function updateGuestCustomTodo(
  state: GuestTodoState,
  id: string,
  patch: {
    title?: string
    note?: string | null
    completed?: boolean
    quantity?: number
    progress?: number
    cycleKey?: string | null
  },
  now: string = new Date().toISOString(),
): GuestTodoState {
  const exists = state.custom.some((item) => item.id === id)
  if (!exists) return state
  return {
    ...state,
    custom: state.custom.map((item) => {
      if (item.id !== id) return item
      const nextTitle = patch.title !== undefined ? patch.title.trim() : item.title
      const rawNote = patch.note
      const nextNote =
        rawNote !== undefined ? (rawNote && rawNote.trim() ? rawNote.trim() : null) : item.note
      const rawQuantity =
        patch.quantity !== undefined ? Math.floor(patch.quantity) : item.quantity
      const quantity = rawQuantity >= 1 && rawQuantity <= 999 ? rawQuantity : item.quantity
      const rawProgress =
        patch.progress !== undefined
          ? Math.floor(patch.progress)
          : patch.completed !== undefined
            ? (patch.completed ? quantity : 0)
            : item.progress
      const progress = Math.max(0, Math.min(rawProgress, quantity))
      return {
        ...item,
        title: nextTitle || item.title,
        note: nextNote,
        quantity,
        progress,
        completed: progress >= quantity,
        cycleKey: patch.cycleKey !== undefined ? patch.cycleKey : item.cycleKey,
        updatedAt: now,
      }
    }),
  }
}

export function deleteGuestCustomTodo(state: GuestTodoState, id: string): GuestTodoState {
  return { ...state, custom: state.custom.filter((item) => item.id !== id) }
}

export function upsertGuestSystemTodo(
  state: GuestTodoState,
  input: {
    sourceKey: string
    cycleKey: string
    category?: TodoCategory
    recurring?: boolean
    title: string
    dueAt: string | null
    completed: boolean
  },
  now: string = new Date().toISOString(),
): GuestTodoState {
  const entry: GuestSystemTodo = {
    sourceKey: input.sourceKey,
    cycleKey: input.cycleKey,
    category: input.category ?? inferSystemCategory(input.sourceKey),
    recurring: input.recurring ?? true,
    title: input.title,
    dueAt: input.dueAt,
    completed: input.completed,
    updatedAt: now,
  }
  const system = state.system.filter((item) => item.sourceKey !== input.sourceKey)
  return { ...state, system: [...system, entry] }
}

export function deleteGuestSystemTodo(state: GuestTodoState, sourceKey: string): GuestTodoState {
  return { ...state, system: state.system.filter((item) => item.sourceKey !== sourceKey) }
}

export function findGuestSystemTodo(
  state: GuestTodoState,
  task: Pick<SystemTask, 'sourceKey'>,
): GuestSystemTodo | null {
  return state.system.find((item) => item.sourceKey === task.sourceKey) ?? null
}

export function findServerSystemTodo(
  items: TodoItem[] | undefined,
  task: Pick<SystemTask, 'sourceKey'>,
): TodoItem | null {
  if (!items) return null
  return (
    items.find((item) => item.kind === 'system' && item.sourceKey === task.sourceKey) ?? null
  )
}

export function toGuestMergePayload(state: GuestTodoState): GuestMergePayload {
  return {
    custom: state.custom.map((item) => ({
      id: item.id,
      category: item.category,
      recurring: item.recurring,
      cycleKey: item.cycleKey,
      title: item.title,
      note: item.note,
      quantity: item.quantity,
      progress: item.progress,
      completed: item.completed,
    })),
    system: state.system.map((item) => ({
      sourceKey: item.sourceKey,
      cycleKey: item.cycleKey,
      category: item.category,
      recurring: item.recurring,
      title: item.title,
      dueAt: item.dueAt,
      completed: item.completed,
    })),
  }
}

export function sortCustomTodos<T extends { completed: boolean; createdAt: string }>(
  todos: T[],
): T[] {
  return [...todos].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    return Date.parse(b.createdAt) - Date.parse(a.createdAt)
  })
}

function cycleKey(activation: string | null | undefined, expiry: string | null | undefined): string {
  return `${activation ?? ''}|${expiry ?? ''}`
}

function joinMissionTypes(missions: Array<{ missionType: string }>): string | null {
  const names = missions.map((mission) => mission.missionType).filter(Boolean)
  return names.length ? names.join(' · ') : null
}

export function buildSystemTasks(worldState: WorldStateDto, t: TranslateFn): SystemTask[] {
  const tasks: SystemTask[] = []
  const { world } = worldState

  if (worldState.sortie) {
    const sortie = worldState.sortie
    tasks.push({
      sourceKey: 'sortie',
      cycleKey: cycleKey(sortie.activation, sortie.expiry),
      category: 'daily',
      title: t('todos.system.sortie.title'),
      subtitle: joinMissionTypes(sortie.missions),
      dueAt: sortie.expiry,
    })
  }

  if (worldState.arbitration) {
    const arbitration = worldState.arbitration
    tasks.push({
      sourceKey: 'arbitration',
      cycleKey: cycleKey(arbitration.activation, arbitration.expiry),
      category: 'daily',
      title: t('todos.system.arbitration.title'),
      subtitle: `${arbitration.missionType} · ${arbitration.node}`,
      dueAt: arbitration.expiry,
    })
  }

  if (worldState.steelPath?.incursions) {
    const incursions = worldState.steelPath.incursions
    const nodeNames = incursions.nodes.map((node) => node.nodeName).filter(Boolean)
    tasks.push({
      sourceKey: 'steelPathIncursions',
      cycleKey: cycleKey(incursions.activation, incursions.expiry),
      category: 'daily',
      title: t('todos.system.steelPathIncursions.title'),
      subtitle: nodeNames.length ? nodeNames.join(' · ') : null,
      dueAt: incursions.expiry,
    })
  }

  const challenges = worldState.nightwave?.activeChallenges ?? []
  const dailyChallenges = challenges.filter(
    (challenge) => challenge.isDaily && !challenge.isPermanent,
  )
  if (dailyChallenges.length > 0) {
    tasks.push({
      sourceKey: 'nightwaveDaily',
      cycleKey: world.dailyReset,
      category: 'daily',
      title: t('todos.system.nightwaveDaily.title', { count: dailyChallenges.length }),
      subtitle: t('todos.system.nightwaveDaily.subtitle', { count: dailyChallenges.length }),
      dueAt: world.dailyReset,
    })
  }

  if (worldState.archonHunt) {
    const archonHunt = worldState.archonHunt
    tasks.push({
      sourceKey: 'archonHunt',
      cycleKey: cycleKey(archonHunt.activation, archonHunt.expiry),
      category: 'weekly',
      title: t('todos.system.archonHunt.title'),
      subtitle: archonHunt.boss ?? joinMissionTypes(archonHunt.missions),
      dueAt: archonHunt.expiry,
    })
  }

  const weeklyChallenges = challenges.filter(
    (challenge) => !challenge.isDaily && !challenge.isPermanent,
  )
  if (weeklyChallenges.length > 0) {
    tasks.push({
      sourceKey: 'nightwaveWeekly',
      cycleKey: world.weeklyReset,
      category: 'weekly',
      title: t('todos.system.nightwaveWeekly.title', { count: weeklyChallenges.length }),
      subtitle: t('todos.system.nightwaveWeekly.subtitle', { count: weeklyChallenges.length }),
      dueAt: world.weeklyReset,
    })
  }

  for (const entry of worldState.archimedea) {
    tasks.push({
      sourceKey: `archimedea.${entry.typeId}`,
      cycleKey: cycleKey(entry.activation, entry.expiry),
      category: 'weekly',
      title: t(`todos.system.archimedea.${entry.typeId}`),
      subtitle: joinMissionTypes(entry.missions),
      dueAt: entry.expiry,
    })
  }

  if (worldState.descendia) {
    const descendia = worldState.descendia
    const pairKey =
      descendia.activation || descendia.expiry
        ? `${descendia.activation ?? ''}|${descendia.expiry ?? ''}`
        : `descendia:${descendia.id}`
    tasks.push({
      sourceKey: 'descendia',
      cycleKey: pairKey,
      category: 'weekly',
      title: t('todos.system.descendia.title'),
      subtitle: null,
      dueAt: descendia.expiry,
    })
  }

  if (worldState.steelPath) {
    const steelPath = worldState.steelPath
    const currentReward = steelPath.currentReward
    const rotationNames = steelPath.rotation.slice(0, 3).map((reward) => reward.name).filter(Boolean)
    const subtitle = currentReward
      ? t('todos.system.steelPathShop.subtitle', {
          reward: currentReward.name,
          cost: currentReward.cost,
        })
      : rotationNames.length > 0
        ? t('todos.system.steelPathShop.rotationSubtitle', { items: rotationNames.join(' · ') })
        : null
    tasks.push({
      sourceKey: 'steelPathShop',
      cycleKey: cycleKey(steelPath.activation, steelPath.expiry),
      category: 'weekly',
      title: t('todos.system.steelPathShop.title'),
      subtitle,
      dueAt: steelPath.expiry,
    })
  }

  const clanWeeks = worldState.clanWeekly?.weeks ?? []
  if (clanWeeks.length > 0) {
    const region = clanWeeks[0]?.bonusRegion?.trim()
    tasks.push({
      sourceKey: 'clanWeekly',
      cycleKey: world.weeklyReset,
      category: 'weekly',
      title: t('todos.system.clanWeekly.title'),
      subtitle: region ? t('todos.system.clanWeekly.subtitle', { region }) : null,
      dueAt: world.weeklyReset,
    })
  }

  if (worldState.voidTrader) {
    const trader = worldState.voidTrader
    tasks.push({
      sourceKey: 'voidTrader',
      cycleKey: cycleKey(trader.activation, trader.expiry),
      category: 'limited',
      title: t('todos.system.voidTrader.title'),
      subtitle: trader.active
        ? t('todos.system.voidTrader.subtitleActive', { location: trader.location })
        : t('todos.system.voidTrader.subtitleUpcoming', { location: trader.location }),
      dueAt: trader.expiry,
    })
  }

  for (const event of worldState.events) {
    if (!event.expiry) continue
    tasks.push({
      sourceKey: `event.${event.id}`,
      cycleKey: cycleKey(event.activation, event.expiry),
      category: 'limited',
      title: event.description.trim() || t('todos.system.eventFallback'),
      subtitle: event.node,
      dueAt: event.expiry,
    })
  }

  return tasks
}

export function groupSystemTasks(
  tasks: SystemTask[],
): Array<{ category: SystemTaskCategory; tasks: SystemTask[] }> {
  return SYSTEM_TASK_CATEGORIES.map((category) => ({
    category,
    tasks: tasks.filter((task) => task.category === category),
  })).filter((group) => group.tasks.length > 0)
}

export function taskToSystemTodoInput(
  task: SystemTask,
  completed: boolean,
  recurring = true,
) {
  return {
    sourceKey: task.sourceKey,
    cycleKey: task.cycleKey,
    category: task.category,
    recurring,
    title: task.title,
    dueAt: task.dueAt,
    completed,
  }
}
