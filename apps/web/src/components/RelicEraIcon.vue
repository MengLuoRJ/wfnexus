<script setup lang="ts">
import { computed } from 'vue'
import { relicEraClassName, relicEraIconUrl } from '@/lib/relics'

const props = withDefaults(
  defineProps<{
    era: string | null | undefined
  }>(),
  { era: null },
)

const eraClass = computed(() => relicEraClassName(props.era))

const iconStyle = computed(() => {
  const url = `url("${relicEraIconUrl(props.era)}")`
  return {
    color: 'var(--era-color)',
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
  <span aria-hidden="true" class="inline-block shrink-0" :class="eraClass" :style="iconStyle" />
</template>
