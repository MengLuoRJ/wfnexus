import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type {
  CustomTodoInput,
  CustomTodoPatch,
  MergeTodosInput,
  MergeTodosResponse,
  SystemTodoInput,
  TodoItem,
  TodoRealm,
  TodosResponse,
} from '@wfnexus/api-schema/todos'
export type * from '@wfnexus/api-schema/todos'

export function todosQueryKey(realm: TodoRealm, userId: string) {
  return ['todos', realm, userId] as const
}

export async function fetchTodos(realm: TodoRealm = getActiveRealm()): Promise<TodosResponse> {
  const response = await http.get<TodosResponse>('/api/v1/todos', {
    params: { realm },
  })
  return response.data
}

export async function createCustomTodo(input: CustomTodoInput): Promise<{ todo: TodoItem }> {
  const response = await http.post<{ todo: TodoItem }>('/api/v1/todos', {
    realm: input.realm ?? getActiveRealm(),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.recurring !== undefined ? { recurring: input.recurring } : {}),
    ...(input.cycleKey !== undefined ? { cycleKey: input.cycleKey } : {}),
    title: input.title,
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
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

export async function deleteTodo(id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(`/api/v1/todos/${id}`)
  return response.data
}

export async function upsertSystemTodo(input: SystemTodoInput): Promise<{ todo: TodoItem }> {
  const response = await http.put<{ todo: TodoItem }>('/api/v1/todos/system', {
    realm: input.realm ?? getActiveRealm(),
    sourceKey: input.sourceKey,
    cycleKey: input.cycleKey,
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.recurring !== undefined ? { recurring: input.recurring } : {}),
    title: input.title,
    ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
    completed: input.completed,
  })
  return response.data
}

export async function mergeTodos(input: MergeTodosInput): Promise<MergeTodosResponse> {
  const response = await http.post<MergeTodosResponse>('/api/v1/todos/merge', {
    realm: input.realm ?? getActiveRealm(),
    custom: input.custom,
    system: input.system,
  })
  return response.data
}
