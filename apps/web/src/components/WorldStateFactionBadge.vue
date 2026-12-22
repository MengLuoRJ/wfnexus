<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  icon: string
  label: string
}>()

const COLORS: Record<string, string> = {
  grineer: '#d9534f',
  corpus: '#4a90e2',
  infested: '#5fb85f',
  narmer: '#e0a53a',
  corrupted: '#c9a227',
  orokin: '#d4af37',
  murmur: '#9b7ede',
  scaldra: '#e2703a',
  techrot: '#7ac74f',
  forax: '#d96c4f',
  sentient: '#b48cf2',
  crossfire: '#8892a0',
  unknown: '#94a3b8',
  arbiters: '#d4af37',
  suda: '#38bdf8',
  loka: '#4ade80',
  perrin: '#22c55e',
  veil: '#ef4444',
  meridian: '#60a5fa',
  neutral: '#94a3b8',
}

const color = computed(() => {
  const match = /\/(?:factions|syndicates)\/([a-z0-9-]+)\.png/i.exec(props.icon)
  return match ? (COLORS[match[1]!.toLowerCase()] ?? 'currentColor') : 'currentColor'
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
