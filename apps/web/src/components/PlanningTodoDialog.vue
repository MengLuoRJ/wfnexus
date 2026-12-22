<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TodoCategory } from '@/api/todos'
import { SYSTEM_TASK_CATEGORIES, type SystemTask } from '@/lib/todos'

const props = defineProps<{
  initialCategory: TodoCategory
  systemTasks: SystemTask[]
  addedSourceKeys: string[]
  addingSourceKey: string | null
  addingCustom: boolean
}>()

const emit = defineEmits<{
  'add-system': [task: SystemTask]
  'add-custom': [
    input: { category: TodoCategory; recurring: boolean; title: string; note: string | null },
  ]
}>()

const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()

const category = ref<TodoCategory>(props.initialCategory)
const recurring = ref(true)
const title = ref('')
const note = ref('')
const customError = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return
  category.value = props.initialCategory
  recurring.value = true
  title.value = ''
  note.value = ''
  customError.value = ''
})

const addedSet = computed(() => new Set(props.addedSourceKeys))

const categoryTasks = computed(() =>
  props.systemTasks.filter((task) => task.category === category.value),
)

function handleAddCustom() {
  customError.value = ''
  const trimmedTitle = title.value.trim()
  if (!trimmedTitle) {
    customError.value = t('todos.errors.titleRequired')
    return
  }
  const trimmedNote = note.value.trim()
  emit('add-custom', {
    category: category.value,
    recurring: category.value === 'limited' ? false : recurring.value,
    title: trimmedTitle,
    note: trimmedNote || null,
  })
  title.value = ''
  note.value = ''
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('planning.todo.dialogTitle')"
    :description="t('planning.todo.dialogDescription')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="max-h-[72vh] space-y-5 overflow-y-auto pr-1" data-testid="planning-todo-dialog">
        <div class="flex flex-wrap items-center gap-1.5" role="tablist">
          <UButton
            v-for="item in SYSTEM_TASK_CATEGORIES"
            :key="item"
            size="sm"
            :variant="category === item ? 'solid' : 'outline'"
            :color="category === item ? 'primary' : 'neutral'"
            :icon="
              item === 'daily'
                ? 'i-lucide-sun'
                : item === 'weekly'
                  ? 'i-lucide-calendar-days'
                  : 'i-lucide-hourglass'
            "
            :aria-selected="category === item"
            :data-testid="`planning-todo-cat-${item}`"
            @click="category = item"
          >
            {{ t(`todos.system.categories.${item}`) }}
          </UButton>
        </div>

        <section class="space-y-2">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('planning.todo.fromWorldState') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">{{ t('planning.todo.fromWorldStateHint') }}</p>
          </div>
          <p
            v-if="!categoryTasks.length"
            class="rounded-xl border border-dashed border-default p-4 text-center text-sm text-muted"
            data-testid="planning-todo-system-empty"
          >
            {{ t('planning.todo.fromWorldStateEmpty') }}
          </p>
          <ul v-else class="space-y-2" data-testid="planning-todo-system-list">
            <li
              v-for="task in categoryTasks"
              :key="task.sourceKey"
              class="flex items-start justify-between gap-3 rounded-xl border border-default px-3 py-2.5"
              :data-testid="`planning-todo-system-${task.sourceKey}`"
            >
              <div class="min-w-0 flex-1">
                <p class="break-words text-sm font-medium text-highlighted">{{ task.title }}</p>
                <p v-if="task.subtitle" class="mt-0.5 text-xs leading-5 text-muted">
                  {{ task.subtitle }}
                </p>
              </div>
              <UButton
                size="xs"
                :variant="addedSet.has(task.sourceKey) ? 'outline' : 'solid'"
                :color="addedSet.has(task.sourceKey) ? 'neutral' : 'primary'"
                :icon="addedSet.has(task.sourceKey) ? 'i-lucide-check' : 'i-lucide-plus'"
                :loading="addingSourceKey === task.sourceKey"
                :disabled="addedSet.has(task.sourceKey) || addingSourceKey !== null"
                :data-testid="`planning-todo-add-system-${task.sourceKey}`"
                @click="emit('add-system', task)"
              >
                {{
                  addedSet.has(task.sourceKey)
                    ? t('planning.todo.added')
                    : t('planning.todo.add')
                }}
              </UButton>
            </li>
          </ul>
        </section>

        <section class="space-y-2">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('planning.todo.customTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ t('planning.todo.customHint', { category: t(`todos.system.categories.${category}`) }) }}
            </p>
          </div>
          <form class="space-y-2" novalidate @submit.prevent="handleAddCustom">
            <div class="grid gap-2 sm:grid-cols-[1.2fr_1fr]">
              <UInput
                v-model="title"
                :placeholder="t('todos.custom.titlePlaceholder')"
                :aria-label="t('todos.custom.titleLabel')"
                maxlength="120"
                class="w-full"
                data-testid="planning-todo-title"
              />
              <UInput
                v-model="note"
                :placeholder="t('todos.custom.notePlaceholder')"
                :aria-label="t('todos.custom.noteLabel')"
                maxlength="2000"
                class="w-full"
                data-testid="planning-todo-note"
              />
            </div>
            <div v-if="category !== 'limited'" class="space-y-1.5">
              <p class="text-xs font-medium text-muted">{{ t('planning.todo.repeatLabel') }}</p>
              <div class="flex flex-wrap items-center gap-1.5" role="group">
                <UButton
                  size="xs"
                  :variant="recurring ? 'solid' : 'outline'"
                  :color="recurring ? 'primary' : 'neutral'"
                  icon="i-lucide-repeat"
                  :aria-pressed="recurring"
                  data-testid="planning-todo-repeat-recurring"
                  @click="recurring = true"
                >
                  {{ t('planning.todo.repeatRecurring') }}
                </UButton>
                <UButton
                  size="xs"
                  :variant="!recurring ? 'solid' : 'outline'"
                  :color="!recurring ? 'primary' : 'neutral'"
                  icon="i-lucide-circle-dot"
                  :aria-pressed="!recurring"
                  data-testid="planning-todo-repeat-once"
                  @click="recurring = false"
                >
                  {{ t('planning.todo.repeatOnce') }}
                </UButton>
              </div>
              <p class="text-xs text-muted">{{ t('planning.todo.repeatHint') }}</p>
            </div>
            <p v-if="customError" class="text-xs text-error" data-testid="planning-todo-custom-error">
              {{ customError }}
            </p>
            <div class="flex justify-end">
              <UButton
                type="submit"
                icon="i-lucide-plus"
                :loading="addingCustom"
                :data-testid="'planning-todo-add-custom'"
              >
                {{ t('planning.todo.addCustom') }}
              </UButton>
            </div>
          </form>
        </section>
      </div>
    </template>
  </UModal>
</template>
