<script setup lang="ts">
withDefaults(
  defineProps<{ icon?: string; title: string; description?: string; compact?: boolean }>(),
  {
    icon: 'i-tabler-inbox',
    description: '',
    compact: false,
  },
)
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-2 text-center"
    :class="compact ? 'py-6' : 'py-12'">
    <div class="flex size-10 items-center justify-center rounded-full bg-elevated text-muted">
      <UIcon :name="icon" class="size-5" />
    </div>
    <p class="text-sm font-medium text-default">{{ title }}</p>
    <p v-if="description" class="max-w-md text-xs leading-relaxed text-muted">{{ description }}</p>
    <div v-if="$slots.default" class="mt-1">
      <slot />
    </div>
  </div>
</template>
