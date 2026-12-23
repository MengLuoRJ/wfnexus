<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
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

async function handleToggle() {
  const task = props.task
  if (!task || pending.value) return
  pending.value = true
  try {
    if (added.value) {
      if (user.value) {
        const current = entry.value
        if (current && 'id' in current) {
          await deleteTodo(current.id)
        }
        await queryClient.invalidateQueries({ queryKey: ['todos'] })
      } else {
        guest.replace(deleteGuestSystemTodo(guest.state.value, task.sourceKey))
      }
      return
    }
    if (user.value) {
      const input: SystemTodoInput = { ...taskToSystemTodoInput(task, false), realm: 'global' }
      await upsertSystemTodo(input)
      await queryClient.invalidateQueries({ queryKey: ['todos'] })
      return
    }
    guest.replace(upsertGuestSystemTodo(guest.state.value, taskToSystemTodoInput(task, false)))
  } catch {
    toast.add({
      title: added.value ? t('todos.quickRemoveFailed') : t('todos.quickAddFailed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UButton
    v-if="task"
    size="xs"
    :variant="added ? 'soft' : 'outline'"
    :color="added ? 'primary' : 'neutral'"
    :icon="added ? (completed ? 'i-lucide-circle-check' : 'i-lucide-minus') : 'i-lucide-plus'"
    :loading="pending || waitingForServer"
    :disabled="waitingForServer || pending"
    :data-testid="`todo-quick-add-${task.sourceKey}`"
    @click="handleToggle"
  >
    {{ added ? (label ?? t('todos.quickRemove')) : (label ?? t('todos.quickAdd')) }}
  </UButton>
</template>
