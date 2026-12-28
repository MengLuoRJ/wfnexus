<script setup lang="ts">
export interface CodexPillOption {
  key: string
  label: string
  count?: number
}

const props = withDefaults(
  defineProps<{
    modelValue: string | null
    options: CodexPillOption[]
    allLabel: string
    allCount?: number
    label: string
    testIdPrefix: string
  }>(),
  { allCount: undefined },
)

const emit = defineEmits<{
  'update:modelValue': [value: string | null]
}>()

function slug(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
}

function optionTestId(key: string): string {
  return `${props.testIdPrefix}-${slug(key)}`
}
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-1.5"
    role="group"
    :aria-label="label"
    :data-testid="`${testIdPrefix}-group`"
  >
    <button
      type="button"
      class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
      :class="
        modelValue === null
          ? 'border-primary bg-primary/15 text-primary'
          : 'border-default bg-elevated/30 text-muted hover:border-primary/40 hover:text-highlighted'
      "
      :aria-pressed="modelValue === null"
      :data-testid="`${testIdPrefix}-all`"
      @click="emit('update:modelValue', null)"
    >
      <span>{{ allLabel }}</span>
      <span v-if="allCount !== undefined" class="tabular-nums opacity-70">{{ allCount }}</span>
    </button>
    <button
      v-for="option in options"
      :key="option.key"
      type="button"
      class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
      :class="
        modelValue === option.key
          ? 'border-primary bg-primary/15 text-primary'
          : 'border-default bg-elevated/30 text-muted hover:border-primary/40 hover:text-highlighted'
      "
      :aria-pressed="modelValue === option.key"
      :data-testid="optionTestId(option.key)"
      @click="emit('update:modelValue', option.key)"
    >
      <span>{{ option.label }}</span>
      <span v-if="option.count !== undefined" class="tabular-nums opacity-70">
        {{ option.count }}
      </span>
    </button>
  </div>
</template>
