<script setup lang="ts">
withDefaults(defineProps<{ label?: string; compact?: boolean }>(), { label: '', compact: false })
</script>

<template>
  <div
    class="flex items-center justify-center gap-2 text-xs text-muted"
    :class="compact ? 'py-6' : 'py-12'">
    <UIcon name="i-tabler-loader-2" class="size-4 animate-spin" />
    <span>{{ label }}</span>
  </div>
</template>
