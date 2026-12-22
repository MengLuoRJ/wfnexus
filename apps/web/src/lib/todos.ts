import type { WorldStateDto } from '@/api/worldstate'
import type { TodoItem } from '@/api/todos'

export const GUEST_TODOS_STORAGE_KEY = 'wfnexus.guestTodos.v1'

export type SystemTaskCategory = 'daily' | 'weekly' | 'limited'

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
  title: string
  note: string | null
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface GuestSystemTodo {
  sourceKey: string
  cycleKey: string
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
  custom: Array<{ id: string; title: string; note: string | null; completed: boolean }>
  system: Array<{
    sourceKey: string
    cycleKey: string
    title: string
    dueAt: string | null
    completed: boolean
  }>
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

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

function parseGuestCustom(value: unknown): GuestCustomTodo | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || typeof value.title !== 'string') return null
  const title = value.title.trim()
  if (!title) return null
  return {
    id: value.id,
    title,
    note: typeof value.note === 'string' && value.note.trim() ? value.note.trim() : null,
    completed: value.completed === true,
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
  return {
    sourceKey: value.sourceKey,
    cycleKey: value.cycleKey,
    title: value.title.trim(),
    dueAt: typeof value.dueAt === 'string' ? value.dueAt : null,
    completed: value.completed === true,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  }
}

export function loadGuestTodos(storage: StorageLike | null = defaultStorage()): GuestTodoState {
  if (!storage) return emptyGuestTodos()
  let raw: string | null
  try {
    raw = storage.getItem(GUEST_TODOS_STORAGE_KEY)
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
): void {
  if (!storage) return
  try {
    storage.setItem(GUEST_TODOS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Local storage may be unavailable or full; guest mode keeps working in memory.
  }
}

export function clearGuestTodos(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(GUEST_TODOS_STORAGE_KEY)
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
  input: { title: string; note?: string | null },
  now: string = new Date().toISOString(),
): GuestTodoState {
  const title = input.title.trim()
  if (!title) return state
  const note = input.note?.trim() ? input.note.trim() : null
  const todo: GuestCustomTodo = {
    id: createClientId(),
    title,
    note,
    completed: false,
    createdAt: now,
    updatedAt: now,
  }
  return { ...state, custom: [...state.custom, todo] }
}

export function updateGuestCustomTodo(
  state: GuestTodoState,
  id: string,
  patch: { title?: string; note?: string | null; completed?: boolean },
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
      return {
        ...item,
        title: nextTitle || item.title,
        note: nextNote,
        completed: patch.completed !== undefined ? patch.completed : item.completed,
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
    title: string
    dueAt: string | null
    completed: boolean
  },
  now: string = new Date().toISOString(),
): GuestTodoState {
  const entry: GuestSystemTodo = {
    sourceKey: input.sourceKey,
    cycleKey: input.cycleKey,
    title: input.title,
    dueAt: input.dueAt,
    completed: input.completed,
    updatedAt: now,
  }
  const system = state.system.filter((item) => item.sourceKey !== input.sourceKey)
  return { ...state, system: [...system, entry] }
}

export function findGuestSystemTodo(
  state: GuestTodoState,
  task: Pick<SystemTask, 'sourceKey' | 'cycleKey'>,
): GuestSystemTodo | null {
  return (
    state.system.find(
      (item) => item.sourceKey === task.sourceKey && item.cycleKey === task.cycleKey,
    ) ?? null
  )
}

export function findServerSystemTodo(
  items: TodoItem[] | undefined,
  task: Pick<SystemTask, 'sourceKey' | 'cycleKey'>,
): TodoItem | null {
  if (!items) return null
  return (
    items.find(
      (item) =>
        item.kind === 'system' &&
        item.sourceKey === task.sourceKey &&
        item.cycleKey === task.cycleKey,
    ) ?? null
  )
}

export function toGuestMergePayload(state: GuestTodoState): GuestMergePayload {
  return {
    custom: state.custom.map((item) => ({
      id: item.id,
      title: item.title,
      note: item.note,
      completed: item.completed,
    })),
    system: state.system.map((item) => ({
      sourceKey: item.sourceKey,
      cycleKey: item.cycleKey,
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
      subtitle: t('todos.system.nightwaveWeekly.subtitle', {
        count: weeklyChallenges.length,
      }),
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

  for (const operation of worldState.operations) {
    if (!operation.expiry) continue
    tasks.push({
      sourceKey: `operation.${operation.id}`,
      cycleKey: cycleKey(operation.activation, operation.expiry),
      category: 'limited',
      title: operation.description.trim() || t('todos.system.operationFallback'),
      subtitle: operation.node,
      dueAt: operation.expiry,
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

export function taskToSystemTodoInput(task: SystemTask, completed: boolean) {
  return {
    sourceKey: task.sourceKey,
    cycleKey: task.cycleKey,
    title: task.title,
    dueAt: task.dueAt,
    completed,
  }
}
