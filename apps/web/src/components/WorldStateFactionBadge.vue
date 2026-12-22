<script setup lang="ts">
defineProps<{
  icon: string
  label: string
}>()
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/60 py-0.5 pr-2 pl-1 text-xs font-medium text-highlighted"
  >
    <img :src="icon" alt="" class="size-4 shrink-0 rounded-full" />
    <span class="whitespace-nowrap">{{ label }}</span>
  </span>
</template>
