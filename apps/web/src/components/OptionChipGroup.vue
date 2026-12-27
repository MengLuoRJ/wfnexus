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
    <UButton
      v-for="option in options"
      :key="option.key"
      type="button"
      size="xs"
      class="rounded-full font-medium"
      :color="modelValue.includes(option.key) ? 'primary' : 'neutral'"
      :variant="modelValue.includes(option.key) ? 'solid' : 'outline'"
      :aria-pressed="modelValue.includes(option.key)"
      :data-testid="testIdPrefix ? `${testIdPrefix}-${option.key}` : undefined"
      @click="toggle(option.key)"
    >
      {{ option.label }}
    </UButton>
  </div>
</template>
