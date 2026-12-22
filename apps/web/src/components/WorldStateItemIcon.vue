<script setup lang="ts">
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src?: string | null
    alt: string
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { src: null, size: 'sm' },
)

const failed = ref(false)

watch(
  () => props.src,
  () => {
    failed.value = false
  },
)

const boxClass = {
  sm: 'size-7 rounded-md',
  md: 'size-10 rounded-lg',
  lg: 'size-14 rounded-xl',
}[props.size]

const iconClass = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-7',
}[props.size]
</script>

<template>
  <span
    class="flex shrink-0 items-center justify-center overflow-hidden bg-elevated/70 text-muted"
    :class="boxClass"
  >
    <img
      v-if="src && !failed"
      :src="src"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="h-full w-full object-contain p-0.5"
      @error="failed = true"
    />
    <UIcon v-else name="i-lucide-image" class="opacity-40" :class="iconClass" />
  </span>
</template>
