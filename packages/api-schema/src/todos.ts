/**
 * Public API contract types for the `todos` module.
 * Generated from wfnexus-server/src/public-api/todos.ts — do not edit by hand.
 */

export type TodoRealm = 'global' | 'cn'

export type TodoKind = 'system' | 'custom'

export type TodoCategory = 'daily' | 'weekly' | 'limited'

export interface TodoItem {
  id: string
  realm: TodoRealm
  kind: TodoKind
  category: TodoCategory
  recurring: boolean
  sourceKey: string | null
  cycleKey: string | null
  title: string
  note: string | null
  dueAt: string | null
  completed: boolean
  quantity: number
  progress: number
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
  category?: TodoCategory
  recurring?: boolean
  cycleKey?: string | null
  title: string
  note?: string | null
  quantity?: number
}

export interface CustomTodoPatch {
  title?: string
  note?: string | null
  completed?: boolean
  quantity?: number
  progress?: number
  cycleKey?: string | null
}

export interface SystemTodoInput {
  realm?: TodoRealm
  sourceKey: string
  cycleKey: string
  category?: TodoCategory
  recurring?: boolean
  title: string
  dueAt?: string | null
  completed: boolean
}

export interface GuestCustomMergeItem {
  id: string
  category?: TodoCategory
  recurring?: boolean
  cycleKey?: string | null
  title: string
  note: string | null
  quantity?: number
  progress?: number
  completed: boolean
}

export interface GuestSystemMergeItem {
  sourceKey: string
  cycleKey: string
  category?: TodoCategory
  recurring?: boolean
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
