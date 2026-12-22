import { http } from '@/api/http'

export type TodoRealm = 'global' | 'cn'
export type TodoKind = 'system' | 'custom'

export interface TodoItem {
  id: string
  realm: TodoRealm
  kind: TodoKind
  sourceKey: string | null
  cycleKey: string | null
  title: string
  note: string | null
  dueAt: string | null
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface TodosResponse {
  realm: TodoRealm
  items: TodoItem[]
  serverTime: string
}

export interface CustomTodoInput {
  realm?: TodoRealm
  title: string
  note?: string | null
}

export interface CustomTodoPatch {
  title?: string
  note?: string | null
  completed?: boolean
}

export interface SystemTodoInput {
  realm?: TodoRealm
  sourceKey: string
  cycleKey: string
  title: string
  dueAt?: string | null
  completed: boolean
}

export interface GuestCustomMergeItem {
  id: string
  title: string
  note: string | null
  completed: boolean
}

export interface GuestSystemMergeItem {
  sourceKey: string
  cycleKey: string
  title: string
  dueAt: string | null
  completed: boolean
}

export interface MergeTodosInput {
  realm?: TodoRealm
  custom: GuestCustomMergeItem[]
  system: GuestSystemMergeItem[]
}

export interface MergeTodosResponse extends TodosResponse {
  merged: {
    custom: number
    system: number
  }
}

export function todosQueryKey(realm: TodoRealm, userId: string) {
  return ['todos', realm, userId] as const
}

export async function fetchTodos(realm: TodoRealm = 'global'): Promise<TodosResponse> {
  const response = await http.get<TodosResponse>('/api/v1/todos', {
    params: { realm },
  })
  return response.data
}

export async function createCustomTodo(input: CustomTodoInput): Promise<{ todo: TodoItem }> {
  const response = await http.post<{ todo: TodoItem }>('/api/v1/todos', {
    realm: input.realm ?? 'global',
    title: input.title,
    ...(input.note !== undefined ? { note: input.note } : {}),
  })
  return response.data
}

export async function updateCustomTodo(
  id: string,
  patch: CustomTodoPatch,
): Promise<{ todo: TodoItem }> {
  const response = await http.patch<{ todo: TodoItem }>(`/api/v1/todos/${id}`, patch)
  return response.data
}

export async function deleteCustomTodo(id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(`/api/v1/todos/${id}`)
  return response.data
}

export async function upsertSystemTodo(input: SystemTodoInput): Promise<{ todo: TodoItem }> {
  const response = await http.put<{ todo: TodoItem }>('/api/v1/todos/system', {
    realm: input.realm ?? 'global',
    sourceKey: input.sourceKey,
    cycleKey: input.cycleKey,
    title: input.title,
    ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
    completed: input.completed,
  })
  return response.data
}

export async function mergeTodos(input: MergeTodosInput): Promise<MergeTodosResponse> {
  const response = await http.post<MergeTodosResponse>('/api/v1/todos/merge', {
    realm: input.realm ?? 'global',
    custom: input.custom,
    system: input.system,
  })
  return response.data
}
