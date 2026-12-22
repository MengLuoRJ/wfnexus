<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCustomTodo,
  deleteCustomTodo,
  mergeTodos,
  todosQueryKey,
  updateCustomTodo,
  upsertSystemTodo,
  type TodoItem,
  type TodosResponse,
  type SystemTodoInput,
} from '@/api/todos'
import { fetchWorldState, toWorldStateLang } from '@/api/worldstate'
import { useGuestTodos } from '@/composables/useGuestTodos'
import { useServerTodos } from '@/composables/useServerTodos'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import {
  addGuestCustomTodo,
  buildSystemTasks,
  deleteGuestCustomTodo,
  groupSystemTasks,
  hasGuestTodos,
  sortCustomTodos,
  taskToSystemTodoInput,
  toGuestMergePayload,
  updateGuestCustomTodo,
  upsertGuestSystemTodo,
  type SystemTask,
  type TranslateFn,
} from '@/lib/todos'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.todosTitle')) })

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)

const guest = useGuestTodos()
const {
  data: serverTodos,
  isPending: todosPending,
  isError: todosError,
  isFetching: todosFetching,
  refetch: refetchTodos,
} = useServerTodos(userId)

const {
  data: worldData,
  isPending: worldPending,
  isError: worldError,
  isFetching: worldFetching,
  refetch: refetchWorld,
} = useQuery({
  queryKey: computed(() => ['worldstate', 'global', 'pc', apiLang.value]),
  queryFn: () => fetchWorldState(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const tick = ref(Date.now())
let timer: number | undefined

onMounted(() => {
  timer = window.setInterval(() => {
    tick.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

const clockOffset = computed(() => {
  const current = worldData.value
  if (!current) return 0
  return computeClockOffset(current.meta.serverTime, Date.now())
})
const serverNow = computed(() => tick.value + clockOffset.value)

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

const translate: TranslateFn = (key, params) => t(key, params ?? {})

const systemTasks = computed<SystemTask[]>(() =>
  worldData.value ? buildSystemTasks(worldData.value, translate) : [],
)
const groupedSystemTasks = computed(() => groupSystemTasks(systemTasks.value))

const serverSystemMap = computed(() => {
  const map = new Map<string, TodoItem>()
  for (const item of serverTodos.value?.items ?? []) {
    if (item.kind === 'system' && item.sourceKey && item.cycleKey) {
      map.set(`${item.sourceKey}|${item.cycleKey}`, item)
    }
  }
  return map
})
const guestSystemMap = computed(() => {
  const map = new Map<string, { completed: boolean }>()
  for (const item of guest.state.value.system) {
    map.set(`${item.sourceKey}|${item.cycleKey}`, item)
  }
  return map
})

function systemEntry(task: SystemTask): { completed: boolean } | undefined {
  const key = `${task.sourceKey}|${task.cycleKey}`
  return user.value ? serverSystemMap.value.get(key) : guestSystemMap.value.get(key)
}

function isSystemCompleted(task: SystemTask): boolean {
  return systemEntry(task)?.completed ?? false
}

function isSystemTracked(task: SystemTask): boolean {
  return systemEntry(task) !== undefined
}

const pendingSystemKeys = ref<Set<string>>(new Set())
const systemError = ref('')

function isSystemPending(task: SystemTask): boolean {
  return pendingSystemKeys.value.has(task.sourceKey)
}

function setSystemPending(task: SystemTask, pending: boolean) {
  const next = new Set(pendingSystemKeys.value)
  if (pending) next.add(task.sourceKey)
  else next.delete(task.sourceKey)
  pendingSystemKeys.value = next
}

const pendingCustomIds = ref<Set<string>>(new Set())

function isCustomPending(id: string): boolean {
  return pendingCustomIds.value.has(id)
}

function setCustomPending(id: string, pending: boolean) {
  const next = new Set(pendingCustomIds.value)
  if (pending) next.add(id)
  else next.delete(id)
  pendingCustomIds.value = next
}

const pendingSystemCount = computed(
  () => systemTasks.value.filter((task) => !isSystemCompleted(task)).length,
)
const completedSystemCount = computed(
  () => systemTasks.value.filter((task) => isSystemCompleted(task)).length,
)

const customTodos = computed<TodoItem[]>(() => {
  if (user.value) {
    return sortCustomTodos(
      (serverTodos.value?.items ?? []).filter((item) => item.kind === 'custom'),
    )
  }
  return sortCustomTodos(
    guest.state.value.custom.map((item) => ({
      id: item.id,
      realm: 'global' as const,
      kind: 'custom' as const,
      sourceKey: null,
      cycleKey: null,
      title: item.title,
      note: item.note,
      dueAt: null,
      completed: item.completed,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })),
  )
})

const pendingCustomCount = computed(
  () => customTodos.value.filter((todo) => !todo.completed).length,
)

const serverQueryKey = computed(() => todosQueryKey('global', userId.value || 'anonymous'))

function upsertServerCache(todo: TodoItem) {
  queryClient.setQueryData<TodosResponse>(serverQueryKey.value, (old) => {
    if (!old) return old
    const filtered = old.items.filter((item) => {
      if (item.id === todo.id) return false
      if (
        todo.kind === 'system' &&
        item.kind === 'system' &&
        item.sourceKey === todo.sourceKey &&
        item.cycleKey !== todo.cycleKey
      ) {
        return false
      }
      return true
    })
    return { ...old, items: [...filtered, todo] }
  })
}

function removeServerFromCache(id: string) {
  queryClient.setQueryData<TodosResponse>(serverQueryKey.value, (old) => {
    if (!old) return old
    return { ...old, items: old.items.filter((item) => item.id !== id) }
  })
}

async function handleToggleSystem(task: SystemTask, completed: boolean) {
  if (isSystemPending(task)) return
  systemError.value = ''
  if (user.value) {
    setSystemPending(task, true)
    try {
      const input: SystemTodoInput = {
        ...taskToSystemTodoInput(task, completed),
        realm: 'global',
      }
      const result = await upsertSystemTodo(input)
      upsertServerCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      systemError.value = t('todos.errors.toggleFailed')
      toast.add({
        title: t('todos.errors.toggleFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      setSystemPending(task, false)
    }
    return
  }
  guest.replace(
    upsertGuestSystemTodo(guest.state.value, taskToSystemTodoInput(task, completed)),
  )
}

const newTitle = ref('')
const newNote = ref('')
const addError = ref('')
const adding = ref(false)

async function handleAddCustom() {
  addError.value = ''
  const title = newTitle.value.trim()
  const note = newNote.value.trim()
  if (!title) {
    addError.value = t('todos.errors.titleRequired')
    return
  }
  if (adding.value) return
  if (user.value) {
    adding.value = true
    try {
      const result = await createCustomTodo({
        realm: 'global',
        title,
        note: note || null,
      })
      upsertServerCache(result.todo)
      newTitle.value = ''
      newNote.value = ''
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      addError.value = t('todos.errors.saveFailed')
      toast.add({
        title: t('todos.errors.saveFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      adding.value = false
    }
    return
  }
  guest.replace(
    addGuestCustomTodo(guest.state.value, { title, note: note || null }),
  )
  newTitle.value = ''
  newNote.value = ''
}

async function handleToggleCustom(todo: TodoItem, completed: boolean) {
  if (isCustomPending(todo.id)) return
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      const result = await updateCustomTodo(todo.id, { completed })
      upsertServerCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      toast.add({
        title: t('todos.errors.toggleFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guest.replace(updateGuestCustomTodo(guest.state.value, todo.id, { completed }))
}

const editingId = ref<string | null>(null)
const editTitle = ref('')
const editNote = ref('')
const editError = ref('')

function startEdit(todo: TodoItem) {
  editingId.value = todo.id
  editTitle.value = todo.title
  editNote.value = todo.note ?? ''
  editError.value = ''
}

function cancelEdit() {
  editingId.value = null
  editError.value = ''
}

async function handleSaveEdit(todo: TodoItem) {
  const title = editTitle.value.trim()
  const note = editNote.value.trim()
  if (!title) {
    editError.value = t('todos.errors.titleRequired')
    return
  }
  if (isCustomPending(todo.id)) return
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      const result = await updateCustomTodo(todo.id, { title, note: note || null })
      upsertServerCache(result.todo)
      editingId.value = null
      editError.value = ''
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      editError.value = t('todos.errors.saveFailed')
      toast.add({
        title: t('todos.errors.saveFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guest.replace(
    updateGuestCustomTodo(guest.state.value, todo.id, { title, note: note || null }),
  )
  editingId.value = null
  editError.value = ''
}

async function handleDeleteCustom(todo: TodoItem) {
  if (isCustomPending(todo.id)) return
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      await deleteCustomTodo(todo.id)
      removeServerFromCache(todo.id)
      if (editingId.value === todo.id) editingId.value = null
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      toast.add({
        title: t('todos.errors.deleteFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guest.replace(deleteGuestCustomTodo(guest.state.value, todo.id))
  if (editingId.value === todo.id) editingId.value = null
}

const mergeDismissed = ref(false)
const merging = ref(false)
const mergeError = ref('')

const showMergeBanner = computed(
  () =>
    Boolean(user.value) &&
    hasGuestTodos(guest.state.value) &&
    !mergeDismissed.value,
)

async function handleMerge() {
  if (merging.value) return
  mergeError.value = ''
  merging.value = true
  try {
    const payload = toGuestMergePayload(guest.state.value)
    const result = await mergeTodos({ realm: 'global', ...payload })
    queryClient.setQueryData<TodosResponse>(serverQueryKey.value, {
      realm: result.realm,
      items: result.items,
      serverTime: result.serverTime,
    })
    guest.clear()
    mergeDismissed.value = true
    toast.add({
      title: t('todos.merge.success'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['todos'] })
  } catch {
    mergeError.value = t('todos.merge.failed')
    toast.add({
      title: t('todos.merge.failed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    merging.value = false
  }
}

function dueLabel(dueAt: string | null): string {
  const remaining = remainingMs(dueAt, serverNow.value)
  if (remaining === null) return ''
  if (remaining <= 0) return t('worldstate.ended')
  return t('todos.dueIn', { time: formatDuration(remaining, durationUnits.value) })
}

function dueBadgeColor(dueAt: string | null): 'neutral' | 'warning' | 'error' {
  const remaining = remainingMs(dueAt, serverNow.value)
  if (remaining === null) return 'neutral'
  if (remaining <= 0) return 'neutral'
  if (remaining <= 3_600_000) return 'error'
  if (remaining <= 86_400_000) return 'warning'
  return 'neutral'
}

function formatCreated(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

const isRefreshing = computed(
  () => worldFetching.value || (Boolean(user.value) && todosFetching.value),
)

async function refreshAll() {
  await Promise.all([
    refetchWorld(),
    user.value ? refetchTodos() : Promise.resolve(),
  ])
}
</script>

<template>
  <div class="space-y-8" data-testid="todos-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('todos.title') }}
          </h1>
          <UBadge
            v-if="!sessionPending"
            :color="user ? 'success' : 'info'"
            variant="soft"
            size="sm"
            data-testid="todos-mode-badge"
          >
            {{ user ? t('todos.modeAccount') : t('todos.modeGuest') }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('todos.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :to="{ name: 'world-state' }"
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-lucide-globe"
        >
          {{ t('todos.openWorldState') }}
        </UButton>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-lucide-refresh-cw"
          :loading="isRefreshing"
          data-testid="todos-refresh"
          @click="refreshAll"
        >
          {{ t('todos.refresh') }}
        </UButton>
      </div>
    </div>

    <div
      v-if="!sessionPending && !user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="todos-guest-banner"
    >
      <div class="flex items-start gap-3">
        <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
          <UIcon name="i-lucide-hard-drive-download" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('todos.guest.title') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('todos.guest.description') }}</p>
        </div>
      </div>
      <UButton
        :to="{ name: 'login', query: { redirect: '/todos' } }"
        size="sm"
        icon="i-lucide-log-in"
        class="shrink-0"
        data-testid="todos-login-link"
      >
        {{ t('todos.guest.login') }}
      </UButton>
    </div>

    <div
      v-if="showMergeBanner"
      class="rounded-2xl border border-primary/30 bg-primary/5 p-4"
      data-testid="todos-merge-banner"
    >
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3">
          <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <UIcon name="i-lucide-cloud-upload" class="size-5" />
          </span>
          <div>
            <p class="font-medium text-highlighted">{{ t('todos.merge.title') }}</p>
            <p class="mt-0.5 text-sm text-muted">
              {{
                t('todos.merge.description', {
                  custom: guest.state.value.custom.length,
                  system: guest.state.value.system.length,
                })
              }}
            </p>
          </div>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <UButton
            size="sm"
            icon="i-lucide-cloud-upload"
            :loading="merging"
            data-testid="todos-merge-button"
            @click="handleMerge"
          >
            {{ merging ? t('todos.merge.merging') : t('todos.merge.mergeButton') }}
          </UButton>
          <UButton
            size="sm"
            variant="ghost"
            color="neutral"
            :disabled="merging"
            data-testid="todos-merge-later"
            @click="mergeDismissed = true"
          >
            {{ t('todos.merge.later') }}
          </UButton>
        </div>
      </div>
      <p v-if="mergeError" class="mt-3 text-sm text-error">{{ mergeError }}</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <div class="rounded-2xl border border-default bg-elevated/30 p-4">
        <div class="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
          <UIcon name="i-lucide-calendar-clock" class="size-4 text-primary" />
          {{ t('todos.stats.pendingSystem') }}
        </div>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-highlighted" data-testid="todos-pending-system">
          {{ pendingSystemCount }}
        </p>
      </div>
      <div class="rounded-2xl border border-default bg-elevated/30 p-4">
        <div class="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
          <UIcon name="i-lucide-list-todo" class="size-4 text-info" />
          {{ t('todos.stats.pendingCustom') }}
        </div>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-highlighted" data-testid="todos-pending-custom">
          {{ pendingCustomCount }}
        </p>
      </div>
      <div class="rounded-2xl border border-default bg-elevated/30 p-4">
        <div class="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
          <UIcon name="i-lucide-circle-check-big" class="size-4 text-success" />
          {{ t('todos.stats.completedSystem') }}
        </div>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-highlighted" data-testid="todos-completed-system">
          {{ completedSystemCount }}
        </p>
      </div>
    </div>

    <section class="space-y-3" data-testid="todos-system-section">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('todos.sections.systemTitle') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('todos.sections.systemDescription') }}</p>
      </div>

      <UCard v-if="worldPending && !worldData">
        <div class="space-y-3" data-testid="todos-system-loading">
          <p class="text-sm text-muted">{{ t('todos.system.worldStateLoading') }}</p>
          <div v-for="index in 3" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
        </div>
      </UCard>

      <UCard v-else-if="worldError && !worldData">
        <div class="space-y-4" data-testid="todos-system-error">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('todos.system.worldStateFailed')"
            :description="t('todos.system.worldStateFailedDescription')"
          />
          <UButton variant="outline" color="neutral" size="sm" @click="refetchWorld()">
            {{ t('common.retry') }}
          </UButton>
        </div>
      </UCard>

      <template v-else-if="worldData">
        <p v-if="systemError" class="text-sm text-error" data-testid="todos-system-inline-error">
          {{ systemError }}
        </p>
        <p
          v-if="!groupedSystemTasks.length"
          class="rounded-2xl border border-dashed border-default p-5 text-sm text-muted"
          data-testid="todos-system-empty"
        >
          {{ t('todos.system.empty') }}
        </p>
        <UCard
          v-for="group in groupedSystemTasks"
          :key="group.category"
          :data-testid="`todo-group-${group.category}`"
        >
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"
                >
                  <UIcon
                    :name="
                      group.category === 'daily'
                        ? 'i-lucide-sun'
                        : group.category === 'weekly'
                          ? 'i-lucide-calendar-days'
                          : 'i-lucide-hourglass'
                    "
                    class="size-4"
                  />
                </span>
                <h3 class="font-semibold text-highlighted">
                  {{ t(`todos.system.categories.${group.category}`) }}
                </h3>
              </div>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('todos.system.groupCount', { count: group.tasks.length }) }}
              </UBadge>
            </div>
          </template>
          <ul class="divide-y divide-default">
            <li
              v-for="task in group.tasks"
              :key="`${task.sourceKey}-${task.cycleKey}`"
              class="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
              :data-testid="`todo-system-${task.sourceKey}`"
            >
              <UCheckbox
                class="mt-0.5"
                :model-value="isSystemCompleted(task)"
                :disabled="isSystemPending(task)"
                :aria-label="task.title"
                :data-testid="`todo-check-${task.sourceKey}`"
                @update:model-value="(value) => handleToggleSystem(task, Boolean(value))"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    class="text-sm font-medium"
                    :class="
                      isSystemCompleted(task)
                        ? 'text-muted line-through'
                        : 'text-highlighted'
                    "
                  >
                    {{ task.title }}
                  </span>
                  <UBadge
                    v-if="isSystemTracked(task)"
                    color="primary"
                    variant="soft"
                    size="xs"
                  >
                    {{ t('todos.trackedBadge') }}
                  </UBadge>
                </div>
                <p v-if="task.subtitle" class="mt-0.5 text-xs leading-5 text-muted">
                  {{ task.subtitle }}
                </p>
              </div>
              <UBadge
                v-if="task.dueAt"
                :color="dueBadgeColor(task.dueAt)"
                variant="soft"
                size="sm"
                class="shrink-0 tabular-nums"
              >
                {{ dueLabel(task.dueAt) }}
              </UBadge>
            </li>
          </ul>
        </UCard>
        <p
          v-if="worldData.meta.stale"
          class="text-xs text-muted"
        >
          {{ t('worldstate.staleDescription') }}
        </p>
      </template>
    </section>

    <section class="space-y-3" data-testid="todos-custom-section">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('todos.sections.customTitle') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('todos.sections.customDescription') }}</p>
      </div>

      <UCard>
        <form class="space-y-2" novalidate @submit.prevent="handleAddCustom">
          <div class="grid gap-2 sm:grid-cols-[1.2fr_1fr_auto]">
            <UInput
              v-model="newTitle"
              :placeholder="t('todos.custom.titlePlaceholder')"
              :aria-label="t('todos.custom.titleLabel')"
              maxlength="120"
              class="w-full"
              data-testid="todo-custom-title"
            />
            <UInput
              v-model="newNote"
              :placeholder="t('todos.custom.notePlaceholder')"
              :aria-label="t('todos.custom.noteLabel')"
              maxlength="2000"
              class="w-full"
              data-testid="todo-custom-note"
            />
            <UButton
              type="submit"
              icon="i-lucide-plus"
              :loading="adding"
              data-testid="todo-custom-add"
            >
              {{ t('todos.custom.add') }}
            </UButton>
          </div>
          <p v-if="addError" class="text-xs text-error" data-testid="todo-custom-error">
            {{ addError }}
          </p>
        </form>

        <div v-if="todosError && !serverTodos" class="mt-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('todos.errors.loadFailed')"
            :description="t('todos.loadFailedDescription')"
          />
        </div>

        <div
          v-else-if="user && todosPending && !serverTodos"
          class="mt-4 space-y-2"
          data-testid="todos-custom-loading"
        >
          <div v-for="index in 2" :key="index" class="h-14 animate-pulse rounded-xl bg-elevated" />
        </div>

        <ul v-else-if="customTodos.length" class="mt-4 divide-y divide-default border-t border-default">
          <li
            v-for="todo in customTodos"
            :key="todo.id"
            class="py-3 first:pt-4 last:pb-0"
            :data-testid="`todo-custom-${todo.id}`"
          >
            <div v-if="editingId === todo.id" class="space-y-2">
              <div class="grid gap-2 sm:grid-cols-[1.2fr_1fr]">
                <UInput
                  v-model="editTitle"
                  :aria-label="t('todos.custom.titleLabel')"
                  maxlength="120"
                  class="w-full"
                  data-testid="todo-edit-title"
                />
                <UInput
                  v-model="editNote"
                  :aria-label="t('todos.custom.noteLabel')"
                  :placeholder="t('todos.custom.notePlaceholder')"
                  maxlength="2000"
                  class="w-full"
                  data-testid="todo-edit-note"
                />
              </div>
              <p v-if="editError" class="text-xs text-error">{{ editError }}</p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  size="xs"
                  icon="i-lucide-check"
                  :loading="isCustomPending(todo.id)"
                  data-testid="todo-edit-save"
                  @click="handleSaveEdit(todo)"
                >
                  {{ t('todos.custom.save') }}
                </UButton>
                <UButton
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  :disabled="isCustomPending(todo.id)"
                  data-testid="todo-edit-cancel"
                  @click="cancelEdit"
                >
                  {{ t('todos.custom.cancel') }}
                </UButton>
              </div>
            </div>
            <div v-else class="flex items-start gap-3">
              <UCheckbox
                class="mt-0.5"
                :model-value="todo.completed"
                :disabled="isCustomPending(todo.id)"
                :aria-label="todo.title"
                :data-testid="`todo-custom-check-${todo.id}`"
                @update:model-value="(value) => handleToggleCustom(todo, Boolean(value))"
              />
              <div class="min-w-0 flex-1">
                <p
                  class="text-sm font-medium"
                  :class="todo.completed ? 'text-muted line-through' : 'text-highlighted'"
                >
                  {{ todo.title }}
                </p>
                <p v-if="todo.note" class="mt-0.5 text-xs leading-5 text-muted">
                  {{ todo.note }}
                </p>
                <p class="mt-0.5 text-[11px] text-muted">{{ formatCreated(todo.createdAt) }}</p>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <UButton
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  icon="i-lucide-pencil"
                  :aria-label="t('todos.custom.edit')"
                  :disabled="isCustomPending(todo.id)"
                  @click="startEdit(todo)"
                />
                <UButton
                  variant="ghost"
                  color="error"
                  size="xs"
                  icon="i-lucide-trash-2"
                  :aria-label="t('todos.custom.delete')"
                  :disabled="isCustomPending(todo.id)"
                  @click="handleDeleteCustom(todo)"
                />
              </div>
            </div>
          </li>
        </ul>

        <div
          v-else
          class="mt-4 rounded-xl border border-dashed border-default p-5 text-center"
          data-testid="todos-custom-empty"
        >
          <p class="text-sm font-medium text-highlighted">{{ t('todos.custom.emptyTitle') }}</p>
          <p class="mt-1 text-xs text-muted">{{ t('todos.custom.emptyDescription') }}</p>
        </div>
      </UCard>
    </section>
  </div>
</template>
