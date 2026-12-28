<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface ModCardData {
  name: string
  imageUrl?: string | null
  rarityKey?: string | null
  rarity?: string | null
  typeName?: string | null
  polarity?: string | null
  polarityName?: string | null
  baseDrain?: number | null
  fusionLimit?: number | null
  compatName?: string | null
}

const props = withDefaults(
  defineProps<{
    mod: ModCardData
    size?: 'xs' | 'sm' | 'md' | 'lg'
    effectText?: string | null
  }>(),
  { size: 'md', effectText: null },
)

const failed = ref(false)
watch(
  () => props.mod.imageUrl,
  () => {
    failed.value = false
  },
)

interface CardTheme {
  frame: string
  edge: string
  glow: string
  title: string
  accent: string
  panel: string
}

const THEMES: Record<string, CardTheme> = {
  Common: {
    frame:
      'linear-gradient(145deg, #7a4a24 0%, #e2ae72 22%, #8b5a2c 45%, #5d3618 68%, #d9a263 100%)',
    edge: '#3b2311',
    glow: 'rgba(190, 125, 65, 0.45)',
    title: '#f4d7b8',
    accent: '#e0aa6f',
    panel: 'linear-gradient(180deg, rgba(38, 25, 16, 0.96) 0%, rgba(18, 12, 9, 0.99) 100%)',
  },
  Uncommon: {
    frame:
      'linear-gradient(145deg, #4b5867 0%, #e3edf6 22%, #758696 45%, #3a4653 68%, #cfdce8 100%)',
    edge: '#1c242d',
    glow: 'rgba(150, 175, 198, 0.45)',
    title: '#eef4fa',
    accent: '#b9cbdc',
    panel: 'linear-gradient(180deg, rgba(27, 36, 46, 0.96) 0%, rgba(12, 17, 23, 0.99) 100%)',
  },
  Rare: {
    frame:
      'linear-gradient(145deg, #806016 0%, #ffe49a 22%, #b28a32 45%, #5d4410 68%, #efc765 100%)',
    edge: '#3a2a08',
    glow: 'rgba(220, 178, 78, 0.5)',
    title: '#fff0c9',
    accent: '#edc96f',
    panel: 'linear-gradient(180deg, rgba(48, 37, 14, 0.96) 0%, rgba(20, 15, 7, 0.99) 100%)',
  },
  Legendary: {
    frame:
      'linear-gradient(145deg, #c3d6e8 0%, #ffffff 22%, #e6f3ff 44%, #9fb4c8 68%, #f7fcff 100%)',
    edge: '#5a6d80',
    glow: 'rgba(205, 232, 255, 0.65)',
    title: '#ffffff',
    accent: '#e4f2ff',
    panel: 'linear-gradient(180deg, rgba(33, 47, 62, 0.96) 0%, rgba(12, 19, 27, 0.99) 100%)',
  },
  Riven: {
    frame:
      'linear-gradient(145deg, #2d1c4d 0%, #c29bff 22%, #6f45bd 45%, #24143f 68%, #a27beb 100%)',
    edge: '#170d2b',
    glow: 'rgba(160, 115, 240, 0.55)',
    title: '#f0e2ff',
    accent: '#c5a0ff',
    panel: 'linear-gradient(180deg, rgba(29, 20, 50, 0.97) 0%, rgba(12, 8, 22, 0.99) 100%)',
  },
  Archon: {
    frame:
      'linear-gradient(145deg, #5f1111 0%, #ffc16a 20%, #c03426 45%, #4a0c0c 68%, #f2b25c 100%)',
    edge: '#2a0808',
    glow: 'rgba(235, 96, 56, 0.55)',
    title: '#ffe6b5',
    accent: '#ffbf6b',
    panel: 'linear-gradient(180deg, rgba(50, 20, 14, 0.97) 0%, rgba(20, 9, 7, 0.99) 100%)',
  },
  Umbral: {
    frame:
      'linear-gradient(145deg, #2b2924 0%, #d2b276 20%, #4c463a 44%, #191713 66%, #dfbf83 100%)',
    edge: '#17140f',
    glow: 'rgba(205, 170, 105, 0.48)',
    title: '#f6e7c4',
    accent: '#d8b678',
    panel: 'linear-gradient(180deg, rgba(37, 33, 26, 0.97) 0%, rgba(14, 12, 9, 0.99) 100%)',
  },
  Galvanized: {
    frame:
      'linear-gradient(145deg, #13233d 0%, #a9dcff 20%, #2d5b88 44%, #0e1a2e 66%, #76c4ff 100%)',
    edge: '#0a1424',
    glow: 'rgba(96, 178, 245, 0.58)',
    title: '#ecf8ff',
    accent: '#8fd1ff',
    panel: 'linear-gradient(180deg, rgba(15, 28, 46, 0.97) 0%, rgba(7, 12, 21, 0.99) 100%)',
  },
  Aura: {
    frame:
      'linear-gradient(145deg, #6d4a10 0%, #ffe59c 20%, #a87b27 44%, #4c360a 66%, #ecc45f 100%)',
    edge: '#312205',
    glow: 'rgba(225, 184, 82, 0.5)',
    title: '#fff0c9',
    accent: '#edc96f',
    panel: 'linear-gradient(180deg, rgba(46, 36, 13, 0.97) 0%, rgba(18, 13, 6, 0.99) 100%)',
  },
}

const POLARITY_ICONS: Record<string, string> = {
  madurai: '/worldstate/polarity/madurai.webp',
  vazarin: '/worldstate/polarity/vazarin.webp',
  naramon: '/worldstate/polarity/naramon.webp',
  zenurik: '/worldstate/polarity/zenurik.webp',
  unairu: '/worldstate/polarity/unairu.webp',
  penjaga: '/worldstate/polarity/penjaga.webp',
  umbra: '/worldstate/polarity/umbra.webp',
  aura: '/worldstate/polarity/aura.webp',
  stance: '/worldstate/polarity/stance.webp',
  universal: '/worldstate/polarity/universal.webp',
  any: '/worldstate/polarity/universal.webp',
}

const POLARITY_GLYPHS: Record<string, string> = {
  none: '◇',
}

const themeKey = computed(() => {
  const text = `${props.mod.typeName ?? ''} ${props.mod.name}`
  const polarity = (props.mod.polarity ?? '').toLowerCase()
  const compat = (props.mod.compatName ?? '').toUpperCase()
  if (/riven|裂罅/i.test(text)) return 'Riven'
  if (/^(archon|执刑官)/i.test(props.mod.name)) return 'Archon'
  if (/umbral|暗影/i.test(props.mod.name)) return 'Umbral'
  if (/galvanized|镀层/i.test(props.mod.name)) return 'Galvanized'
  if (polarity === 'aura' || compat === 'AURA' || /光环/.test(compat)) return 'Aura'
  return props.mod.rarityKey ?? ''
})

const theme = computed(() => THEMES[themeKey.value] ?? THEMES.Common!)

const polarityIcon = computed(() => {
  const key = (props.mod.polarity ?? '').toLowerCase()
  return POLARITY_ICONS[key] ?? null
})

const polarityGlyph = computed(() => {
  const key = (props.mod.polarity ?? '').toLowerCase()
  return POLARITY_GLYPHS[key] ?? props.mod.polarityName?.slice(0, 1)?.toUpperCase() ?? ''
})

function polarityMaskStyle(url: string, color: string) {
  return {
    backgroundColor: color,
    WebkitMaskImage: `url(${url})`,
    maskImage: `url(${url})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  }
}

const compatibility = computed(() => props.mod.compatName || props.mod.typeName || '')

const costValue = computed(() => {
  const drain = props.mod.baseDrain
  if (drain === null || drain === undefined || drain === 0) return null
  return drain < 0 ? Math.abs(drain) : drain
})

const ornamentCount = computed(() => {
  if (themeKey.value === 'Archon' || themeKey.value === 'Umbral') return 5
  if (themeKey.value === 'Legendary') return 4
  return 3
})

const rankDots = computed(() => {
  const limit = props.mod.fusionLimit
  if (limit === null || limit === undefined || limit < 0) return 0
  return Math.min(Math.trunc(limit) + 1, 11)
})

const widthClass = computed(() => {
  if (props.size === 'xs') return 'w-14'
  if (props.size === 'sm') return 'w-[6.4rem]'
  if (props.size === 'lg') return 'w-56 sm:w-64'
  return 'w-40'
})

const titleClass = computed(() =>
  props.size === 'xs'
    ? 'text-[6.5px] leading-[8px]'
    : props.size === 'sm'
      ? 'text-[8.5px] leading-3'
      : props.size === 'lg'
        ? 'text-[13px] leading-4'
        : 'text-[10px] leading-3.5',
)

const metaClass = computed(() =>
  props.size === 'xs'
    ? 'text-[5.5px]'
    : props.size === 'sm'
      ? 'text-[7px]'
      : props.size === 'lg'
        ? 'text-[9px]'
        : 'text-[7.5px]',
)

const costClass = computed(() =>
  props.size === 'xs'
    ? 'text-[6.5px]'
    : props.size === 'sm'
      ? 'text-[8px]'
      : props.size === 'lg'
        ? 'text-xs'
        : 'text-[9px]',
)

const polaritySizeClass = computed(() =>
  props.size === 'xs'
    ? 'size-[6px]'
    : props.size === 'sm'
      ? 'size-[8px]'
      : props.size === 'lg'
        ? 'size-[12px]'
        : 'size-[9px]',
)

const frameClass = computed(() =>
  props.size === 'xs' ? 'rounded-[7px] p-[3px]' : 'rounded-[11px] p-[4.5px]',
)
const innerRadiusClass = computed(() => (props.size === 'xs' ? 'rounded-[4px]' : 'rounded-[6px]'))
const panelClass = computed(() =>
  props.size === 'xs' ? 'px-0.5 pt-1 pb-1.5' : 'px-1.5 pt-1.5 pb-2',
)
const titlePaddingClass = computed(() => (props.size === 'xs' ? 'px-0.5' : ''))
const compatibilityClass = computed(() =>
  props.size === 'xs'
    ? 'mt-0.5 px-1.5 py-0'
    : 'mx-auto mt-1.5 inline-flex max-w-[94%] items-center justify-center px-3 py-[1px]',
)
const rankDotsClass = computed(() => (props.size === 'xs' ? 'mt-1 gap-[2.5px]' : 'mt-2 gap-[4px]'))
const rankDotSizeClass = computed(() => (props.size === 'xs' ? 'size-[2.5px]' : 'size-[4.5px]'))

const showEffect = computed(
  () => props.size !== 'xs' && props.size !== 'sm' && Boolean(props.effectText),
)
</script>

<template>
  <div
    class="mod-card relative shrink-0 select-none"
    :class="widthClass"
    :style="{ '--frame-glow': theme.glow }">
    <div
      class="relative"
      :class="frameClass"
      :style="{
        background: theme.frame,
        boxShadow: `0 10px 22px -12px ${theme.glow}, 0 2px 6px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.3), inset 0 0 0 2px rgba(0,0,0,0.2)`,
      }">
      <div
        class="pointer-events-none absolute left-1/2 z-10 flex -translate-x-1/2 items-center"
        :class="size === 'xs' ? '-top-[3px] gap-[2px]' : '-top-[4px] gap-[3px]'">
        <template v-if="themeKey === 'Galvanized'">
          <span
            class="rounded-full bg-cyan-200"
            :class="size === 'xs' ? 'size-[5px]' : 'size-[7px]'"
            style="box-shadow: 0 0 6px rgba(125, 211, 252, 0.95)" />
        </template>
        <template v-else-if="themeKey === 'Aura'">
          <span
            class="flex items-center justify-center rounded-full"
            :class="size === 'xs' ? 'size-[12px]' : 'size-[18px]'"
            :style="{
              backgroundColor: '#1a1408',
              boxShadow: `0 0 0 1px ${theme.accent}, 0 0 6px ${theme.glow}`,
            }">
            <span
              aria-hidden="true"
              :class="size === 'xs' ? 'size-[7px]' : 'size-[11px]'"
              :style="polarityMaskStyle('/worldstate/polarity/aura.webp', theme.accent)" />
          </span>
        </template>
        <template v-else>
          <span
            v-for="index in ornamentCount"
            :key="index"
            class="rotate-45"
            :class="size === 'xs' ? 'size-[2.5px]' : 'size-[4px]'"
            :style="{ backgroundColor: theme.accent, boxShadow: `0 0 4px ${theme.glow}` }" />
        </template>
      </div>

      <div
        class="relative overflow-hidden border bg-[#0b0f15]"
        :class="innerRadiusClass"
        :style="{ borderColor: theme.edge, boxShadow: `inset 0 0 0 1px ${theme.accent}33` }">
        <div class="relative aspect-square overflow-hidden">
          <img
            v-if="mod.imageUrl && !failed"
            :src="mod.imageUrl"
            :alt="mod.name"
            loading="lazy"
            decoding="async"
            class="h-full w-full object-cover"
            @error="failed = true" />
          <span v-else class="flex h-full w-full items-center justify-center text-muted">
            <UIcon name="i-tabler-sparkles" class="size-6 opacity-50" />
          </span>
          <div
            class="pointer-events-none absolute inset-0"
            style="
              background: linear-gradient(
                180deg,
                rgba(0, 0, 0, 0.38) 0%,
                transparent 26%,
                transparent 74%,
                rgba(0, 0, 0, 0.32) 100%
              );
            " />

          <div
            v-if="costValue !== null"
            class="absolute flex items-center font-mono font-bold tabular-nums"
            :class="[
              costClass,
              size === 'xs'
                ? 'top-[1.5px] right-[1.5px] gap-[2px] px-1 py-0'
                : 'top-[3px] right-[3px] gap-[3px] px-1.5 py-[1px]',
            ]"
            :style="{
              color: theme.title,
              background: 'rgba(8, 12, 18, 0.9)',
              clipPath: 'polygon(0 0, 100% 0, 100% 68%, 82% 100%, 0 100%, 0 26%)',
              boxShadow: `inset 0 0 0 1px ${theme.accent}99, 0 2px 5px rgba(0,0,0,0.5)`,
              paddingRight: size === 'xs' ? '6px' : '10px',
            }"
            :title="mod.polarityName ?? undefined">
            <span>{{ costValue }}</span>
            <span
              v-if="polarityIcon"
              aria-hidden="true"
              :class="polaritySizeClass"
              :style="polarityMaskStyle(polarityIcon, theme.title)" />
            <span v-else-if="polarityGlyph" class="opacity-90">{{ polarityGlyph }}</span>
          </div>
        </div>

        <div
          class="relative text-center"
          :class="panelClass"
          :style="{
            background: `repeating-linear-gradient(120deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 5px), ${theme.panel}`,
            borderTop: `1px solid ${theme.accent}66`,
            boxShadow: `inset 0 1px 0 ${theme.accent}22`,
          }">
          <div
            class="truncate font-semibold tracking-wide"
            :class="[titleClass, titlePaddingClass]"
            :style="{ color: theme.title, textShadow: '0 1px 2px rgba(0,0,0,0.85)' }"
            :title="mod.name">
            {{ mod.name }}
          </div>

          <p
            v-if="showEffect"
            class="mt-1 line-clamp-2 text-[10px] leading-3.5 text-white/85"
            :title="effectText ?? undefined">
            {{ effectText }}
          </p>

          <div
            v-if="compatibility"
            class="inline-flex items-center justify-center font-bold"
            :class="[
              metaClass,
              compatibilityClass,
              /[\u4e00-\u9fff]/.test(compatibility)
                ? 'tracking-normal'
                : 'uppercase tracking-wider',
            ]"
            :style="{
              color: theme.title,
              background: 'rgba(6, 10, 15, 0.92)',
              clipPath:
                size === 'xs'
                  ? 'polygon(4% 0, 96% 0, 100% 50%, 96% 100%, 4% 100%, 0 50%)'
                  : 'polygon(7% 0, 93% 0, 100% 50%, 93% 100%, 7% 100%, 0 50%)',
              boxShadow: `inset 0 0 0 1px ${theme.accent}88`,
            }">
            <span class="truncate">{{ compatibility }}</span>
          </div>

          <div
            v-if="rankDots > 0"
            class="relative flex items-center justify-center py-[1px]"
            :class="rankDotsClass">
            <span
              class="absolute left-[16%] right-[16%] top-1/2 h-px -translate-y-1/2"
              style="
                background: linear-gradient(
                  90deg,
                  transparent,
                  rgba(103, 232, 249, 0.55),
                  transparent
                );
              " />
            <span
              v-for="index in rankDots"
              :key="index"
              class="relative rounded-full bg-cyan-300"
              :class="rankDotSizeClass"
              style="box-shadow: 0 0 5px rgba(103, 232, 249, 0.95)" />
          </div>
        </div>
      </div>

      <div
        class="pointer-events-none absolute inset-x-[14%] -bottom-[2px] rounded-b-[4px]"
        :class="size === 'xs' ? 'h-[2px]' : 'h-[3px]'"
        :style="{ background: theme.frame, opacity: 0.9 }" />
    </div>
  </div>
</template>
