<script setup lang="ts">
import { computed } from 'vue'
import { relicEraIconUrl } from '@/lib/relics'

const props = withDefaults(
  defineProps<{
    era: string | null | undefined
  }>(),
  { era: null },
)

const iconStyle = computed(() => {
  const url = `url("${relicEraIconUrl(props.era)}")`
  return {
    backgroundColor: 'currentColor',
    WebkitMaskImage: url,
    maskImage: url,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  }
})
</script>

<template>
  <span aria-hidden="true" class="inline-block shrink-0" :style="iconStyle" />
</template>
