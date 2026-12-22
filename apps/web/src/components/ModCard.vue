<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface ModCardData {
  name: string
  imageUrl?: string | null
  rarityKey?: string | null
  rarity?: string | null
  typeName?: string | null
  polarityName?: string | null
  baseDrain?: number | null
  fusionLimit?: number | null
  compatName?: string | null
}

const props = withDefaults(
  defineProps<{
    mod: ModCardData
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const failed = ref(false)
watch(
  () => props.mod.imageUrl,
  () => {
    failed.value = false
  },
)

interface CardTheme {
  border: string
  glow: string
  background: string
  title: string
  accent: string
  footer: string
}

const THEMES: Record<string, CardTheme> = {
  Common: {
    border: '#9a6b45',
    glow: 'rgba(154, 107, 69, 0.45)',
    background:
      'linear-gradient(160deg, #3a2a1e 0%, #1f1712 45%, #2a1f18 100%)',
    title: '#f0d2b4',
    accent: '#c98a54',
    footer: '#d8b08a',
  },
  Uncommon: {
    border: '#8e9eae',
    glow: 'rgba(142, 158, 174, 0.45)',
    background:
      'linear-gradient(160deg, #27313b 0%, #151b21 45%, #202a33 100%)',
    title: '#e6eef7',
    accent: '#9fb4c8',
    footer: '#c3d2e1',
  },
  Rare: {
    border: '#c9a545',
    glow: 'rgba(201, 165, 69, 0.48)',
    background:
      'linear-gradient(160deg, #3d3218 0%, #1f1a0d 45%, #2e2612 100%)',
    title: '#ffe8a8',
    accent: '#e0b956',
    footer: '#f2d68a',
  },
  Legendary: {
    border: '#c79bff',
    glow: 'rgba(199, 155, 255, 0.5)',
    background:
      'linear-gradient(160deg, #2e2344 0%, #171126 45%, #261b3a 100%)',
    title: '#efe0ff',
    accent: '#c79bff',
    footer: '#e1ccff',
  },
}

const theme = computed(() => THEMES[props.mod.rarityKey ?? ''] ?? THEMES.Common!)

const rankDots = computed(() => {
  const limit = props.mod.fusionLimit
  if (limit === null || limit === undefined || limit < 0) return 0
  return Math.min(Math.trunc(limit) + 1, 11)
})

const widthClass = computed(() => {
  if (props.size === 'sm') return 'w-24'
  if (props.size === 'lg') return 'w-56 sm:w-64'
  return 'w-40'
})

const titleClass = computed(() =>
  props.size === 'sm' ? 'text-[9px] leading-3' : props.size === 'lg' ? 'text-xs' : 'text-[11px]',
)

const metaClass = computed(() =>
  props.size === 'sm' ? 'text-[8px]' : props.size === 'lg' ? 'text-[11px]' : 'text-[9px]',
)
</script>

<template>
  <div
    class="relative shrink-0 select-none overflow-hidden rounded-xl border-2"
    :class="widthClass"
    :style="{
      borderColor: theme.border,
      background: theme.background,
      boxShadow: `0 6px 18px -8px ${theme.glow}, inset 0 0 0 1px rgba(255,255,255,0.06)`,
    }"
    data-testid="mod-card-visual"
  >
    <div
      class="flex items-center justify-between gap-1 border-b px-2 py-1"
      :style="{ borderColor: `${theme.border}66`, background: 'rgba(0,0,0,0.25)' }"
    >
      <span
        class="min-w-0 truncate font-semibold tracking-wide"
        :class="titleClass"
        :style="{ color: theme.title }"
      >
        {{ mod.name }}
      </span>
      <span
        v-if="mod.baseDrain !== null && mod.baseDrain !== undefined"
        class="shrink-0 font-mono font-bold tabular-nums"
        :class="metaClass"
        :style="{ color: theme.accent }"
      >
        {{ mod.baseDrain }}
      </span>
    </div>

    <div class="relative mx-1.5 mt-1.5 aspect-square overflow-hidden rounded-md border border-black/40 bg-default/70">
      <img
        v-if="mod.imageUrl && !failed"
        :src="mod.imageUrl"
        :alt="mod.name"
        loading="lazy"
        decoding="async"
        class="h-full w-full object-cover"
        @error="failed = true"
      />
      <span v-else class="flex h-full w-full items-center justify-center text-muted">
        <UIcon name="i-lucide-sparkles" class="size-6 opacity-50" />
      </span>
    </div>

    <div class="px-1.5 pt-1.5 pb-1.5 text-center">
      <div v-if="rankDots > 0" class="flex items-center justify-center gap-0.5">
        <span
          v-for="index in rankDots"
          :key="index"
          class="size-1.5 rounded-full"
          :style="{ backgroundColor: theme.accent }"
        />
      </div>
      <div
        class="mt-1 flex items-center justify-between gap-1"
        :class="metaClass"
        :style="{ color: theme.footer }"
      >
        <span class="min-w-0 truncate">{{ mod.typeName }}</span>
        <span v-if="mod.polarityName" class="shrink-0 opacity-90">{{ mod.polarityName }}</span>
      </div>
    </div>
  </div>
</template>
