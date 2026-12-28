<script setup lang="ts">
import { computed } from 'vue'
import { FACTION_COLORS } from '@/lib/worldstate'

const props = defineProps<{
  icon: string
  label: string
}>()

const color = computed(() => {
  const match = /\/(?:factions|syndicates)\/([a-z0-9-]+)\.(?:webp|png|svg)/i.exec(props.icon)
  return match ? (FACTION_COLORS[match[1]!.toLowerCase()] ?? 'currentColor') : 'currentColor'
})

const iconStyle = computed(() => ({
  backgroundColor: color.value,
  WebkitMaskImage: `url(${props.icon})`,
  maskImage: `url(${props.icon})`,
  WebkitMaskSize: 'contain',
  maskSize: 'contain',
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
  WebkitMaskPosition: 'center',
  maskPosition: 'center',
}))
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full border border-default/70 py-0.5 pr-2 pl-1 text-xs font-medium text-highlighted"
  >
    <span aria-hidden="true" class="size-4 shrink-0" :style="iconStyle" />
    <span class="whitespace-nowrap">{{ label }}</span>
  </span>
</template>
