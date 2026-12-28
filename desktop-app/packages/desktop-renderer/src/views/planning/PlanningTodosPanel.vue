<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createCustomTodo,
  deleteTodo,
  fetchTodos,
  updateCustomTodo,
  upsertSystemTodo,
  type TodoCategory,
  type TodoItem,
} from '@/api/todos'
import { getApiErrorMessage } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { useGuestPlanningStore, type GuestTodoCategory } from '@/stores/guestPlanning'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()
const guest = useGuestPlanningStore()

interface DisplayTodo {
  id: string
  kind: 'system' | 'custom'
  category: TodoCategory
  recurring: boolean
  title: string
  note: string | null
  dueAt: string | null
  completed: boolean
  quantity: number
  progress: number
  sourceKey: string | null
  cycleKey: string | null
}

const query = useQuery({
  queryKey: computed(() => ['todos', preferences.realm, session.user?.id ?? 'guest']),
  queryFn: () => fetchTodos(),
  enabled: computed(() => session.signedIn),
})

const items = computed<DisplayTodo[]>(() => {
  if (session.signedIn) {
    return (query.data.value?.items ?? []).map((item: TodoItem) => ({
      id: item.id,
      kind: item.kind,
      category: item.category,
      recurring: item.recurring,
      title: item.title,
      note: item.note,
      dueAt: item.dueAt,
      completed: item.completed,
      quantity: item.quantity,
      progress: item.progress,
      sourceKey: item.sourceKey,
      cycleKey: item.cycleKey,
    }))
  }
  return guest.todos.map((item) => ({
    id: item.id,
    kind: 'custom',
    category: item.category,
    recurring: item.recurring,
    title: item.title,
    note: item.note,
    dueAt: item.dueAt,
    completed: item.completed,
    quantity: item.quantity,
    progress: item.progress,
    sourceKey: null,
    cycleKey: null,
  }))
})

const categories: Array<{ key: TodoCategory; labelKey: string }> = [
  { key: 'daily', labelKey: 'planning.categoryDaily' },
  { key: 'weekly', labelKey: 'planning.categoryWeekly' },
  { key: 'limited', labelKey: 'planning.categoryLimited' },
]

function categoryOptions() {
  return categories.map((entry) => ({ value: entry.key, label: t(entry.labelKey) }))
}

const grouped = computed(() =>
  categories
    .map((entry) => ({
      ...entry,
      items: items.value.filter((item) => item.category === entry.key),
    }))
    .filter((group) => group.items.length > 0),
)

const adding = ref(false)
const saving = ref(false)
const form = ref<{
  title: string
  category: TodoCategory
  quantity: number
  recurring: boolean
  note: string
}>({
  title: '',
  category: 'daily',
  quantity: 1,
  recurring: false,
  note: '',
})

function openAdd() {
  form.value = { title: '', category: 'daily', quantity: 1, recurring: false, note: '' }
  adding.value = true
}

async function refresh() {
  await queryClient.invalidateQueries({ queryKey: ['todos'] })
}

async function submitAdd() {
  const title = form.value.title.trim()
  if (!title) return
  saving.value = true
  try {
    if (session.signedIn) {
      await createCustomTodo({
        realm: getActiveRealm(),
        title,
        category: form.value.category,
        recurring: form.value.recurring,
        quantity: Math.max(1, Math.floor(form.value.quantity || 1)),
        note: form.value.note.trim() || null,
      })
      await refresh()
    } else {
      guest.addTodo({
        title,
        category: form.value.category as GuestTodoCategory,
        recurring: form.value.recurring,
        quantity: Math.max(1, Math.floor(form.value.quantity || 1)),
        note: form.value.note.trim() || null,
      })
    }
    adding.value = false
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  } finally {
    saving.value = false
  }
}

async function setCompleted(item: DisplayTodo, completed: boolean) {
  try {
    if (!session.signedIn) {
      guest.patchTodo(item.id, { completed })
      return
    }
    if (item.kind === 'system') {
      if (!item.sourceKey || !item.cycleKey) return
      await upsertSystemTodo({
        realm: getActiveRealm(),
        sourceKey: item.sourceKey,
        cycleKey: item.cycleKey,
        category: item.category,
        recurring: item.recurring,
        title: item.title,
        dueAt: item.dueAt,
        completed,
      })
    } else {
      await updateCustomTodo(item.id, { completed })
    }
    await refresh()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function changeProgress(item: DisplayTodo, delta: number) {
  const next = Math.max(0, Math.min(item.quantity, item.progress + delta))
  if (next === item.progress) return
  try {
    if (!session.signedIn) {
      guest.patchTodo(item.id, { progress: next, completed: next >= item.quantity })
      return
    }
    await updateCustomTodo(item.id, {
      progress: next,
      ...(next >= item.quantity ? { completed: true } : {}),
    })
    await refresh()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function remove(item: DisplayTodo) {
  try {
    if (!session.signedIn) {
      guest.removeTodo(item.id)
      return
    }
    await deleteTodo(item.id)
    await refresh()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="text-sm font-semibold text-highlighted">{{ t('planning.todosTitle') }}</h3>
        <UBadge color="neutral" variant="soft" size="sm">{{ items.length }}</UBadge>
      </div>
      <UButton size="sm" icon="i-tabler-plus" @click="openAdd">
        {{ t('planning.addTodo') }}
      </UButton>
    </div>

    <div v-if="adding" class="rounded-xl border border-primary/30 bg-primary/5 p-3">
      <form class="flex flex-col gap-2.5" @submit.prevent="submitAdd">
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="form.title"
            size="sm"
            class="min-w-48 flex-1"
            :placeholder="t('planning.todoTitle')"
            autofocus />
          <USelect v-model="form.category" :items="categoryOptions()" size="sm" class="w-28" />
          <UInput
            v-model.number="form.quantity"
            type="number"
            min="1"
            max="9999"
            size="sm"
            class="w-24"
            :placeholder="t('planning.quantity')" />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="form.note"
            size="sm"
            class="min-w-40 flex-1"
            :placeholder="t('planning.todoNotePlaceholder')" />
          <label class="flex items-center gap-1.5 text-xs text-muted">
            <input v-model="form.recurring" type="checkbox" class="accent-[var(--ui-primary)]" />
            {{ t('planning.todoRecurring') }}
          </label>
          <UButton type="submit" size="sm" :loading="saving" :disabled="!form.title.trim()">
            {{ t('common.save') }}
          </UButton>
          <UButton type="button" size="sm" color="neutral" variant="ghost" @click="adding = false">
            {{ t('common.cancel') }}
          </UButton>
        </div>
      </form>
    </div>

    <LoadingBlock
      v-if="query.isPending.value && session.signedIn"
      compact
      :label="t('common.loading')" />
    <ErrorBlock
      v-else-if="query.isError.value"
      compact
      :message="getApiErrorMessage(query.error.value)"
      @retry="query.refetch()" />
    <div
      v-else-if="!items.length"
      class="rounded-xl border border-dashed border-default bg-elevated/20 px-4 py-2">
      <EmptyState compact icon="i-tabler-checklist" :title="t('planning.todosEmpty')">
        <UButton size="sm" icon="i-tabler-plus" @click="openAdd">
          {{ t('planning.addTodo') }}
        </UButton>
      </EmptyState>
    </div>
    <div v-else class="space-y-4">
      <div
        v-for="group in grouped"
        :key="group.key"
        class="rounded-xl border border-default bg-elevated/25 p-3">
        <div class="mb-2 flex items-center gap-2 text-xs font-semibold text-muted">
          <span>{{ t(group.labelKey) }}</span>
          <UBadge color="neutral" variant="soft" size="sm">
            {{ group.items.filter((item) => item.completed).length }}/{{ group.items.length }}
          </UBadge>
        </div>
        <div class="space-y-1.5">
          <div
            v-for="item in group.items"
            :key="item.id"
            class="flex items-center gap-2.5 rounded-lg border border-default/70 bg-default/40 px-3 py-2"
            :class="item.completed ? 'opacity-70' : ''">
            <button
              type="button"
              class="flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors"
              :class="
                item.completed
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                  : 'border-default text-transparent hover:border-primary'
              "
              :title="item.completed ? t('planning.incomplete') : t('planning.complete')"
              @click="setCompleted(item, !item.completed)">
              <UIcon name="i-tabler-check" class="size-3.5" />
            </button>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  class="truncate text-sm font-medium"
                  :class="item.completed ? 'text-muted line-through' : 'text-default'">
                  {{ item.title }}
                </span>
                <UBadge v-if="item.kind === 'system'" size="sm" color="info" variant="subtle">
                  {{ t('planning.systemTodo') }}
                </UBadge>
                <UBadge v-if="item.recurring" size="sm" color="neutral" variant="subtle">
                  {{ t('planning.todoRecurring') }}
                </UBadge>
              </div>
              <div v-if="item.note" class="mt-0.5 truncate text-[11px] text-muted">
                {{ item.note }}
              </div>
            </div>
            <div v-if="item.quantity > 1" class="flex shrink-0 items-center gap-1">
              <UButton
                icon="i-tabler-minus"
                size="xs"
                color="neutral"
                variant="ghost"
                :disabled="item.progress <= 0"
                @click="changeProgress(item, -1)" />
              <span class="min-w-10 text-center font-mono text-xs text-default">
                {{ item.progress }}/{{ item.quantity }}
              </span>
              <UButton
                icon="i-tabler-plus"
                size="xs"
                color="neutral"
                variant="ghost"
                :disabled="item.progress >= item.quantity"
                @click="changeProgress(item, 1)" />
            </div>
            <UButton
              icon="i-tabler-trash"
              size="xs"
              color="neutral"
              variant="ghost"
              :title="t('planning.remove')"
              @click="remove(item)" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
