<script setup lang="ts">
const props = defineProps<{
  options: Array<{ key: string; label: string }>
  modelValue: string[]
  testIdPrefix?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: string[]): void
}>()

function toggle(key: string) {
  const current = props.modelValue
  const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="flex flex-wrap gap-1.5" role="group">
    <button
      v-for="option in options"
      :key="option.key"
      type="button"
      class="rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
      :class="
        modelValue.includes(option.key)
          ? 'border-primary bg-primary text-inverted shadow-sm'
          : 'border-default bg-elevated/50 text-toned hover:border-primary/40 hover:text-highlighted'
      "
      :aria-pressed="modelValue.includes(option.key)"
      :data-testid="testIdPrefix ? `${testIdPrefix}-${option.key}` : undefined"
      @click="toggle(option.key)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
