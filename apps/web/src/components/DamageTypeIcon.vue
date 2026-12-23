<script setup lang="ts">
import { computed } from 'vue'
import { damageIconColor, damageIconUrl, normalizeDamageKey } from '@/lib/damage'

const props = withDefaults(
  defineProps<{
    damageKey: string | null | undefined
    label?: string
    size?: 'sm' | 'md'
  }>(),
  { label: '', size: 'sm' },
)

const normalized = computed(() => normalizeDamageKey(props.damageKey))
const iconUrl = computed(() => damageIconUrl(normalized.value))
const color = computed(() => damageIconColor(normalized.value))
const px = computed(() => (props.size === 'md' ? '18px' : '15px'))
const maskStyle = computed(() => ({
  width: px.value,
  height: px.value,
  backgroundColor: color.value,
  maskImage: iconUrl.value ? `url(${iconUrl.value})` : undefined,
  WebkitMaskImage: iconUrl.value ? `url(${iconUrl.value})` : undefined,
  maskSize: 'contain',
  WebkitMaskSize: 'contain',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
  maskPosition: 'center',
  WebkitMaskPosition: 'center',
}))
</script>

<template>
  <span
    v-if="iconUrl"
    class="inline-block shrink-0"
    :style="maskStyle"
    :title="label || undefined"
    aria-hidden="true"
    data-testid="damage-type-icon"
  />
</template>
