<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TodoCategory } from '@/api/todos'
import { type SystemTask } from '@/lib/todos'

type DialogTab = TodoCategory | 'custom'
type CustomCycle = 'none' | 'daily' | 'weekly'

const TABS: Array<{ key: DialogTab; icon: string }> = [
  { key: 'daily', icon: 'i-lucide-sun' },
  { key: 'weekly', icon: 'i-lucide-calendar-days' },
  { key: 'limited', icon: 'i-lucide-hourglass' },
  { key: 'custom', icon: 'i-lucide-square-pen' },
]

const CUSTOM_CYCLES: Array<{ key: CustomCycle; icon: string }> = [
  { key: 'none', icon: 'i-lucide-circle-slash' },
  { key: 'daily', icon: 'i-lucide-sun' },
  { key: 'weekly', icon: 'i-lucide-calendar-days' },
]

const props = defineProps<{
  initialCategory: DialogTab
  systemTasks: SystemTask[]
  addedSourceKeys: string[]
  addedSystemModes: Record<string, boolean>
  addingSourceKey: string | null
  addingCustom: boolean
}>()

const emit = defineEmits<{
  'add-system': [task: SystemTask, recurring: boolean]
  'add-custom': [
    input: {
      category: TodoCategory
      recurring: boolean
      title: string
      note: string | null
      quantity: number
    },
  ]
}>()

const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()

const tab = ref<DialogTab>(props.initialCategory)
const systemRecurring = ref(true)
const customCycle = ref<CustomCycle>('none')
const customRecurring = ref(true)
const title = ref('')
const quantity = ref('1')
const note = ref('')
const customError = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return
  tab.value = props.initialCategory
  systemRecurring.value = true
  customCycle.value = 'none'
  customRecurring.value = true
  title.value = ''
  quantity.value = '1'
  note.value = ''
  customError.value = ''
})

const addedSet = computed(() => new Set(props.addedSourceKeys))

const categoryTasks = computed(() =>
  tab.value === 'custom'
    ? []
    : props.systemTasks.filter((task) => task.category === tab.value),
)

function tabLabel(key: DialogTab): string {
  if (key === 'custom') return t('planning.todo.customTitle')
  return t(`todos.system.categories.${key}`)
}

function cycleLabel(key: CustomCycle): string {
  if (key === 'none') return t('planning.todo.cycleNone')
  if (key === 'daily') return t('todos.system.categories.daily')
  return t('todos.system.categories.weekly')
}

function handleAddCustom() {
  customError.value = ''
  const trimmedTitle = title.value.trim()
  if (!trimmedTitle) {
    customError.value = t('todos.errors.titleRequired')
    return
  }
  const parsedQuantity = Number(quantity.value)
  if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1 || parsedQuantity > 999) {
    customError.value = t('crafting.plan.quantityInvalid')
    return
  }
  const trimmedNote = note.value.trim()
  const category: TodoCategory = customCycle.value === 'none' ? 'limited' : customCycle.value
  emit('add-custom', {
    category,
    recurring: category === 'limited' ? false : customRecurring.value,
    title: trimmedTitle,
    note: trimmedNote || null,
    quantity: parsedQuantity,
  })
  title.value = ''
  quantity.value = '1'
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
            v-for="item in TABS"
            :key="item.key"
            size="sm"
            :variant="tab === item.key ? 'solid' : 'outline'"
            :color="tab === item.key ? 'primary' : 'neutral'"
            :icon="item.icon"
            :aria-selected="tab === item.key"
            :data-testid="`planning-todo-cat-${item.key}`"
            @click="tab = item.key"
          >
            {{ tabLabel(item.key) }}
          </UButton>
        </div>

        <template v-if="tab !== 'custom'">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('planning.todo.systemRepeatLabel') }}
            </p>
            <div class="flex flex-wrap items-center gap-1.5" role="group">
              <UButton
                size="xs"
                :variant="systemRecurring ? 'solid' : 'outline'"
                :color="systemRecurring ? 'primary' : 'neutral'"
                icon="i-lucide-repeat"
                :aria-pressed="systemRecurring"
                data-testid="planning-todo-system-repeat-recurring"
                @click="systemRecurring = true"
              >
                {{ t('planning.todo.repeatRecurring') }}
              </UButton>
              <UButton
                size="xs"
                :variant="!systemRecurring ? 'solid' : 'outline'"
                :color="!systemRecurring ? 'primary' : 'neutral'"
                icon="i-lucide-circle-dot"
                :aria-pressed="!systemRecurring"
                data-testid="planning-todo-system-repeat-once"
                @click="systemRecurring = false"
              >
                {{ t('planning.todo.repeatOnce') }}
              </UButton>
            </div>
            <p class="text-xs text-muted">{{ t('planning.todo.systemRepeatHint') }}</p>
            <p v-if="tab === 'limited'" class="text-xs text-muted">
              {{ t('planning.todo.limitedHint') }}
            </p>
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
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p class="break-words text-sm font-medium text-highlighted">{{ task.title }}</p>
                    <UBadge
                      v-if="addedSet.has(task.sourceKey)"
                      color="neutral"
                      variant="soft"
                      size="xs"
                    >
                      {{
                        addedSystemModes[task.sourceKey]
                          ? t('planning.todo.recurringBadge')
                          : t('planning.todo.singleBadge')
                      }}
                    </UBadge>
                  </div>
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
                  @click="emit('add-system', task, systemRecurring)"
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
        </template>

        <section v-else class="space-y-2">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('planning.todo.customTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">{{ t('planning.todo.customHint') }}</p>
          </div>
          <form class="space-y-3" novalidate @submit.prevent="handleAddCustom">
            <div class="grid gap-2 sm:grid-cols-[1.2fr_5rem_1fr]">
              <UInput
                v-model="title"
                :placeholder="t('todos.custom.titlePlaceholder')"
                :aria-label="t('todos.custom.titleLabel')"
                maxlength="120"
                class="w-full"
                data-testid="planning-todo-title"
              />
              <UInput
                v-model="quantity"
                type="number"
                min="1"
                max="999"
                :aria-label="t('planning.todo.quantityLabel')"
                class="w-full"
                data-testid="planning-todo-quantity"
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
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-muted">
                {{ t('planning.todo.customCycleLabel') }}
              </p>
              <div class="flex flex-wrap items-center gap-1.5" role="group">
                <UButton
                  v-for="item in CUSTOM_CYCLES"
                  :key="item.key"
                  size="xs"
                  :variant="customCycle === item.key ? 'solid' : 'outline'"
                  :color="customCycle === item.key ? 'primary' : 'neutral'"
                  :icon="item.icon"
                  :aria-pressed="customCycle === item.key"
                  :data-testid="`planning-todo-cycle-${item.key}`"
                  @click="customCycle = item.key"
                >
                  {{ cycleLabel(item.key) }}
                </UButton>
              </div>
            </div>
            <div v-if="customCycle !== 'none'" class="space-y-1.5">
              <p class="text-xs font-medium text-muted">{{ t('planning.todo.repeatLabel') }}</p>
              <div class="flex flex-wrap items-center gap-1.5" role="group">
                <UButton
                  size="xs"
                  :variant="customRecurring ? 'solid' : 'outline'"
                  :color="customRecurring ? 'primary' : 'neutral'"
                  icon="i-lucide-repeat"
                  :aria-pressed="customRecurring"
                  data-testid="planning-todo-repeat-recurring"
                  @click="customRecurring = true"
                >
                  {{ t('planning.todo.repeatRecurring') }}
                </UButton>
                <UButton
                  size="xs"
                  :variant="!customRecurring ? 'solid' : 'outline'"
                  :color="!customRecurring ? 'primary' : 'neutral'"
                  icon="i-lucide-circle-dot"
                  :aria-pressed="!customRecurring"
                  data-testid="planning-todo-repeat-once"
                  @click="customRecurring = false"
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
                data-testid="planning-todo-add-custom"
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
