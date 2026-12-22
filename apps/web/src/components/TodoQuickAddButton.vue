<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import { upsertSystemTodo, type SystemTodoInput } from '@/api/todos'
import { useGuestTodos } from '@/composables/useGuestTodos'
import { useServerTodos } from '@/composables/useServerTodos'
import {
  findGuestSystemTodo,
  findServerSystemTodo,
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
const router = useRouter()
const queryClient = useQueryClient()
const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)
const guest = useGuestTodos()
const { data: serverTodos, isPending: serverPending } = useServerTodos(userId)

const syncMutation = useMutation({
  mutationFn: (task: SystemTask) => {
    const input: SystemTodoInput = { ...taskToSystemTodoInput(task, false), realm: 'global' }
    return upsertSystemTodo(input)
  },
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: ['todos'] })
  },
})

const syncPending = computed(() => syncMutation.isPending.value)
const waitingForServer = computed(() => Boolean(user.value) && serverPending.value)

const entry = computed(() => {
  if (!props.task) return null
  if (user.value) {
    return findServerSystemTodo(serverTodos.value?.items, props.task)
  }
  return findGuestSystemTodo(guest.state.value, props.task)
})
const added = computed(() => entry.value !== null)
const completed = computed(() => entry.value?.completed ?? false)

async function handleClick() {
  const task = props.task
  if (!task) return
  if (added.value) {
    await router.push({ name: 'planning', query: { tab: 'todos' } })
    return
  }
  if (user.value) {
    try {
      await syncMutation.mutateAsync(task)
    } catch {
      toast.add({
        title: t('todos.quickAddFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    }
    return
  }
  guest.replace(
    upsertGuestSystemTodo(guest.state.value, taskToSystemTodoInput(task, false)),
  )
}
</script>

<template>
  <UButton
    v-if="task"
    size="xs"
    :variant="added ? 'soft' : 'outline'"
    :color="added ? 'success' : 'neutral'"
    :icon="
      added
        ? completed
          ? 'i-lucide-circle-check'
          : 'i-lucide-check'
        : 'i-lucide-plus'
    "
    :loading="syncPending || waitingForServer"
    :disabled="waitingForServer || syncPending"
    :data-testid="`todo-quick-add-${task.sourceKey}`"
    @click="handleClick"
  >
    {{ added ? (label ?? t('todos.quickAdded')) : (label ?? t('todos.quickAdd')) }}
  </UButton>
</template>
