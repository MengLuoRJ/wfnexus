<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { getActiveRealm } from '@/lib/app-context'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import { deleteTodo, upsertSystemTodo, type SystemTodoInput } from '@/api/todos'
import { useGuestTodos } from '@/composables/useGuestTodos'
import { useServerTodos } from '@/composables/useServerTodos'
import {
  deleteGuestSystemTodo,
  findGuestSystemTodo,
  findServerSystemTodo,
  isCycleCompleted,
  taskToSystemTodoInput,
  upsertGuestSystemTodo,
  type SystemTask,
} from '@/lib/todos'

const props = defineProps<{
  task: SystemTask | null
  label?: string
}>()

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)
const guest = useGuestTodos()
const { data: serverTodos, isPending: serverPending } = useServerTodos(userId)

const pending = ref(false)
const waitingForServer = computed(() => Boolean(user.value) && serverPending.value)

const entry = computed(() => {
  if (!props.task) return null
  const current = user.value
    ? findServerSystemTodo(serverTodos.value?.items, props.task)
    : findGuestSystemTodo(guest.state.value, props.task)
  if (!current) return null
  if (
    current.category !== 'limited' &&
    !current.recurring &&
    current.cycleKey !== props.task.cycleKey
  ) {
    return null
  }
  return current
})
const added = computed(() => entry.value !== null)
const completed = computed(() => {
  const current = entry.value
  if (!current || !props.task) return false
  return isCycleCompleted(current.completed, current.cycleKey, props.task.cycleKey)
})
const recurring = computed(() => entry.value?.recurring ?? true)

async function syncSystemTodo(task: SystemTask, nextCompleted: boolean) {
  if (user.value) {
    const input: SystemTodoInput = {
      ...taskToSystemTodoInput(task, nextCompleted, recurring.value),
      realm: getActiveRealm(),
    }
    await upsertSystemTodo(input)
    await queryClient.invalidateQueries({ queryKey: ['todos'] })
    return
  }
  guest.replace(
    upsertGuestSystemTodo(
      guest.state.value,
      taskToSystemTodoInput(task, nextCompleted, recurring.value),
    ),
  )
}

async function handleAdd() {
  const task = props.task
  if (!task || pending.value || added.value) return
  pending.value = true
  try {
    await syncSystemTodo(task, false)
  } catch {
    toast.add({
      title: t('todos.quickAddFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    pending.value = false
  }
}

async function handleSetCompleted(next: boolean) {
  const task = props.task
  if (!task || pending.value || !added.value) return
  pending.value = true
  try {
    await syncSystemTodo(task, next)
  } catch {
    toast.add({
      title: t('todos.quickUpdateFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    pending.value = false
  }
}

async function handleRemove() {
  const task = props.task
  if (!task || pending.value || !added.value) return
  pending.value = true
  try {
    if (user.value) {
      const current = entry.value
      if (current && 'id' in current) {
        await deleteTodo(current.id)
      }
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
    } else {
      guest.replace(deleteGuestSystemTodo(guest.state.value, task.sourceKey))
    }
  } catch {
    toast.add({
      title: t('todos.quickRemoveFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div v-if="task" class="inline-flex flex-wrap items-center gap-1">
    <UButton
      v-if="!added"
      size="xs"
      variant="outline"
      color="neutral"
      icon="i-tabler-plus"
      :loading="pending || waitingForServer"
      :disabled="waitingForServer || pending"
      :title="t('todos.quickRecurringHint')"
      :data-testid="`todo-quick-add-${task.sourceKey}`"
      @click="handleAdd"
    >
      {{ label ?? t('todos.quickAdd') }}
    </UButton>
    <template v-else>
      <UButton
        size="xs"
        variant="soft"
        :color="completed ? 'success' : 'primary'"
        :icon="completed ? 'i-tabler-circle-check' : 'i-tabler-check'"
        :loading="pending || waitingForServer"
        :disabled="waitingForServer || pending"
        :title="completed ? t('todos.quickUndoComplete') : t('todos.quickCompleteHint')"
        :data-testid="`todo-quick-add-${task.sourceKey}`"
        @click="handleSetCompleted(!completed)"
      >
        {{ completed ? (label ?? t('todos.quickCompleted')) : (label ?? t('todos.quickComplete')) }}
      </UButton>
      <UButton
        size="xs"
        variant="ghost"
        color="error"
        icon="i-tabler-x"
        :loading="pending || waitingForServer"
        :disabled="waitingForServer || pending"
        :title="t('todos.quickRemove')"
        :aria-label="t('todos.quickRemove')"
        :data-testid="`todo-quick-remove-${task.sourceKey}`"
        @click="handleRemove"
      />
    </template>
  </div>
</template>
