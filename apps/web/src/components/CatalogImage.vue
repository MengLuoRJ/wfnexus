<script setup lang="ts">
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src: string | null
    alt: string
    icon?: string
  }>(),
  { icon: 'i-lucide-image' },
)

const failed = ref(false)

watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <span class="flex items-center justify-center overflow-hidden rounded-xl bg-elevated/70 text-muted">
    <img
      v-if="src && !failed"
      :src="src"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="h-full w-full object-contain p-1"
      @error="failed = true"
    />
    <UIcon v-else :name="icon" class="size-7 opacity-50" />
  </span>
</template>
