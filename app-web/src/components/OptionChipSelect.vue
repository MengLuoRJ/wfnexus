<script setup lang="ts">
const props = defineProps<{
  options: Array<{ key: string; label: string }>
  modelValue: string
  testIdPrefix?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

function select(key: string) {
  if (key !== props.modelValue) emit('update:modelValue', key)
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
      :color="modelValue === option.key ? 'primary' : 'neutral'"
      :variant="modelValue === option.key ? 'solid' : 'outline'"
      :aria-pressed="modelValue === option.key"
      :data-testid="testIdPrefix ? `${testIdPrefix}-${option.key}` : undefined"
      @click="select(option.key)"
    >
      {{ option.label }}
    </UButton>
  </div>
</template>
