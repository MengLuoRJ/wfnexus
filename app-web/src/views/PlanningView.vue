<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCustomTodo,
  deleteTodo,
  mergeTodos,
  todosQueryKey,
  updateCustomTodo,
  upsertSystemTodo,
  type TodoCategory,
  type TodoItem,
  type TodosResponse,
  type SystemTodoInput,
} from '@/api/todos'
import {
  craftingGoalsQueryKey,
  craftingPlanQueryKey,
  createCraftingGoal,
  deleteCraftingGoal,
  fetchCraftingPlan,
  fetchCraftingTarget,
  mergeCraftingGoals,
  updateCraftingGoal,
  type CraftingGoalPatch,
  type CraftingGoalStatus,
  type CraftingGoalsDto,
  type CraftingMaterial,
  type CraftingNotice,
  type CraftingPlan,
} from '@/api/crafting'
import {
  consumeMaterialInventory,
  deleteMaterialGoal,
  fetchMaterialInventory,
  materialGoalsQueryKey,
  materialInventoryQueryKey,
  mergeMaterialGoals,
  updateMaterialGoal,
  updateMaterialInventory,
  type MaterialGoalPatch,
  type MaterialGoalsDto,
  type MaterialInventoryDto,
  type MaterialSource,
} from '@/api/planning'
import { fetchWorldState, toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import PlanningAddDialog from '@/components/PlanningAddDialog.vue'
import PlanningTodoDialog from '@/components/PlanningTodoDialog.vue'
import { useGuestCrafting } from '@/composables/useGuestCrafting'
import { useGuestMaterials } from '@/composables/useGuestMaterials'
import { useGuestTodos } from '@/composables/useGuestTodos'
import { useServerCrafting } from '@/composables/useServerCrafting'
import { useServerMaterials } from '@/composables/useServerMaterials'
import { useServerTodos } from '@/composables/useServerTodos'
import {
  activeCraftingGoals,
  addGuestCraftingGoal,
  CRAFTING_GOAL_STATUSES,
  deleteGuestCraftingGoal,
  formatBuildSeconds,
  guestCraftingGoalName,
  guestCraftingGoalType,
  guestGoalInputFromTarget,
  hasGuestCrafting,
  isCraftingGoalStatus,
  toGuestCraftingMergePayload,
  updateGuestCraftingGoal,
  type GuestCraftingGoal,
} from '@/lib/crafting'
import { normalizeOptionalQuery } from '@/lib/database'
import {
  consumeGuestInventory,
  deleteGuestMaterialGoal,
  guestInventoryMergeItems,
  guestMaterialGoalName,
  guestMaterialGoalType,
  hasGuestMaterials,
  MAX_MATERIAL_AMOUNT,
  setGuestCollected,
  sortMaterialGoals,
  toGuestMaterialMergePayload,
  updateGuestMaterialGoal,
} from '@/lib/planning'
import {
  addGuestCustomTodo,
  buildSystemTasks,
  currentCycleKeyFor,
  deleteGuestCustomTodo,
  deleteGuestSystemTodo,
  hasGuestTodos,
  inferSystemCategory,
  isCycleCompleted,
  sortCustomTodos,
  SYSTEM_TASK_CATEGORIES,
  taskToSystemTodoInput,
  toGuestMergePayload,
  updateGuestCustomTodo,
  upsertGuestSystemTodo,
  type SystemTask,
  type TranslateFn,
} from '@/lib/todos'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore, type PlanningDisplayMode } from '@/stores/preferences'

interface GoalView {
  id: string
  targetId: string
  name: string
  typeName: string
  imageUrl: string | null
  isPrime: boolean
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
  materials: CraftingMaterial[]
}

interface MaterialGoalView {
  id: string
  resourceId: string
  uniqueName: string
  name: string
  typeName: string
  imageUrl: string | null
  dropCount: number
  source: MaterialSource
  craftingTargetId: string | null
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
}

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.planningTitle')) })

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)

const guestTodos = useGuestTodos()
const guestCrafting = useGuestCrafting()
const guestMaterials = useGuestMaterials()

const {
  data: serverTodos,
  isError: todosError,
  isFetching: todosFetching,
  refetch: refetchTodos,
} = useServerTodos(userId)

const {
  data: serverGoals,
  isPending: serverGoalsPending,
  isError: serverGoalsError,
  isFetching: goalsFetching,
  refetch: refetchServerGoals,
} = useServerCrafting(userId, apiLang)

const {
  data: serverMaterials,
  isPending: serverMaterialsPending,
  isError: serverMaterialsError,
  isFetching: materialsFetching,
  refetch: refetchServerMaterials,
} = useServerMaterials(userId, apiLang)

const serverInventoryKey = computed(() =>
  materialInventoryQueryKey(preferences.realm, userId.value || 'anonymous'),
)

const { data: serverInventory } = useQuery({
  queryKey: serverInventoryKey,
  queryFn: () => fetchMaterialInventory(preferences.realm),
  enabled: computed(() => Boolean(userId.value)),
  staleTime: 10_000,
  retry: 1,
})

const {
  data: worldData,
  isPending: worldPending,
  isError: worldError,
  isFetching: worldFetching,
  refetch: refetchWorld,
} = useQuery({
  queryKey: computed(() => ['worldstate', preferences.realm, 'pc', apiLang.value]),
  queryFn: () => fetchWorldState(apiLang.value),
  staleTime: 20_000,
  refetchInterval: 30_000,
  retry: 1,
})

const activeTab = ref<'todos' | 'plan'>(route.query.tab === 'plan' ? 'plan' : 'todos')
const displayMode = computed(() => preferences.planningDisplayMode)
const showTodosSection = computed(
  () =>
    displayMode.value === 'both' ||
    displayMode.value === 'todos' ||
    (displayMode.value === 'tabs' && activeTab.value === 'todos'),
)
const showPlanSection = computed(
  () =>
    displayMode.value === 'both' ||
    displayMode.value === 'plan' ||
    (displayMode.value === 'tabs' && activeTab.value === 'plan'),
)
const planWideLayout = computed(
  () =>
    displayMode.value === 'plan' ||
    (displayMode.value === 'tabs' && activeTab.value === 'plan'),
)

const DISPLAY_MODE_OPTIONS: PlanningDisplayMode[] = ['both', 'tabs', 'todos', 'plan']

function setDisplayMode(mode: PlanningDisplayMode) {
  preferences.setPlanningDisplayMode(mode)
}

function ensurePlanVisible() {
  if (displayMode.value === 'todos') preferences.setPlanningDisplayMode('tabs')
  if (activeTab.value !== 'plan') setTab('plan')
}

function updateQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) next[key] = value
    else delete next[key]
  }
  void router.replace({ query: next })
}

function setTab(next: 'todos' | 'plan') {
  activeTab.value = next
  updateQuery({ tab: next === 'plan' ? 'plan' : undefined })
}

watch(
  () => route.query.tab,
  (value) => {
    activeTab.value = value === 'plan' ? 'plan' : 'todos'
  },
)

const addOpen = ref(false)
const addInitialTab = ref<'crafting' | 'material'>('crafting')

function openAddDialog(tab: 'crafting' | 'material') {
  addInitialTab.value = tab
  ensurePlanVisible()
  addOpen.value = true
}

function openGoalTarget(goal: GoalView) {
  addInitialTab.value = 'crafting'
  updateQuery({ target: goal.targetId })
  ensurePlanVisible()
  addOpen.value = true
}

watch(
  () => normalizeOptionalQuery(route.query.target),
  (target) => {
    if (target && !addOpen.value) {
      addInitialTab.value = 'crafting'
      ensurePlanVisible()
      addOpen.value = true
    }
  },
  { immediate: true },
)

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

const latestServerTime = computed<string | null>(() => {
  if (worldData.value?.meta.serverTime) return worldData.value.meta.serverTime
  if (user.value && serverGoals.value?.serverTime) return serverGoals.value.serverTime
  if (!user.value && guestPlanData.value?.serverTime) return guestPlanData.value.serverTime
  if (user.value && serverMaterials.value?.serverTime) return serverMaterials.value.serverTime
  return null
})

const clockOffset = computed(() => {
  const iso = latestServerTime.value
  if (!iso) return 0
  return computeClockOffset(iso, Date.now())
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
const systemTaskBySource = computed(
  () => new Map(systemTasks.value.map((task) => [task.sourceKey, task])),
)

interface SystemTodoView {
  kind: 'system'
  id: string
  sourceKey: string
  category: TodoCategory
  recurring: boolean
  title: string
  subtitle: string | null
  dueAt: string | null
  completed: boolean
  expired: boolean
  cycleKey: string
  currentCycleKey: string
  currentTask: SystemTask | null
}

interface CustomTodoView {
  kind: 'custom'
  id: string
  category: TodoCategory
  recurring: boolean
  title: string
  note: string | null
  quantity: number
  progress: number
  completed: boolean
  createdAt: string
  cycleKey: string | null
  currentCycleKey: string | null
}

const dailyCycleKey = computed(() =>
  currentCycleKeyFor(
    'daily',
    worldData.value?.world.dailyReset,
    worldData.value?.world.weeklyReset,
    serverNow.value,
  ),
)
const weeklyCycleKey = computed(() =>
  currentCycleKeyFor(
    'weekly',
    worldData.value?.world.dailyReset,
    worldData.value?.world.weeklyReset,
    serverNow.value,
  ),
)

function currentCycleKeyForCategory(category: TodoCategory): string | null {
  if (category === 'daily') return dailyCycleKey.value
  if (category === 'weekly') return weeklyCycleKey.value
  return null
}

const addedSystemRecords = computed<
  Array<{
    id: string
    sourceKey: string
    cycleKey: string
    category: TodoCategory
    recurring: boolean
    title: string
    dueAt: string | null
    completed: boolean
  }>
>(() => {
  if (user.value) {
    return (serverTodos.value?.items ?? [])
      .filter((item) => item.kind === 'system' && item.sourceKey)
      .map((item) => ({
        id: item.id,
        sourceKey: item.sourceKey as string,
        cycleKey: item.cycleKey ?? '',
        category: item.category,
        recurring: item.recurring,
        title: item.title,
        dueAt: item.dueAt,
        completed: item.completed,
      }))
  }
  return guestTodos.state.value.system.map((item) => ({
    id: `guest:${item.sourceKey}`,
    sourceKey: item.sourceKey,
    cycleKey: item.cycleKey,
    category: item.category,
    recurring: item.recurring,
    title: item.title,
    dueAt: item.dueAt,
    completed: item.completed,
  }))
})

const systemTodoItems = computed<SystemTodoView[]>(() => {
  const items: SystemTodoView[] = []
  for (const record of addedSystemRecords.value) {
    const rawCurrent = systemTaskBySource.value.get(record.sourceKey) ?? null
    const category =
      rawCurrent?.category ?? record.category ?? inferSystemCategory(record.sourceKey)
    const isSingleLimited = category === 'limited' && !record.recurring
    const current = isSingleLimited ? null : rawCurrent
    const fallbackCycle = currentCycleKeyForCategory(category)
    const currentCycleKey =
      current?.cycleKey ??
      (category === 'limited' ? record.cycleKey : (fallbackCycle ?? record.cycleKey))
    if (category !== 'limited' && !record.recurring && record.cycleKey !== currentCycleKey) {
      continue
    }
    const dueAt = current?.dueAt ?? record.dueAt
    items.push({
      kind: 'system',
      id: record.id,
      sourceKey: record.sourceKey,
      category,
      recurring: record.recurring,
      title: current?.title ?? record.title,
      subtitle: current?.subtitle ?? null,
      dueAt,
      completed: isCycleCompleted(record.completed, record.cycleKey, currentCycleKey),
      expired:
        category === 'limited' &&
        Boolean(dueAt) &&
        (remainingMs(dueAt, serverNow.value) ?? 0) <= 0,
      cycleKey: record.cycleKey,
      currentCycleKey,
      currentTask: current,
    })
  }
  return items
})

const addedCustomRecords = computed<
  Array<{
    id: string
    category: TodoCategory
    recurring: boolean
    cycleKey: string | null
    title: string
    note: string | null
    quantity: number
    progress: number
    createdAt: string
  }>
>(() => {
  if (user.value) {
    return (serverTodos.value?.items ?? [])
      .filter((item) => item.kind === 'custom')
      .map((item) => ({
        id: item.id,
        category: item.category,
        recurring: item.recurring,
        cycleKey: item.cycleKey,
        title: item.title,
        note: item.note,
        quantity: item.quantity,
        progress: item.progress,
        createdAt: item.createdAt,
      }))
  }
  return guestTodos.state.value.custom.map((item) => ({
    id: item.id,
    category: item.category,
    recurring: item.recurring,
    cycleKey: item.cycleKey,
    title: item.title,
    note: item.note,
    quantity: item.quantity,
    progress: item.progress,
    createdAt: item.createdAt,
  }))
})

const customTodoItems = computed<CustomTodoView[]>(() => {
  const items: CustomTodoView[] = []
  for (const record of addedCustomRecords.value) {
    const category = record.category ?? 'limited'
    const currentCycleKey = currentCycleKeyForCategory(category)
    if (category !== 'limited' && !record.recurring && record.cycleKey !== currentCycleKey) {
      continue
    }
    const quantity = record.quantity >= 1 ? record.quantity : 1
    const currentProgress =
      category === 'limited'
        ? Math.min(record.progress, quantity)
        : record.cycleKey === currentCycleKey
          ? Math.min(record.progress, quantity)
          : 0
    items.push({
      kind: 'custom',
      id: record.id,
      category,
      recurring: record.recurring,
      title: record.title,
      note: record.note,
      quantity,
      progress: currentProgress,
      completed: currentProgress >= quantity,
      createdAt: record.createdAt,
      cycleKey: record.cycleKey,
      currentCycleKey,
    })
  }
  return sortCustomTodos(items)
})

const systemTodoGroups = computed(() =>
  SYSTEM_TASK_CATEGORIES.map((category) => {
    const system = systemTodoItems.value.filter((item) => item.category === category)
    const done = system.filter((item) => item.completed).length
    return { category, system, done, total: system.length }
  }),
)

const customTodoGroup = computed(() => {
  const custom = customTodoItems.value
  const done = custom.filter((item) => item.completed).length
  return { custom, done, total: custom.length }
})

const addedSystemSourceKeys = computed(() =>
  systemTodoItems.value.map((item) => item.sourceKey),
)
const addedSystemModes = computed<Record<string, boolean>>(() =>
  Object.fromEntries(systemTodoItems.value.map((item) => [item.sourceKey, item.recurring])),
)

const todoAddOpen = ref(false)
const todoAddCategory = ref<TodoCategory | 'custom'>('daily')
const addingSystemSourceKey = ref<string | null>(null)
const addingCustomTodo = ref(false)

function openTodoAdd(category: TodoCategory | 'custom' = 'daily') {
  todoAddCategory.value = category
  todoAddOpen.value = true
}

function progressLabel(category: TodoCategory, done: number, total: number): string {
  if (category === 'daily') return t('planning.todo.progressDaily', { done, total })
  if (category === 'weekly') return t('planning.todo.progressWeekly', { done, total })
  return t('planning.todo.progressLimited', { done, total })
}

const pendingSystemKeys = ref<Set<string>>(new Set())
const systemError = ref('')

function isSystemPending(sourceKey: string): boolean {
  return pendingSystemKeys.value.has(sourceKey)
}

function setSystemPending(sourceKey: string, pending: boolean) {
  const next = new Set(pendingSystemKeys.value)
  if (pending) next.add(sourceKey)
  else next.delete(sourceKey)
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

const serverTodosQueryKey = computed(() =>
  todosQueryKey(preferences.realm, userId.value || 'anonymous'),
)

function upsertServerTodoCache(todo: TodoItem) {
  queryClient.setQueryData<TodosResponse>(serverTodosQueryKey.value, (old) => {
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

function removeServerTodoFromCache(id: string) {
  queryClient.setQueryData<TodosResponse>(serverTodosQueryKey.value, (old) => {
    if (!old) return old
    return { ...old, items: old.items.filter((item) => item.id !== id) }
  })
}

async function handleAddSystemTask(task: SystemTask, recurring: boolean) {
  if (addingSystemSourceKey.value || addedSystemSourceKeys.value.includes(task.sourceKey)) return
  addingSystemSourceKey.value = task.sourceKey
  systemError.value = ''
  try {
    if (user.value) {
      const input: SystemTodoInput = {
        ...taskToSystemTodoInput(task, false, recurring),
        realm: preferences.realm,
      }
      const result = await upsertSystemTodo(input)
      upsertServerTodoCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } else {
      guestTodos.replace(
        upsertGuestSystemTodo(
          guestTodos.state.value,
          taskToSystemTodoInput(task, false, recurring),
        ),
      )
    }
  } catch {
    systemError.value = t('todos.errors.saveFailed')
    toast.add({
      title: t('todos.errors.saveFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    addingSystemSourceKey.value = null
  }
}

async function handleToggleSystemItem(item: SystemTodoView, completed: boolean) {
  if (isSystemPending(item.sourceKey)) return
  systemError.value = ''
  const task: SystemTask = {
    sourceKey: item.sourceKey,
    cycleKey: item.currentCycleKey,
    category: item.category,
    title: item.title,
    subtitle: item.subtitle,
    dueAt: item.dueAt,
  }
  if (user.value) {
    setSystemPending(item.sourceKey, true)
    try {
      const input: SystemTodoInput = {
        ...taskToSystemTodoInput(task, completed, item.recurring),
        realm: preferences.realm,
      }
      const result = await upsertSystemTodo(input)
      upsertServerTodoCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      systemError.value = t('todos.errors.toggleFailed')
      toast.add({
        title: t('todos.errors.toggleFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      setSystemPending(item.sourceKey, false)
    }
    return
  }
  guestTodos.replace(
    upsertGuestSystemTodo(
      guestTodos.state.value,
      taskToSystemTodoInput(task, completed, item.recurring),
    ),
  )
}

async function handleRemoveSystemItem(item: SystemTodoView) {
  if (isSystemPending(item.sourceKey)) return
  if (user.value) {
    setSystemPending(item.sourceKey, true)
    try {
      await deleteTodo(item.id)
      removeServerTodoFromCache(item.id)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      toast.add({
        title: t('todos.errors.deleteFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      setSystemPending(item.sourceKey, false)
    }
    return
  }
  guestTodos.replace(deleteGuestSystemTodo(guestTodos.state.value, item.sourceKey))
}

async function handleAddCustomTodo(input: {
  category: TodoCategory
  recurring: boolean
  title: string
  note: string | null
  quantity: number
}) {
  if (addingCustomTodo.value) return
  addingCustomTodo.value = true
  const cycleKey = currentCycleKeyForCategory(input.category)
  try {
    if (user.value) {
      const result = await createCustomTodo({
        realm: preferences.realm,
        category: input.category,
        recurring: input.recurring,
        cycleKey,
        title: input.title,
        note: input.note,
        quantity: input.quantity,
      })
      upsertServerTodoCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } else {
      guestTodos.replace(
        addGuestCustomTodo(guestTodos.state.value, {
          ...input,
          cycleKey,
        }),
      )
    }
  } catch {
    toast.add({
      title: t('todos.errors.saveFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    addingCustomTodo.value = false
  }
}

async function patchCustomProgress(todo: CustomTodoView, nextProgress: number) {
  if (isCustomPending(todo.id)) return
  const progress = Math.max(0, Math.min(nextProgress, todo.quantity))
  const patch = {
    progress,
    cycleKey: todo.category === 'limited' ? null : todo.currentCycleKey,
  }
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      const result = await updateCustomTodo(todo.id, patch)
      upsertServerTodoCache(result.todo)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      toast.add({
        title: t('todos.errors.toggleFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guestTodos.replace(updateGuestCustomTodo(guestTodos.state.value, todo.id, patch))
}

function handleToggleCustom(todo: CustomTodoView, completed: boolean) {
  const next = completed ? Math.min(todo.quantity, todo.progress + 1) : 0
  void patchCustomProgress(todo, next)
}

function handleDecrementCustom(todo: CustomTodoView) {
  if (todo.progress <= 0) return
  void patchCustomProgress(todo, todo.progress - 1)
}

const editingId = ref<string | null>(null)
const editTitle = ref('')
const editNote = ref('')
const editQuantity = ref('1')
const editError = ref('')

function startEdit(todo: CustomTodoView) {
  editingId.value = todo.id
  editTitle.value = todo.title
  editNote.value = todo.note ?? ''
  editQuantity.value = String(todo.quantity)
  editError.value = ''
}

function cancelEdit() {
  editingId.value = null
  editError.value = ''
}

async function handleSaveEdit(todo: CustomTodoView) {
  const title = editTitle.value.trim()
  const note = editNote.value.trim()
  const quantity = Number(editQuantity.value)
  if (!title) {
    editError.value = t('todos.errors.titleRequired')
    return
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
    editError.value = t('crafting.plan.quantityInvalid')
    return
  }
  if (isCustomPending(todo.id)) return
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      const result = await updateCustomTodo(todo.id, {
        title,
        note: note || null,
        quantity,
      })
      upsertServerTodoCache(result.todo)
      editingId.value = null
      editError.value = ''
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      editError.value = t('todos.errors.saveFailed')
      toast.add({
        title: t('todos.errors.saveFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guestTodos.replace(
    updateGuestCustomTodo(guestTodos.state.value, todo.id, {
      title,
      note: note || null,
      quantity,
    }),
  )
  editingId.value = null
  editError.value = ''
}

async function handleDeleteCustom(todo: CustomTodoView) {
  if (isCustomPending(todo.id)) return
  if (user.value) {
    setCustomPending(todo.id, true)
    try {
      await deleteTodo(todo.id)
      removeServerTodoFromCache(todo.id)
      if (editingId.value === todo.id) editingId.value = null
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } catch {
      toast.add({
        title: t('todos.errors.deleteFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      setCustomPending(todo.id, false)
    }
    return
  }
  guestTodos.replace(deleteGuestCustomTodo(guestTodos.state.value, todo.id))
  if (editingId.value === todo.id) editingId.value = null
}

const serverGoalsKey = computed(() =>
  craftingGoalsQueryKey(preferences.realm, userId.value || 'anonymous', apiLang.value),
)

const guestGoalMaterialIds = computed(() =>
  Array.from(new Set(guestCrafting.state.value.goals.map((goal) => goal.targetId))).sort(),
)

const { data: guestGoalMaterialsData, isPending: guestGoalMaterialsPending } = useQuery({
  queryKey: computed(() => [
    'crafting',
    'guest-goal-materials',
    apiLang.value,
    guestGoalMaterialIds.value.join(','),
  ]),
  queryFn: async () => {
    const map: Record<string, CraftingMaterial[]> = {}
    await Promise.all(
      guestGoalMaterialIds.value.map(async (targetId) => {
        const detail = await fetchCraftingTarget(apiLang.value, targetId)
        map[targetId] = detail.plan.materials
      }),
    )
    return map
  },
  enabled: computed(() => !user.value && guestGoalMaterialIds.value.length > 0),
  staleTime: 5 * 60_000,
  retry: 1,
})

function guestToGoalView(goal: GuestCraftingGoal): GoalView {
  const baseMaterials = guestGoalMaterialsData.value?.[goal.targetId] ?? []
  return {
    id: goal.id,
    targetId: goal.targetId,
    name: guestCraftingGoalName(goal, apiLang.value),
    typeName: guestCraftingGoalType(goal, apiLang.value),
    imageUrl: goal.imageUrl,
    isPrime: goal.isPrime,
    quantity: goal.quantity,
    status: goal.status,
    startedAt: goal.startedAt,
    finishAt: goal.finishAt,
    materials: baseMaterials.map((material) => ({
      ...material,
      count: material.count * goal.quantity,
    })),
  }
}

const displayGoals = computed<GoalView[]>(() => {
  if (user.value) {
    return (serverGoals.value?.goals ?? []).map((goal) => ({
      id: goal.id,
      targetId: goal.targetId,
      name: goal.target.name,
      typeName: goal.target.typeName,
      imageUrl: goal.target.imageUrl,
      isPrime: goal.target.isPrime,
      quantity: goal.quantity,
      status: goal.status,
      startedAt: goal.startedAt,
      finishAt: goal.finishAt,
      materials: goal.materials ?? [],
    }))
  }
  return guestCrafting.state.value.goals.map(guestToGoalView)
})

const activeGoalCount = computed(() => activeCraftingGoals(displayGoals.value).length)

const guestPlanTargets = computed(() =>
  activeCraftingGoals(guestCrafting.state.value.goals).map((goal) => ({
    targetId: goal.targetId,
    quantity: goal.quantity,
  })),
)

const {
  data: guestPlanData,
  isPending: guestPlanPending,
  isError: guestPlanError,
  refetch: refetchGuestPlan,
} = useQuery({
  queryKey: computed(() => craftingPlanQueryKey(apiLang.value, guestPlanTargets.value)),
  queryFn: () => fetchCraftingPlan(apiLang.value, guestPlanTargets.value),
  enabled: computed(() => !user.value && guestPlanTargets.value.length > 0),
  staleTime: 30_000,
  retry: 1,
})

const summaryPlan = computed<CraftingPlan | null>(() => {
  if (user.value) return serverGoals.value?.plan ?? null
  if (guestPlanTargets.value.length === 0) return null
  const plan = guestPlanData.value?.plan ?? null
  if (!plan) return null
  const goalMaterials = guestGoalMaterialsData.value
  if (!goalMaterials) return plan
  const aggregated = new Map<string, CraftingMaterial>()
  for (const goal of guestCrafting.state.value.goals) {
    if (goal.status === 'done' || goal.status === 'crafting') continue
    for (const material of goalMaterials[goal.targetId] ?? []) {
      const count = material.count * goal.quantity
      const existing = aggregated.get(material.uniqueName)
      if (existing) {
        existing.count += count
      } else {
        aggregated.set(material.uniqueName, { ...material, count })
      }
    }
  }
  return { ...plan, materials: [...aggregated.values()] }
})

const summaryPending = computed(() => {
  if (user.value) return serverGoalsPending.value && !serverGoals.value
  return guestPlanTargets.value.length > 0 && guestPlanPending.value && !guestPlanData.value
})

const summaryError = computed(() => {
  if (user.value) return serverGoalsError.value && !serverGoals.value
  return guestPlanTargets.value.length > 0 && guestPlanError.value && !guestPlanData.value
})

function retrySummary() {
  if (user.value) {
    void refetchServerGoals()
  } else {
    void refetchGuestPlan()
  }
}

const pendingGoalIds = ref<Set<string>>(new Set())

function isGoalPending(id: string): boolean {
  return pendingGoalIds.value.has(id)
}

function setGoalPending(id: string, pending: boolean) {
  const next = new Set(pendingGoalIds.value)
  if (pending) next.add(id)
  else next.delete(id)
  pendingGoalIds.value = next
}

async function handleUpdateGoal(goal: GoalView, patch: CraftingGoalPatch): Promise<boolean> {
  if (isGoalPending(goal.id)) return false
  if (!user.value) {
    guestCrafting.replace(updateGuestCraftingGoal(guestCrafting.state.value, goal.id, patch))
    return true
  }
  setGoalPending(goal.id, true)
  try {
    const result = await updateCraftingGoal(apiLang.value, goal.id, patch)
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return {
        ...old,
        goals: old.goals.map((item) => (item.id === result.goal.id ? result.goal : item)),
      }
    })
    await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
    return true
  } catch {
    toast.add({
      title: t('crafting.plan.updateFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return false
  } finally {
    setGoalPending(goal.id, false)
  }
}

function handleQuantity(goal: GoalView, next: number) {
  if (!Number.isInteger(next) || next < 1 || next > 999) return
  if (next === goal.quantity) return
  void handleUpdateGoal(goal, { quantity: next })
}

function onQuantityChange(goal: GoalView, event: Event) {
  const input = event.target as HTMLInputElement
  const next = Number(input.value)
  if (!Number.isInteger(next) || next < 1 || next > 999) {
    input.value = String(goal.quantity)
    toast.add({
      title: t('crafting.plan.quantityInvalid'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return
  }
  if (next !== goal.quantity) void handleQuantity(goal, next)
}

const statusSelectItems = computed(() =>
  CRAFTING_GOAL_STATUSES.map((value) => ({
    value,
    label: t(`crafting.plan.statuses.${value}`),
  })),
)

function onStatusSelect(goal: GoalView, value: unknown) {
  if (typeof value !== 'string' || !isCraftingGoalStatus(value) || value === goal.status) return
  void handleUpdateGoal(goal, { status: value })
}

async function handleStartCrafting(goal: GoalView) {
  if (isGoalPending(goal.id)) return
  if (!goalMaterialsReady(goal)) {
    toast.add({
      title: t('crafting.plan.materialsNotEnough'),
      color: 'warning',
      icon: 'i-tabler-alert-triangle',
    })
    return
  }
  const items = goal.materials
    .filter((material) => material.count > 0)
    .map((material) => ({ uniqueName: material.uniqueName, count: material.count }))
  if (!user.value) {
    if (items.length) {
      const next = consumeGuestInventory(guestMaterials.state.value, items)
      if (!next) {
        toast.add({
          title: t('crafting.plan.materialsNotEnough'),
          color: 'warning',
          icon: 'i-tabler-alert-triangle',
        })
        return
      }
      guestMaterials.replace(next)
    }
    guestCrafting.replace(
      updateGuestCraftingGoal(guestCrafting.state.value, goal.id, { status: 'crafting' }),
    )
    toast.add({
      title: t('crafting.plan.craftStarted'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    return
  }

  const previousCollected = new Map<string, number>()
  for (const item of items) previousCollected.set(item.uniqueName, collectedOf(item.uniqueName))
  setGoalPending(goal.id, true)
  let consumed = false
  try {
    if (items.length) {
      const inventory = await consumeMaterialInventory(items)
      consumed = true
      queryClient.setQueryData<MaterialInventoryDto>(serverInventoryKey.value, inventory)
    }
    const result = await updateCraftingGoal(apiLang.value, goal.id, { status: 'crafting' })
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return {
        ...old,
        goals: old.goals.map((item) => (item.id === result.goal.id ? result.goal : item)),
      }
    })
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] }),
      queryClient.invalidateQueries({ queryKey: ['planning'] }),
    ])
    toast.add({
      title: t('crafting.plan.craftStarted'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  } catch {
    if (consumed && items.length) {
      try {
        const restored = await updateMaterialInventory(
          items.map((item) => ({
            uniqueName: item.uniqueName,
            quantity: previousCollected.get(item.uniqueName) ?? 0,
          })),
        )
        queryClient.setQueryData<MaterialInventoryDto>(serverInventoryKey.value, restored)
      } catch {
        // Best effort rollback; inventory can still be corrected in the summary.
      }
    }
    toast.add({
      title: t('crafting.plan.startFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setGoalPending(goal.id, false)
  }
}

function handleFinishCrafting(goal: GoalView) {
  void handleUpdateGoal(goal, { status: 'done' })
}

async function handleResetTimer(goal: GoalView) {
  if (goal.status !== 'crafting') return
  const ok = await handleUpdateGoal(goal, { finishAt: null })
  if (ok) {
    toast.add({
      title: t('crafting.plan.timerReset'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  }
}

async function handleDeleteGoal(goal: GoalView) {
  if (isGoalPending(goal.id)) return
  if (!user.value) {
    guestCrafting.replace(deleteGuestCraftingGoal(guestCrafting.state.value, goal.id))
    return
  }
  setGoalPending(goal.id, true)
  try {
    await deleteCraftingGoal(apiLang.value, goal.id)
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return { ...old, goals: old.goals.filter((item) => item.id !== goal.id) }
    })
    await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
  } catch {
    toast.add({
      title: t('crafting.plan.deleteFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setGoalPending(goal.id, false)
  }
}

function goalRemaining(goal: GoalView): number | null {
  return remainingMs(goal.finishAt, serverNow.value)
}

function isGoalReady(goal: GoalView): boolean {
  const remaining = goalRemaining(goal)
  return remaining !== null && remaining <= 0
}

function goalCountdownLabel(goal: GoalView): string {
  const remaining = goalRemaining(goal)
  if (remaining === null) return ''
  if (remaining <= 0) return t('crafting.plan.ready')
  return t('crafting.plan.remaining', {
    time: formatDuration(remaining, durationUnits.value),
  })
}

function goalFinishLabel(goal: GoalView): string {
  if (!goal.finishAt) return ''
  return t('crafting.plan.finishAt', { time: formatDateTime(goal.finishAt) })
}

function goalMaterialCollected(material: CraftingMaterial): boolean {
  return collectedOf(material.uniqueName) >= material.count
}

function goalMaterialCollectedCount(goal: GoalView): number {
  return goal.materials.filter((material) => goalMaterialCollected(material)).length
}

function goalMissingMaterials(goal: GoalView): Array<{ name: string; missing: number }> {
  const required = new Map<string, { name: string; count: number }>()
  for (const material of goal.materials) {
    if (material.count <= 0) continue
    const existing = required.get(material.uniqueName)
    if (existing) existing.count += material.count
    else required.set(material.uniqueName, { name: material.name, count: material.count })
  }
  const missing: Array<{ name: string; missing: number }> = []
  for (const [uniqueName, material] of required) {
    const lack = material.count - collectedOf(uniqueName)
    if (lack > 0) missing.push({ name: material.name, missing: lack })
  }
  return missing
}

function goalMissingText(goal: GoalView): string {
  return goalMissingMaterials(goal)
    .map((item) => `${item.name} ×${formatNumber(item.missing)}`)
    .join('、')
}

function goalMaterialsReady(goal: GoalView): boolean {
  if (!user.value && guestGoalMaterialsPending.value) return false
  return goalMissingMaterials(goal).length === 0
}

function isGoalMaterialsConsumed(goal: GoalView): boolean {
  return goal.status === 'crafting' || goal.status === 'done'
}

const collapsedGoalMaterials = ref<Set<string>>(new Set())

function isGoalMaterialsCollapsed(id: string): boolean {
  return collapsedGoalMaterials.value.has(id)
}

function toggleGoalMaterials(id: string) {
  const next = new Set(collapsedGoalMaterials.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsedGoalMaterials.value = next
}

const serverMaterialsKey = computed(() =>
  materialGoalsQueryKey(preferences.realm, userId.value || 'anonymous', apiLang.value),
)

const collectedMap = computed<Map<string, number>>(() => {
  const map = new Map<string, number>()
  if (user.value) {
    for (const item of serverInventory.value?.items ?? []) {
      if (item.quantity > 0) map.set(item.uniqueName, item.quantity)
    }
    return map
  }
  for (const [uniqueName, quantity] of Object.entries(guestMaterials.state.value.inventory)) {
    if (quantity > 0) map.set(uniqueName, quantity)
  }
  return map
})

function collectedOf(uniqueName: string): number {
  return collectedMap.value.get(uniqueName) ?? 0
}

const displayMaterials = computed<MaterialGoalView[]>(() => {
  if (user.value) {
    return sortMaterialGoals(
      (serverMaterials.value?.materials ?? []).map((item) => {
        const collected = collectedOf(item.uniqueName)
        const progress = Math.min(collected, item.quantity)
        return {
          id: item.id,
          resourceId: item.resourceId,
          uniqueName: item.uniqueName,
          name: item.resource.name,
          typeName: item.resource.typeName,
          imageUrl: item.resource.imageUrl,
          dropCount: item.resource.dropCount,
          source: item.resource.source,
          craftingTargetId: item.resource.craftingTargetId ?? null,
          quantity: item.quantity,
          progress,
          completed: progress >= item.quantity,
          createdAt: item.createdAt,
        }
      }),
    )
  }
  return sortMaterialGoals(
    guestMaterials.state.value.materials.map((item) => {
      const collected = collectedOf(item.uniqueName)
      const progress = Math.min(collected, item.quantity)
      return {
        id: item.id,
        resourceId: item.resourceId,
        uniqueName: item.uniqueName,
        name: guestMaterialGoalName(item, apiLang.value),
        typeName: guestMaterialGoalType(item, apiLang.value),
        imageUrl: item.imageUrl,
        dropCount: item.dropCount,
        source: item.source,
        craftingTargetId: item.craftingTargetId ?? null,
        quantity: item.quantity,
        progress,
        completed: progress >= item.quantity,
        createdAt: item.createdAt,
      }
    }),
  )
})

interface SummaryMaterialRow {
  key: string
  uniqueName: string
  name: string
  imageUrl: string | null
  kind: CraftingMaterial['kind'] | null
  required: number | null
  targetQuantity: number | null
  goalId: string | null
  collected: number
  complete: boolean
  threshold: number | null
  remaining: number | null
}

const summaryMaterialRows = computed<SummaryMaterialRow[]>(() => {
  const rows: SummaryMaterialRow[] = []
  const byUnique = new Map<string, SummaryMaterialRow>()
  const createRow = (init: Omit<SummaryMaterialRow, 'collected' | 'complete' | 'threshold' | 'remaining'>) => {
    const threshold = init.required ?? init.targetQuantity
    return {
      ...init,
      collected: 0,
      complete: false,
      threshold,
      remaining: threshold,
    }
  }
  for (const material of summaryPlan.value?.materials ?? []) {
    const row = createRow({
      key: material.uniqueName,
      uniqueName: material.uniqueName,
      name: material.name,
      imageUrl: material.imageUrl,
      kind: material.kind,
      required: material.count,
      targetQuantity: null,
      goalId: null,
    })
    rows.push(row)
    byUnique.set(material.uniqueName, row)
  }
  for (const goal of displayMaterials.value) {
    const existing = byUnique.get(goal.uniqueName)
    if (existing) {
      existing.targetQuantity = goal.quantity
      existing.goalId = goal.id
      if (!existing.imageUrl) existing.imageUrl = goal.imageUrl
      continue
    }
    const row = createRow({
      key: `goal-${goal.uniqueName || goal.resourceId}`,
      uniqueName: goal.uniqueName,
      name: goal.name,
      imageUrl: goal.imageUrl,
      kind: null,
      required: null,
      targetQuantity: goal.quantity,
      goalId: goal.id,
    })
    rows.push(row)
    byUnique.set(goal.uniqueName, row)
  }
  for (const row of rows) {
    row.collected = collectedOf(row.uniqueName)
    row.complete =
      row.threshold !== null && row.threshold > 0 && row.collected >= row.threshold
    row.remaining =
      row.threshold !== null ? Math.max(0, row.threshold - row.collected) : null
  }
  return rows
})

const summaryHasContent = computed(
  () => activeGoalCount.value > 0 || summaryMaterialRows.value.length > 0,
)

const completedMaterialCount = computed(
  () => displayMaterials.value.filter((item) => item.completed).length,
)

const pendingMaterialIds = ref<Set<string>>(new Set())

function isMaterialPending(id: string): boolean {
  return pendingMaterialIds.value.has(id)
}

function setMaterialPending(id: string, pending: boolean) {
  const next = new Set(pendingMaterialIds.value)
  if (pending) next.add(id)
  else next.delete(id)
  pendingMaterialIds.value = next
}

async function handleUpdateMaterial(goal: MaterialGoalView, patch: MaterialGoalPatch): Promise<boolean> {
  if (isMaterialPending(goal.id)) return false
  if (!user.value) {
    guestMaterials.replace(updateGuestMaterialGoal(guestMaterials.state.value, goal.id, patch))
    return true
  }
  setMaterialPending(goal.id, true)
  try {
    const result = await updateMaterialGoal(apiLang.value, goal.id, patch)
    queryClient.setQueryData<MaterialGoalsDto>(serverMaterialsKey.value, (old) => {
      if (!old) return old
      return {
        ...old,
        materials: old.materials.map((item) =>
          item.id === result.material.id ? result.material : item,
        ),
      }
    })
    await queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] })
    return true
  } catch {
    toast.add({
      title: t('planning.materials.updateFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return false
  } finally {
    setMaterialPending(goal.id, false)
  }
}

function handleMaterialQuantity(goal: MaterialGoalView, next: number) {
  if (!Number.isInteger(next) || next < 1 || next > MAX_MATERIAL_AMOUNT) return
  if (next === goal.quantity) return
  void handleUpdateMaterial(goal, { quantity: next })
}

function onMaterialQuantityChange(goal: MaterialGoalView, event: Event) {
  const input = event.target as HTMLInputElement
  const next = Number(input.value)
  if (!Number.isInteger(next) || next < 1 || next > MAX_MATERIAL_AMOUNT) {
    input.value = String(goal.quantity)
    toast.add({
      title: t('planning.materials.quantityInvalid'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return
  }
  if (next !== goal.quantity) void handleMaterialQuantity(goal, next)
}

const pendingCollected = ref<Set<string>>(new Set())

function isCollectedPending(uniqueName: string): boolean {
  return pendingCollected.value.has(uniqueName)
}

function setCollectedPending(uniqueName: string, pending: boolean) {
  const next = new Set(pendingCollected.value)
  if (pending) next.add(uniqueName)
  else next.delete(uniqueName)
  pendingCollected.value = next
}

async function handleSetCollected(uniqueName: string, quantity: number): Promise<boolean> {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_MATERIAL_AMOUNT) {
    toast.add({
      title: t('planning.materials.collectedInvalid'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return false
  }
  if (isCollectedPending(uniqueName)) return false
  if (!user.value) {
    guestMaterials.replace(setGuestCollected(guestMaterials.state.value, uniqueName, quantity))
    return true
  }
  const previous = collectedOf(uniqueName)
  if (quantity === previous) return true
  setCollectedPending(uniqueName, true)
  try {
    const result = await updateMaterialInventory([{ uniqueName, quantity }])
    queryClient.setQueryData<MaterialInventoryDto>(serverInventoryKey.value, result)
    await queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] })
    return true
  } catch {
    toast.add({
      title: t('planning.materials.collectedUpdateFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return false
  } finally {
    setCollectedPending(uniqueName, false)
  }
}

function onCollectedChange(row: SummaryMaterialRow, event: Event) {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const next = raw === '' ? 0 : Number(raw)
  if (!Number.isInteger(next) || next < 0 || next > MAX_MATERIAL_AMOUNT) {
    input.value = String(row.collected)
    toast.add({
      title: t('planning.materials.collectedInvalid'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return
  }
  void handleSetCollected(row.uniqueName, next).then((ok) => {
    if (!ok) input.value = String(row.collected)
  })
}

const adjustModalOpen = ref(false)
const adjustDirection = ref<'add' | 'minus'>('add')
const adjustUniqueName = ref('')
const adjustName = ref('')
const adjustAmount = ref('')
const adjustError = ref('')
const adjustSubmitting = ref(false)
const adjustCurrent = computed(() => collectedOf(adjustUniqueName.value))

function openCollectedAdjust(row: SummaryMaterialRow, direction: 'add' | 'minus') {
  if (isCollectedPending(row.uniqueName)) return
  if (direction === 'minus' && row.collected <= 0) return
  adjustDirection.value = direction
  adjustUniqueName.value = row.uniqueName
  adjustName.value = row.name
  adjustAmount.value = ''
  adjustError.value = ''
  adjustModalOpen.value = true
}

function closeCollectedAdjust() {
  if (adjustSubmitting.value) return
  adjustModalOpen.value = false
  adjustError.value = ''
}

async function confirmCollectedAdjust() {
  if (adjustSubmitting.value) return
  const amount = Number(adjustAmount.value)
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_MATERIAL_AMOUNT) {
    adjustError.value = t('planning.materials.adjustInvalid')
    return
  }
  const current = collectedOf(adjustUniqueName.value)
  const next =
    adjustDirection.value === 'add'
      ? current + amount
      : Math.max(0, current - amount)
  if (next > MAX_MATERIAL_AMOUNT) {
    adjustError.value = t('planning.materials.adjustInvalid')
    return
  }
  adjustSubmitting.value = true
  adjustError.value = ''
  const ok = await handleSetCollected(adjustUniqueName.value, next)
  adjustSubmitting.value = false
  if (ok) {
    adjustModalOpen.value = false
  } else {
    adjustError.value = t('planning.materials.collectedUpdateFailed')
  }
}

async function handleConvertMaterialToCrafting(goal: MaterialGoalView) {
  if (!goal.craftingTargetId || isMaterialPending(goal.id)) return
  if (!user.value) {
    try {
      const detail = await fetchCraftingTarget(apiLang.value, goal.craftingTargetId)
      guestCrafting.replace(
        addGuestCraftingGoal(guestCrafting.state.value, {
          ...guestGoalInputFromTarget(detail.target),
          quantity: goal.quantity,
        }),
      )
      guestMaterials.replace(deleteGuestMaterialGoal(guestMaterials.state.value, goal.id))
      toast.add({
        title: t('planning.materials.convertSuccess'),
        color: 'success',
        icon: 'i-tabler-circle-check',
      })
    } catch {
      toast.add({
        title: t('planning.materials.convertFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    }
    return
  }
  setMaterialPending(goal.id, true)
  try {
    const result = await createCraftingGoal(apiLang.value, {
      targetId: goal.craftingTargetId,
      quantity: goal.quantity,
    })
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return {
        ...old,
        goals: [...old.goals.filter((item) => item.id !== result.goal.id), result.goal],
      }
    })
    await deleteMaterialGoal(apiLang.value, goal.id)
    queryClient.setQueryData<MaterialGoalsDto>(serverMaterialsKey.value, (old) => {
      if (!old) return old
      return { ...old, materials: old.materials.filter((item) => item.id !== goal.id) }
    })
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] }),
      queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] }),
    ])
    toast.add({
      title: t('planning.materials.convertSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  } catch {
    toast.add({
      title: t('planning.materials.convertFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setMaterialPending(goal.id, false)
  }
}

async function handleDeleteMaterial(goal: MaterialGoalView) {
  if (isMaterialPending(goal.id)) return
  if (!user.value) {
    guestMaterials.replace(deleteGuestMaterialGoal(guestMaterials.state.value, goal.id))
    return
  }
  setMaterialPending(goal.id, true)
  try {
    await deleteMaterialGoal(apiLang.value, goal.id)
    queryClient.setQueryData<MaterialGoalsDto>(serverMaterialsKey.value, (old) => {
      if (!old) return old
      return { ...old, materials: old.materials.filter((item) => item.id !== goal.id) }
    })
    await queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] })
  } catch {
    toast.add({
      title: t('planning.materials.deleteFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    setMaterialPending(goal.id, false)
  }
}

const mergeDismissed = ref(false)
const merging = ref(false)
const mergeError = ref('')

watch(
  () => preferences.realm,
  () => {
    mergeDismissed.value = false
    mergeError.value = ''
  },
)

const hasGuestData = computed(
  () =>
    hasGuestTodos(guestTodos.state.value) ||
    hasGuestCrafting(guestCrafting.state.value) ||
    hasGuestMaterials(guestMaterials.state.value),
)

const showMergeBanner = computed(
  () => Boolean(user.value) && hasGuestData.value && !mergeDismissed.value,
)

const guestCounts = computed(() => ({
  custom: guestTodos.state.value.custom.length,
  system: guestTodos.state.value.system.length,
  goals: guestCrafting.state.value.goals.length,
  materials: guestMaterials.state.value.materials.length,
}))

async function handleMerge() {
  if (merging.value || !userId.value) return
  mergeError.value = ''
  merging.value = true
  const jobs: Array<() => Promise<void>> = []

  if (hasGuestTodos(guestTodos.state.value)) {
    jobs.push(async () => {
      const payload = toGuestMergePayload(guestTodos.state.value)
      const result = await mergeTodos({ realm: preferences.realm, ...payload })
      queryClient.setQueryData<TodosResponse>(serverTodosQueryKey.value, {
        realm: result.realm,
        items: result.items,
        serverTime: result.serverTime,
      })
      guestTodos.clear()
    })
  }
  if (hasGuestCrafting(guestCrafting.state.value)) {
    jobs.push(async () => {
      const result = await mergeCraftingGoals(apiLang.value, {
        realm: preferences.realm,
        goals: toGuestCraftingMergePayload(guestCrafting.state.value),
      })
      queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, {
        realm: result.realm,
        goals: result.goals,
        plan: result.plan,
        serverTime: result.serverTime,
      })
      guestCrafting.clear()
    })
  }
  if (hasGuestMaterials(guestMaterials.state.value)) {
    jobs.push(async () => {
      const result = await mergeMaterialGoals(apiLang.value, {
        realm: preferences.realm,
        materials: toGuestMaterialMergePayload(guestMaterials.state.value),
        inventory: guestInventoryMergeItems(guestMaterials.state.value),
      })
      queryClient.setQueryData<MaterialGoalsDto>(serverMaterialsKey.value, {
        realm: result.realm,
        materials: result.materials,
        serverTime: result.serverTime,
      })
      guestMaterials.clear()
    })
  }

  try {
    const results = await Promise.allSettled(jobs.map((job) => job()))
    const failedCount = results.filter((result) => result.status === 'rejected').length
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['todos'] }),
      queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] }),
      queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] }),
      queryClient.invalidateQueries({ queryKey: ['planning', 'inventory'] }),
    ])
    if (failedCount > 0) {
      mergeError.value =
        failedCount === jobs.length
          ? t('planning.merge.failed')
          : t('planning.merge.partialFailed')
      toast.add({
        title: mergeError.value,
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
      return
    }
    mergeDismissed.value = true
    toast.add({
      title: t('planning.merge.success'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  } finally {
    merging.value = false
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatBuildTime(totalSeconds: number): string {
  return formatBuildSeconds(totalSeconds, durationUnits.value)
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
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

function warningLabel(warning: CraftingNotice): string {
  return t(`crafting.warnings.${warning.code}`, {
    name: warning.name,
    count: formatNumber(warning.count),
  })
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
  () =>
    worldFetching.value ||
    (Boolean(user.value) &&
      (todosFetching.value || goalsFetching.value || materialsFetching.value)),
)

async function refreshAll() {
  await Promise.all([
    refetchWorld(),
    user.value ? refetchTodos() : Promise.resolve(),
    user.value ? refetchServerGoals() : refetchGuestPlan(),
    user.value ? refetchServerMaterials() : Promise.resolve(),
  ])
}
</script>

<template>
  <div class="space-y-6" data-testid="planning-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('planning.title') }}
          </h1>
          <UBadge
            v-if="!sessionPending"
            :color="user ? 'success' : 'info'"
            variant="soft"
            size="sm"
            data-testid="planning-mode-badge"
          >
            {{ user ? t('planning.modeAccount') : t('planning.modeGuest') }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('planning.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div
          class="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-default bg-elevated/60 p-0.5"
          role="group"
          :aria-label="t('planning.displayMode.label')"
          data-testid="planning-display-mode"
        >
          <button
            v-for="mode in DISPLAY_MODE_OPTIONS"
            :key="mode"
            type="button"
            class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              preferences.planningDisplayMode === mode
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.planningDisplayMode === mode"
            :data-testid="`planning-display-mode-${mode}`"
            @click="setDisplayMode(mode)"
          >
            {{ t(`planning.displayMode.${mode}`) }}
          </button>
        </div>
        <UButton
          :to="{ name: 'world-state' }"
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-world"
        >
          {{ t('todos.openWorldState') }}
        </UButton>
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          icon="i-tabler-refresh"
          :loading="isRefreshing"
          data-testid="planning-refresh"
          @click="refreshAll"
        >
          {{ t('todos.refresh') }}
        </UButton>
      </div>
    </div>

    <div
      v-if="!sessionPending && !user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="planning-guest-banner"
    >
      <div class="flex items-start gap-3">
        <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
          <UIcon name="i-tabler-download" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('planning.guest.title') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('planning.guest.description') }}</p>
        </div>
      </div>
      <UButton
        :to="{ name: 'login', query: { redirect: '/planning' } }"
        size="sm"
        icon="i-tabler-login"
        class="shrink-0"
        data-testid="planning-login-link"
      >
        {{ t('planning.guest.login') }}
      </UButton>
    </div>

    <div
      v-if="showMergeBanner"
      class="rounded-2xl border border-primary/30 bg-primary/5 p-4"
      data-testid="planning-merge-banner"
    >
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3">
          <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <UIcon name="i-tabler-cloud-upload" class="size-5" />
          </span>
          <div>
            <p class="font-medium text-highlighted">{{ t('planning.merge.title') }}</p>
            <p class="mt-0.5 text-sm text-muted">
              {{
                t('planning.merge.description', {
                  custom: guestCounts.custom,
                  system: guestCounts.system,
                  goals: guestCounts.goals,
                  materials: guestCounts.materials,
                })
              }}
            </p>
          </div>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <UButton
            size="sm"
            icon="i-tabler-cloud-upload"
            :loading="merging"
            data-testid="planning-merge-button"
            @click="handleMerge"
          >
            {{ merging ? t('planning.merge.merging') : t('planning.merge.mergeButton') }}
          </UButton>
          <UButton
            size="sm"
            variant="ghost"
            color="neutral"
            :disabled="merging"
            data-testid="planning-merge-later"
            @click="mergeDismissed = true"
          >
            {{ t('planning.merge.later') }}
          </UButton>
        </div>
      </div>
      <p v-if="mergeError" class="mt-3 text-sm text-error" data-testid="planning-merge-error">
        {{ mergeError }}
      </p>
    </div>

    <div
      v-if="displayMode === 'tabs'"
      class="flex rounded-xl border border-default bg-elevated/40 p-1"
      role="tablist"
      data-testid="planning-tabs"
    >
      <button
        type="button"
        role="tab"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
        :class="
          activeTab === 'todos'
            ? 'bg-primary text-inverted shadow-sm'
            : 'text-muted hover:text-highlighted'
        "
        :aria-selected="activeTab === 'todos'"
        data-testid="planning-tab-todos"
        @click="setTab('todos')"
      >
        <UIcon name="i-tabler-list-check" class="size-4" />
        {{ t('planning.tabs.todos') }}
      </button>
      <button
        type="button"
        role="tab"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
        :class="
          activeTab === 'plan'
            ? 'bg-primary text-inverted shadow-sm'
            : 'text-muted hover:text-highlighted'
        "
        :aria-selected="activeTab === 'plan'"
        data-testid="planning-tab-plan"
        @click="setTab('plan')"
      >
        <UIcon name="i-tabler-hammer" class="size-4" />
        {{ t('planning.tabs.plan') }}
      </button>
    </div>

    <div
      :class="
        displayMode === 'both'
          ? 'grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start'
          : 'space-y-6'
      "
    >
      <section
        v-if="showTodosSection"
        class="min-w-0 space-y-4"
        data-testid="planning-todos-section"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-highlighted">{{ t('planning.sections.todosTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('planning.sections.todosDescription') }}</p>
          </div>
          <UButton
            icon="i-tabler-plus"
            size="sm"
            data-testid="planning-todo-add-button"
            @click="openTodoAdd('daily')"
          >
            {{ t('planning.todo.addButton') }}
          </UButton>
        </div>

        <div class="space-y-3" data-testid="planning-todo-section">
          <UCard v-if="worldPending && !worldData">
            <div class="space-y-3" data-testid="planning-system-loading">
              <p class="text-sm text-muted">{{ t('todos.system.worldStateLoading') }}</p>
              <div v-for="index in 3" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
            </div>
          </UCard>

          <UCard v-else-if="worldError && !worldData">
            <div class="space-y-4" data-testid="planning-system-error">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('todos.system.worldStateFailed')"
                :description="t('todos.system.worldStateFailedDescription')"
              />
              <UButton variant="outline" color="neutral" size="sm" @click="refetchWorld()">
                {{ t('common.retry') }}
              </UButton>
            </div>
          </UCard>

          <template v-else-if="worldData">
            <UAlert
              v-if="todosError && !serverTodos"
              color="error"
              variant="subtle"
              icon="i-tabler-alert-circle"
              :title="t('todos.errors.loadFailed')"
              :description="t('todos.loadFailedDescription')"
            />
            <p v-if="systemError" class="text-sm text-error" data-testid="planning-system-inline-error">
              {{ systemError }}
            </p>

            <UCard
              v-for="group in systemTodoGroups"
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
                            ? 'i-tabler-sun'
                            : group.category === 'weekly'
                              ? 'i-tabler-calendar'
                              : 'i-tabler-hourglass'
                        "
                        class="size-4"
                      />
                    </span>
                    <h3 class="font-semibold text-highlighted">
                      {{ t(`todos.system.categories.${group.category}`) }}
                    </h3>
                    <UBadge
                      v-if="group.category === 'weekly'"
                      color="primary"
                      variant="soft"
                      size="xs"
                      data-testid="todo-weekly-scope"
                    >
                      {{ t('planning.weekBadge') }}
                    </UBadge>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      color="neutral"
                      variant="soft"
                      size="sm"
                      :data-testid="`todo-progress-${group.category}`"
                    >
                      {{ progressLabel(group.category, group.done, group.total) }}
                    </UBadge>
                    <UButton
                      size="xs"
                      variant="outline"
                      color="neutral"
                      icon="i-tabler-plus"
                      :data-testid="`todo-add-${group.category}`"
                      @click="openTodoAdd(group.category)"
                    >
                      {{ t('planning.todo.add') }}
                    </UButton>
                  </div>
                </div>
              </template>

              <div
                v-if="group.total === 0"
                class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
                :data-testid="`todo-empty-${group.category}`"
              >
                {{ t(`planning.todo.empty.${group.category}`) }}
              </div>
              <ul v-else class="divide-y divide-default">
                <li
                  v-for="item in group.system"
                  :key="`system-${item.sourceKey}`"
                  class="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  :data-testid="`todo-system-${item.sourceKey}`"
                >
                  <UCheckbox
                    class="mt-0.5"
                    :model-value="item.completed"
                    :disabled="isSystemPending(item.sourceKey)"
                    :aria-label="item.title"
                    :data-testid="`todo-check-${item.sourceKey}`"
                    @update:model-value="(value) => handleToggleSystemItem(item, Boolean(value))"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        class="text-sm font-medium"
                        :class="item.completed ? 'text-muted line-through' : 'text-highlighted'"
                      >
                        {{ item.title }}
                      </span>
                      <UBadge color="primary" variant="soft" size="xs">
                        {{ t('planning.todo.systemBadge') }}
                      </UBadge>
                      <UBadge
                        color="neutral"
                        variant="soft"
                        size="xs"
                        :data-testid="`todo-system-repeat-${item.sourceKey}`"
                      >
                        {{
                          item.recurring
                            ? t('planning.todo.recurringBadge')
                            : t('planning.todo.singleBadge')
                        }}
                      </UBadge>
                    </div>
                    <p v-if="item.subtitle" class="mt-0.5 text-xs leading-5 text-muted">
                      {{ item.subtitle }}
                    </p>
                  </div>
                  <UBadge
                    v-if="item.expired"
                    color="neutral"
                    variant="soft"
                    size="sm"
                    class="shrink-0"
                    :data-testid="`todo-ended-${item.sourceKey}`"
                  >
                    {{ t('worldstate.ended') }}
                  </UBadge>
                  <UBadge
                    v-else-if="item.dueAt"
                    :color="dueBadgeColor(item.dueAt)"
                    variant="soft"
                    size="sm"
                    class="shrink-0 tabular-nums"
                  >
                    {{ dueLabel(item.dueAt) }}
                  </UBadge>
                  <UButton
                    variant="ghost"
                    color="error"
                    size="xs"
                    icon="i-tabler-trash"
                    :aria-label="t('planning.todo.removeSystem')"
                    :disabled="isSystemPending(item.sourceKey)"
                    :data-testid="`todo-system-delete-${item.sourceKey}`"
                    @click="handleRemoveSystemItem(item)"
                  />
                </li>
              </ul>
            </UCard>

            <UCard data-testid="todo-group-custom">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span
                      class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <UIcon name="i-tabler-edit" class="size-4" />
                    </span>
                    <h3 class="font-semibold text-highlighted">
                      {{ t('planning.todo.customTitle') }}
                    </h3>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      color="neutral"
                      variant="soft"
                      size="sm"
                      data-testid="todo-progress-custom"
                    >
                      {{
                        t('planning.todo.progressCustom', {
                          done: customTodoGroup.done,
                          total: customTodoGroup.total,
                        })
                      }}
                    </UBadge>
                    <UButton
                      size="xs"
                      variant="outline"
                      color="neutral"
                      icon="i-tabler-plus"
                      data-testid="todo-add-custom"
                      @click="openTodoAdd('custom')"
                    >
                      {{ t('planning.todo.add') }}
                    </UButton>
                  </div>
                </div>
              </template>

              <div
                v-if="customTodoGroup.total === 0"
                class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
                data-testid="todo-empty-custom"
              >
                {{ t('planning.todo.empty.custom') }}
              </div>
              <ul v-else class="divide-y divide-default">
                <li
                  v-for="todo in customTodoGroup.custom"
                  :key="`custom-${todo.id}`"
                  class="py-3 first:pt-0 last:pb-0"
                  :data-testid="`todo-custom-${todo.id}`"
                >
                  <div v-if="editingId === todo.id" class="space-y-2">
                    <div class="grid gap-2 sm:grid-cols-[1.2fr_5rem_1fr]">
                      <UInput
                        v-model="editTitle"
                        :aria-label="t('todos.custom.titleLabel')"
                        maxlength="120"
                        class="w-full"
                        data-testid="todo-edit-title"
                      />
                      <UInput
                        v-model="editQuantity"
                        type="number"
                        min="1"
                        max="999"
                        :aria-label="t('planning.todo.quantityLabel')"
                        class="w-full"
                        data-testid="todo-edit-quantity"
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
                        icon="i-tabler-check"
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
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p
                          class="text-sm font-medium"
                          :class="todo.completed ? 'text-muted line-through' : 'text-highlighted'"
                        >
                          {{ todo.title }}
                        </p>
                        <UBadge
                          color="neutral"
                          variant="soft"
                          size="xs"
                          :data-testid="`todo-cycle-${todo.id}`"
                        >
                          {{
                            todo.category === 'limited'
                              ? t('planning.todo.cycleNone')
                              : t(`todos.system.categories.${todo.category}`)
                          }}
                        </UBadge>
                        <UBadge
                          v-if="todo.category !== 'limited'"
                          color="neutral"
                          variant="soft"
                          size="xs"
                          :data-testid="`todo-repeat-${todo.id}`"
                        >
                          {{
                            todo.recurring
                              ? t('planning.todo.recurringBadge')
                              : t('planning.todo.singleBadge')
                          }}
                        </UBadge>
                        <UBadge
                          v-if="todo.quantity > 1"
                          color="primary"
                          variant="soft"
                          size="xs"
                          :data-testid="`todo-custom-progress-${todo.id}`"
                        >
                          {{ t('planning.todo.customProgress', { progress: todo.progress, quantity: todo.quantity }) }}
                        </UBadge>
                        <UButton
                          v-if="todo.progress > 0"
                          variant="ghost"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-minus"
                          :aria-label="t('planning.todo.decreaseProgress')"
                          :disabled="isCustomPending(todo.id)"
                          :data-testid="`todo-custom-dec-${todo.id}`"
                          @click="handleDecrementCustom(todo)"
                        />
                      </div>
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
                        icon="i-tabler-pencil"
                        :aria-label="t('todos.custom.edit')"
                        :disabled="isCustomPending(todo.id)"
                        @click="startEdit(todo)"
                      />
                      <UButton
                        variant="ghost"
                        color="error"
                        size="xs"
                        icon="i-tabler-trash"
                        :aria-label="t('todos.custom.delete')"
                        :disabled="isCustomPending(todo.id)"
                        @click="handleDeleteCustom(todo)"
                      />
                    </div>
                  </div>
                </li>
              </ul>
            </UCard>
            <p v-if="worldData.meta.stale" class="text-xs text-muted">
              {{ t('worldstate.staleDescription') }}
            </p>
          </template>
        </div>

      </section>

      <section
        v-if="showPlanSection"
        class="min-w-0 space-y-4"
        data-testid="planning-plan-section"
      >
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-highlighted">{{ t('planning.sections.planTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('planning.sections.planDescription') }}</p>
          </div>
          <UButton
            icon="i-tabler-plus"
            size="sm"
            data-testid="planning-add-button"
            @click="openAddDialog('crafting')"
          >
            {{ t('planning.addButton') }}
          </UButton>
        </div>
        <p class="text-xs text-muted">
          {{ user ? t('crafting.plan.accountHint') : t('crafting.plan.guestHint') }}
        </p>

        <div
          :class="
            planWideLayout
              ? 'grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start'
              : 'space-y-4'
          "
          data-testid="planning-plan-layout"
        >
        <div class="min-w-0 space-y-3" data-testid="planning-crafting-goals-section">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 class="font-semibold text-highlighted">{{ t('crafting.sections.planTitle') }}</h3>
              <p class="mt-1 text-sm text-muted">{{ t('crafting.sections.planDescription') }}</p>
            </div>
            <div v-if="displayGoals.length > 0" class="flex flex-wrap items-center gap-2">
              <UBadge color="primary" variant="soft" size="sm" data-testid="crafting-plan-active-count">
                {{ t('crafting.plan.activeCount', { count: activeGoalCount }) }}
              </UBadge>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('crafting.plan.totalCount', { total: displayGoals.length }) }}
              </UBadge>
            </div>
          </div>

          <UCard v-if="sessionPending || (user && serverGoalsPending && !serverGoals)">
            <div class="space-y-3" data-testid="crafting-goals-loading">
              <p class="text-sm text-muted">{{ t('common.loading') }}</p>
              <div v-for="index in 2" :key="index" class="h-20 animate-pulse rounded-xl bg-elevated" />
            </div>
          </UCard>

          <UCard v-else-if="user && serverGoalsError && !serverGoals">
            <div class="space-y-4" data-testid="crafting-goals-error">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('crafting.errors.loadGoalsFailed')"
              />
              <UButton variant="outline" color="neutral" size="sm" @click="refetchServerGoals()">
                {{ t('common.retry') }}
              </UButton>
            </div>
          </UCard>

          <template v-else>
            <div
              v-if="displayGoals.length === 0"
              class="rounded-2xl border border-dashed border-default bg-elevated/20 p-6 text-center"
              data-testid="crafting-goals-empty"
            >
              <p class="font-medium text-highlighted">{{ t('crafting.plan.emptyTitle') }}</p>
              <p class="mt-1 text-sm text-muted">{{ t('crafting.plan.emptyDescription') }}</p>
            </div>

            <ul v-else class="space-y-3" data-testid="crafting-goals-list">
              <li v-for="goal in displayGoals" :key="goal.id">
                <UCard :class="goal.status === 'done' ? 'opacity-70' : ''">
                  <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div class="flex min-w-0 flex-1 items-start gap-3">
                      <CatalogImage
                        :src="goal.imageUrl"
                        :alt="goal.name"
                        class="size-12 shrink-0"
                        icon="i-tabler-hammer"
                      />
                      <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span class="break-words text-sm font-semibold text-highlighted">
                            {{ goal.name }}
                          </span>
                          <UBadge v-if="goal.isPrime" color="warning" variant="soft" size="sm">
                            {{ t('crafting.calculator.primeBadge') }}
                          </UBadge>
                          <UBadge v-if="goal.typeName" color="neutral" variant="soft" size="sm">
                            {{ goal.typeName }}
                          </UBadge>
                        </div>
                        <button
                          type="button"
                          class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          :data-testid="`crafting-goal-view-${goal.id}`"
                          @click="openGoalTarget(goal)"
                        >
                          <UIcon name="i-tabler-list-tree" class="size-3.5" />
                          {{ t('crafting.plan.openTarget') }}
                        </button>
                        <div
                          v-if="goal.status === 'crafting'"
                          class="mt-2 flex flex-wrap items-center gap-2"
                          data-testid="crafting-goal-timer"
                        >
                          <UBadge
                            :color="isGoalReady(goal) ? 'success' : 'info'"
                            variant="soft"
                            size="sm"
                            data-testid="crafting-goal-countdown"
                          >
                            {{ goalCountdownLabel(goal) }}
                          </UBadge>
                          <span v-if="goal.finishAt" class="text-xs text-muted">
                            {{ goalFinishLabel(goal) }}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 sm:justify-end">
                      <div class="flex items-center gap-1">
                        <UButton
                          variant="outline"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-minus"
                          :aria-label="t('crafting.plan.quantityDecrease')"
                          :disabled="goal.quantity <= 1 || isGoalPending(goal.id)"
                          :data-testid="`crafting-goal-dec-${goal.id}`"
                          @click="handleQuantity(goal, goal.quantity - 1)"
                        />
                        <input
                          type="number"
                          min="1"
                          max="999"
                          :value="goal.quantity"
                          :aria-label="t('crafting.plan.quantityLabel')"
                          :disabled="isGoalPending(goal.id)"
                          class="h-8 w-16 rounded-md border border-default bg-default px-2 text-center text-sm tabular-nums text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                          :data-testid="`crafting-goal-qty-${goal.id}`"
                          @change="onQuantityChange(goal, $event)"
                        />
                        <UButton
                          variant="outline"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-plus"
                          :aria-label="t('crafting.plan.quantityIncrease')"
                          :disabled="goal.quantity >= 999 || isGoalPending(goal.id)"
                          :data-testid="`crafting-goal-inc-${goal.id}`"
                          @click="handleQuantity(goal, goal.quantity + 1)"
                        />
                      </div>
                      <USelect
                        :model-value="goal.status"
                        :items="statusSelectItems"
                        value-key="value"
                        label-key="label"
                        size="xs"
                        :aria-label="t('crafting.plan.statusLabel')"
                        :disabled="isGoalPending(goal.id)"
                        class="w-28"
                        :data-testid="`crafting-goal-status-${goal.id}`"
                        @update:model-value="(value) => onStatusSelect(goal, value)"
                      />
                      <UButton
                        v-if="goal.status !== 'crafting' && goal.status !== 'done'"
                        size="xs"
                        :color="goalMaterialsReady(goal) ? 'success' : 'neutral'"
                        :variant="goalMaterialsReady(goal) ? 'solid' : 'outline'"
                        icon="i-tabler-hammer"
                        :loading="isGoalPending(goal.id)"
                        :disabled="!goalMaterialsReady(goal)"
                        :title="
                          goalMaterialsReady(goal)
                            ? undefined
                            : t('crafting.plan.materialsNotEnough')
                        "
                        :data-testid="`crafting-goal-start-${goal.id}`"
                        @click="handleStartCrafting(goal)"
                      >
                        {{
                          goalMaterialsReady(goal)
                            ? t('crafting.plan.canStartCrafting')
                            : t('crafting.plan.materialsNotEnoughShort')
                        }}
                      </UButton>
                      <template v-if="goal.status === 'crafting'">
                        <UButton
                          variant="outline"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-rotate-clockwise-2"
                          :loading="isGoalPending(goal.id)"
                          :data-testid="`crafting-goal-reset-${goal.id}`"
                          @click="handleResetTimer(goal)"
                        >
                          {{ t('crafting.plan.resetTimer') }}
                        </UButton>
                        <UButton
                          size="xs"
                          color="success"
                          icon="i-tabler-circle-check"
                          :loading="isGoalPending(goal.id)"
                          :data-testid="`crafting-goal-finish-${goal.id}`"
                          @click="handleFinishCrafting(goal)"
                        >
                          {{ t('crafting.plan.finishCrafting') }}
                        </UButton>
                      </template>
                      <UButton
                        v-if="goal.status === 'done'"
                        color="success"
                        size="xs"
                        icon="i-tabler-circle-check"
                        :aria-label="t('crafting.plan.completeGoal')"
                        :disabled="isGoalPending(goal.id)"
                        :data-testid="`crafting-goal-complete-${goal.id}`"
                        @click="handleDeleteGoal(goal)"
                      />
                      <UButton
                        v-else
                        variant="ghost"
                        color="error"
                        size="xs"
                        icon="i-tabler-trash"
                        :aria-label="t('crafting.plan.deleteGoal')"
                        :disabled="isGoalPending(goal.id)"
                        :data-testid="`crafting-goal-delete-${goal.id}`"
                        @click="handleDeleteGoal(goal)"
                      />
                    </div>
                  </div>
                  <div
                    v-if="goal.materials.length"
                    class="mt-3 w-full space-y-1.5 border-t border-default pt-3"
                    :data-testid="`crafting-goal-materials-${goal.id}`"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <p class="text-[11px] font-medium text-muted">
                          {{
                            t('crafting.calculator.materialsTitle', {
                              count: goal.materials.length,
                            })
                          }}
                        </p>
                        <UBadge
                          v-if="!isGoalMaterialsConsumed(goal)"
                          :color="goalMaterialsReady(goal) ? 'success' : 'warning'"
                          variant="soft"
                          size="sm"
                          :data-testid="`crafting-goal-material-status-${goal.id}`"
                        >
                          {{
                            goalMaterialsReady(goal)
                              ? t('crafting.plan.materialsReadyBadge')
                              : t('crafting.plan.materialsMissingBadge', {
                                  count: goalMissingMaterials(goal).length,
                                })
                          }}
                        </UBadge>
                        <span
                          v-if="!isGoalMaterialsConsumed(goal)"
                          class="text-[11px] text-muted"
                          :data-testid="`crafting-goal-collected-count-${goal.id}`"
                        >
                          {{
                            t('crafting.plan.materialsProgress', {
                              done: goalMaterialCollectedCount(goal),
                              total: goal.materials.length,
                            })
                          }}
                        </span>
                      </div>
                      <UButton
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        :icon="
                          isGoalMaterialsCollapsed(goal.id)
                            ? 'i-tabler-chevron-down'
                            : 'i-tabler-chevron-up'
                        "
                        :aria-expanded="!isGoalMaterialsCollapsed(goal.id)"
                        :data-testid="`crafting-goal-materials-toggle-${goal.id}`"
                        @click="toggleGoalMaterials(goal.id)"
                      >
                        {{
                          isGoalMaterialsCollapsed(goal.id)
                            ? t('crafting.plan.expandMaterials')
                            : t('crafting.plan.collapseMaterials')
                        }}
                      </UButton>
                    </div>
                    <template v-if="!isGoalMaterialsCollapsed(goal.id)">
                      <div class="flex w-full flex-wrap gap-1.5">
                        <span
                          v-for="material in goal.materials"
                          :key="material.uniqueName"
                          class="flex min-w-0 flex-1 basis-[160px] items-center gap-1.5 rounded-md border px-2 py-1 text-[11px]"
                          :class="
                            goalMaterialCollected(material)
                              ? 'border-success/60 bg-success/10 text-success'
                              : 'border-default text-toned'
                          "
                          :data-testid="`crafting-goal-material-${goal.id}-${material.uniqueName}`"
                          :title="
                            t('planning.materials.progressLabel', {
                              progress: formatNumber(Math.min(collectedOf(material.uniqueName), material.count)),
                              quantity: formatNumber(material.count),
                            })
                          "
                        >
                          <CatalogImage
                            :src="material.imageUrl"
                            :alt="material.name"
                            class="size-5 shrink-0"
                            icon="i-tabler-box"
                          />
                          <span class="min-w-0 flex-1 break-words">{{ material.name }}</span>
                          <span class="shrink-0 font-mono tabular-nums">
                            ×{{ formatNumber(material.count) }}
                          </span>
                          <UIcon
                            v-if="goalMaterialCollected(material)"
                            name="i-tabler-circle-check"
                            class="size-3.5 shrink-0"
                            :aria-label="t('planning.materials.collectedEnough')"
                          />
                        </span>
                      </div>
                      <p
                        v-if="
                          !isGoalMaterialsConsumed(goal) &&
                          !goalMaterialsReady(goal) &&
                          goalMissingMaterials(goal).length
                        "
                        class="text-[11px] text-warning"
                        :data-testid="`crafting-goal-missing-${goal.id}`"
                      >
                        {{
                          t('crafting.plan.missingMaterials', {
                            items: goalMissingText(goal),
                          })
                        }}
                      </p>
                    </template>
                  </div>
                </UCard>
              </li>
            </ul>
          </template>
        </div>

        <div class="min-w-0 space-y-3" data-testid="planning-materials-section">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 class="font-semibold text-highlighted">{{ t('planning.materials.title') }}</h3>
              <p class="mt-1 text-sm text-muted">{{ t('planning.materials.description') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <UBadge v-if="displayMaterials.length > 0" color="neutral" variant="soft" size="sm">
                {{ t('planning.materials.count', { count: displayMaterials.length }) }}
              </UBadge>
              <UButton
                variant="outline"
                color="neutral"
                size="xs"
                icon="i-tabler-plus"
                data-testid="planning-add-material-button"
                @click="openAddDialog('material')"
              >
                {{ t('planning.materials.add') }}
              </UButton>
            </div>
          </div>

          <UCard v-if="user && serverMaterialsPending && !serverMaterials">
            <div class="space-y-3" data-testid="planning-materials-loading">
              <p class="text-sm text-muted">{{ t('common.loading') }}</p>
              <div v-for="index in 2" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
            </div>
          </UCard>

          <UCard v-else-if="user && serverMaterialsError && !serverMaterials">
            <div class="space-y-4" data-testid="planning-materials-error">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('planning.materials.loadFailed')"
              />
              <UButton variant="outline" color="neutral" size="sm" @click="refetchServerMaterials()">
                {{ t('common.retry') }}
              </UButton>
            </div>
          </UCard>

          <template v-else>
            <div
              v-if="displayMaterials.length === 0"
              class="rounded-2xl border border-dashed border-default bg-elevated/20 p-6 text-center"
              data-testid="planning-materials-empty"
            >
              <p class="font-medium text-highlighted">{{ t('planning.materials.emptyTitle') }}</p>
              <p class="mt-1 text-sm text-muted">{{ t('planning.materials.emptyDescription') }}</p>
            </div>

            <ul v-else class="space-y-3" data-testid="planning-materials-list">
              <li
                v-for="material in displayMaterials"
                :key="material.id"
                :data-testid="`planning-material-${material.id}`"
              >
                <UCard
                  class="relative"
                  :class="material.completed ? 'border-success/60 bg-success/5' : ''"
                >
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div class="flex min-w-0 flex-1 items-start gap-3">
                      <CatalogImage
                        :src="material.imageUrl"
                        :alt="material.name"
                        class="size-12 shrink-0"
                        icon="i-tabler-packages"
                      />
                      <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span
                            class="break-words text-sm font-semibold"
                            :class="
                              material.completed
                                ? 'text-success'
                                : 'text-highlighted'
                            "
                          >
                            {{ material.name }}
                          </span>
                          <UBadge v-if="material.typeName" color="neutral" variant="soft" size="sm">
                            {{ material.typeName }}
                          </UBadge>
                          <UBadge
                            v-if="material.craftingTargetId"
                            color="warning"
                            variant="soft"
                            size="sm"
                          >
                            {{ t('planning.addDialog.craftableBadge') }}
                          </UBadge>
                        </div>
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <RouterLink
                            v-if="material.source === 'resource'"
                            :to="{ name: 'codex-resource-detail', params: { id: material.resourceId } }"
                            class="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <UIcon name="i-tabler-external-link" class="size-3.5" />
                            {{ t('planning.materials.openResource') }}
                          </RouterLink>
                          <RouterLink
                            :to="{ name: 'codex-items', query: { tab: 'drops', dropQ: material.name } }"
                            class="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <UIcon name="i-tabler-search" class="size-3.5" />
                            {{ t('crafting.calculator.openDrops') }}
                          </RouterLink>
                          <UButton
                            v-if="material.craftingTargetId"
                            variant="ghost"
                            color="primary"
                            size="xs"
                            icon="i-tabler-hammer"
                            :disabled="isMaterialPending(material.id)"
                            :data-testid="`planning-material-convert-${material.id}`"
                            @click="handleConvertMaterialToCrafting(material)"
                          >
                            {{ t('planning.materials.convertToCrafting') }}
                          </UButton>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            :class="material.completed ? 'text-success' : 'text-muted'"
                            :data-testid="`planning-material-progress-${material.id}`"
                          >
                            {{
                              t('planning.materials.progressLabel', {
                                progress: formatNumber(material.progress),
                                quantity: formatNumber(material.quantity),
                              })
                            }}
                          </span>
                          <span class="text-muted">{{ t('planning.materials.collectedInSummary') }}</span>
                        </div>
                      </div>
                    </div>
                    <div class="flex items-center justify-between gap-2 sm:justify-end">
                      <div class="flex items-center gap-1">
                        <UButton
                          variant="outline"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-minus"
                          :aria-label="t('crafting.plan.quantityDecrease')"
                          :disabled="material.quantity <= 1 || isMaterialPending(material.id)"
                          :data-testid="`planning-material-dec-${material.id}`"
                          @click="handleMaterialQuantity(material, material.quantity - 1)"
                        />
                        <input
                          type="number"
                          min="1"
                          :max="MAX_MATERIAL_AMOUNT"
                          :value="material.quantity"
                          :aria-label="t('crafting.plan.quantityLabel')"
                          :disabled="isMaterialPending(material.id)"
                          class="h-8 w-24 rounded-md border border-default bg-default px-2 text-center text-sm tabular-nums text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                          :data-testid="`planning-material-qty-${material.id}`"
                          @change="onMaterialQuantityChange(material, $event)"
                        />
                        <UButton
                          variant="outline"
                          color="neutral"
                          size="xs"
                          icon="i-tabler-plus"
                          :aria-label="t('crafting.plan.quantityIncrease')"
                          :disabled="
                            material.quantity >= MAX_MATERIAL_AMOUNT ||
                            isMaterialPending(material.id)
                          "
                          :data-testid="`planning-material-inc-${material.id}`"
                          @click="handleMaterialQuantity(material, material.quantity + 1)"
                        />
                      </div>
                      <UButton
                        v-if="material.completed"
                        color="success"
                        size="xs"
                        icon="i-tabler-circle-check"
                        :aria-label="t('planning.materials.completePlan')"
                        :disabled="isMaterialPending(material.id)"
                        :data-testid="`planning-material-complete-${material.id}`"
                        @click="handleDeleteMaterial(material)"
                      />
                      <UButton
                        v-else
                        variant="ghost"
                        color="error"
                        size="xs"
                        icon="i-tabler-trash"
                        :aria-label="t('planning.materials.delete')"
                        :disabled="isMaterialPending(material.id)"
                        :data-testid="`planning-material-delete-${material.id}`"
                        @click="handleDeleteMaterial(material)"
                      />
                    </div>
                  </div>
                </UCard>
              </li>
            </ul>
            <p v-if="displayMaterials.length > 0" class="text-xs text-muted">
              {{ t('planning.materials.completedCount', { done: completedMaterialCount, total: displayMaterials.length }) }}
            </p>
          </template>
        </div>
        </div>

        <UCard data-testid="crafting-plan-summary">
          <template #header>
            <h3 class="font-semibold text-highlighted">{{ t('crafting.plan.summaryTitle') }}</h3>
          </template>

          <div v-if="!summaryHasContent" class="text-sm text-muted" data-testid="crafting-plan-summary-empty">
            {{ t('crafting.plan.summaryEmpty') }}
          </div>
          <div v-else-if="summaryPending" class="text-sm text-muted" data-testid="crafting-plan-summary-loading">
            {{ t('crafting.plan.loadingPlan') }}
          </div>
          <div v-else-if="summaryError" class="space-y-3" data-testid="crafting-plan-summary-error">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-tabler-alert-circle"
              :title="t('crafting.plan.loadPlanFailed')"
            />
            <UButton variant="outline" color="neutral" size="sm" @click="retrySummary()">
              {{ t('common.retry') }}
            </UButton>
          </div>
          <div v-else class="space-y-5" data-testid="crafting-plan-summary-content">
            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-tabler-coins" class="size-4 text-primary" />
                  {{ t('crafting.calculator.summaryCredits') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-credits">
                  {{ formatNumber(summaryPlan?.credits ?? 0) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-tabler-clock" class="size-4 text-info" />
                  {{ t('crafting.calculator.summarySerial') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-serial">
                  {{ formatBuildTime(summaryPlan?.buildTime ?? 0) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-tabler-hourglass" class="size-4 text-success" />
                  {{ t('crafting.calculator.summaryParallel') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-parallel">
                  {{ formatBuildTime(summaryPlan?.parallelBuildTime ?? 0) }}
                </p>
              </div>
            </div>
            <p class="text-xs text-muted">{{ t('crafting.calculator.summaryHint') }}</p>

            <div>
              <h4 class="text-sm font-semibold text-highlighted">
                {{
                  t('crafting.calculator.materialsTitle', {
                    count: summaryMaterialRows.length,
                  })
                }}
              </h4>
              <p v-if="summaryMaterialRows.length === 0" class="mt-2 text-sm text-muted">
                {{ t('crafting.calculator.materialsEmpty') }}
              </p>
              <div v-else class="mt-2 grid gap-2 sm:grid-cols-2" data-testid="crafting-plan-materials">
                <div
                  v-for="row in summaryMaterialRows"
                  :key="row.key"
                  class="flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm transition-colors sm:flex-row sm:items-center sm:justify-between"
                  :class="row.complete ? 'border-success/60 bg-success/10' : 'border-default'"
                  :data-testid="`planning-summary-row-${row.uniqueName}`"
                >
                  <div class="flex min-w-0 flex-1 items-center gap-2">
                    <CatalogImage
                      :src="row.imageUrl"
                      :alt="row.name"
                      class="size-8 shrink-0"
                      icon="i-tabler-box"
                    />
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span
                          class="min-w-0 break-words"
                          :class="row.complete ? 'font-medium text-success' : 'text-toned'"
                        >
                          {{ row.name }}
                        </span>
                        <UBadge v-if="row.kind" color="neutral" variant="soft" size="sm">
                          {{ t(`crafting.kinds.${row.kind}`) }}
                        </UBadge>
                        <UBadge v-if="row.goalId" color="primary" variant="soft" size="sm">
                          {{ t('planning.materials.goalBadge') }}
                        </UBadge>
                      </div>
                      <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                        <span v-if="row.required !== null" class="font-medium text-toned">
                          {{ t('planning.materials.requiredCount', { count: formatNumber(row.required) }) }}
                        </span>
                        <span v-if="row.targetQuantity !== null">
                          {{ t('planning.materials.targetCount', { count: formatNumber(row.targetQuantity) }) }}
                        </span>
                        <span v-if="row.complete" class="text-success">
                          {{ t('planning.materials.collectedEnough') }}
                        </span>
                        <span v-else-if="row.remaining !== null && row.remaining > 0" class="text-warning">
                          {{ t('planning.materials.shortfall', { count: formatNumber(row.remaining) }) }}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    class="flex shrink-0 flex-wrap items-center justify-end gap-1.5"
                    :data-testid="`planning-summary-progress-${row.uniqueName}`"
                  >
                    <label
                      :for="`planning-collected-${row.uniqueName}`"
                      class="text-xs text-muted"
                    >
                      {{ t('planning.materials.collectedLabel') }}
                    </label>
                    <UButton
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-tabler-minus"
                      :aria-label="t('planning.materials.decreaseCollected')"
                      :disabled="isCollectedPending(row.uniqueName) || row.collected <= 0"
                      :data-testid="`planning-summary-dec-${row.uniqueName}`"
                      @click="openCollectedAdjust(row, 'minus')"
                    />
                    <input
                      :id="`planning-collected-${row.uniqueName}`"
                      type="number"
                      min="0"
                      :max="MAX_MATERIAL_AMOUNT"
                      :value="row.collected"
                      :disabled="isCollectedPending(row.uniqueName)"
                      :aria-label="t('planning.materials.collectedLabel')"
                      class="h-8 w-20 rounded-md border bg-default px-2 text-right text-sm tabular-nums text-highlighted focus:outline-none focus:ring-2 focus:ring-primary/20"
                      :class="
                        row.complete
                          ? 'border-success/70 text-success focus:border-success'
                          : 'border-default focus:border-primary'
                      "
                      :data-testid="`planning-summary-collected-${row.uniqueName}`"
                      @change="onCollectedChange(row, $event)"
                    />
                    <UButton
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-tabler-plus"
                      :aria-label="t('planning.materials.increaseCollected')"
                      :disabled="isCollectedPending(row.uniqueName)"
                      :data-testid="`planning-summary-inc-${row.uniqueName}`"
                      @click="openCollectedAdjust(row, 'add')"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div v-if="(summaryPlan?.warnings.length ?? 0) > 0" class="space-y-2" data-testid="crafting-plan-warnings">
              <h4 class="text-sm font-semibold text-highlighted">
                {{ t('crafting.calculator.warningsTitle') }}
              </h4>
              <UAlert
                v-for="warning in summaryPlan?.warnings ?? []"
                :key="`${warning.code}-${warning.uniqueName}`"
                color="warning"
                variant="subtle"
                icon="i-tabler-alert-triangle"
                :title="warningLabel(warning)"
              />
            </div>
          </div>
        </UCard>
      </section>
    </div>

    <PlanningAddDialog v-model:open="addOpen" :initial-tab="addInitialTab" />
    <PlanningTodoDialog
      v-model:open="todoAddOpen"
      :initial-category="todoAddCategory"
      :system-tasks="systemTasks"
      :added-source-keys="addedSystemSourceKeys"
      :added-system-modes="addedSystemModes"
      :adding-source-key="addingSystemSourceKey"
      :adding-custom="addingCustomTodo"
      @add-system="handleAddSystemTask"
      @add-custom="handleAddCustomTodo"
    />
    <UModal
      :open="adjustModalOpen"
      :title="
        adjustDirection === 'add'
          ? t('planning.materials.adjustAddTitle')
          : t('planning.materials.adjustMinusTitle')
      "
      :description="
        adjustDirection === 'add'
          ? t('planning.materials.adjustAddDescription')
          : t('planning.materials.adjustMinusDescription')
      "
      @update:open="(value) => (value ? (adjustModalOpen = true) : closeCollectedAdjust())"
    >
      <template #body>
        <div class="space-y-4" data-testid="planning-collected-adjust-dialog">
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default bg-elevated/30 px-3 py-2 text-sm">
            <span class="min-w-0 break-words font-medium text-highlighted">{{ adjustName }}</span>
            <span class="shrink-0 text-xs text-muted">
              {{ t('planning.materials.adjustCurrent', { count: formatNumber(adjustCurrent) }) }}
            </span>
          </div>
          <div>
            <label for="planning-collected-adjust-amount" class="mb-1 block text-xs font-medium text-muted">
              {{ t('planning.materials.adjustAmountLabel') }}
            </label>
            <UInput
              id="planning-collected-adjust-amount"
              v-model="adjustAmount"
              type="number"
              min="1"
              :max="MAX_MATERIAL_AMOUNT"
              class="w-full"
              size="lg"
              autocomplete="off"
              data-testid="planning-collected-adjust-amount"
              @keyup.enter="confirmCollectedAdjust"
            />
          </div>
          <p v-if="adjustError" class="text-sm text-error" data-testid="planning-collected-adjust-error">
            {{ adjustError }}
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton variant="outline" color="neutral" @click="closeCollectedAdjust">
            {{ t('planning.materials.adjustCancel') }}
          </UButton>
          <UButton
            :loading="adjustSubmitting"
            data-testid="planning-collected-adjust-confirm"
            @click="confirmCollectedAdjust"
          >
            {{ t('planning.materials.adjustConfirm') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
