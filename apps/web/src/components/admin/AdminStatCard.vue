<script setup lang="ts">
defineProps<{
  label: string
  value: number | string
  hint?: string
  active?: boolean
}>()

const emit = defineEmits<{
  select: []
}>()
</script>

<template>
  <button
    type="button"
    class="flex min-w-0 flex-col gap-1 rounded-xl border px-4 py-3 text-left transition-colors"
    :class="
      active
        ? 'border-primary/50 bg-primary/10'
        : 'border-default bg-elevated/20 hover:border-primary/30 hover:bg-elevated/40'
    "
    :aria-pressed="active ? 'true' : 'false'"
    @click="emit('select')"
  >
    <span class="truncate text-xs text-muted">{{ label }}</span>
    <span
      class="text-2xl leading-none font-semibold tabular-nums"
      :class="active ? 'text-primary' : 'text-highlighted'"
    >
      {{ value }}
    </span>
    <span v-if="hint" class="truncate text-[11px] text-muted">{{ hint }}</span>
  </button>
</template>
