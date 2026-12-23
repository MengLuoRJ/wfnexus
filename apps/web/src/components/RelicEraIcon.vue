<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { relicEraClassName, relicEraIconUrl } from '@/lib/relics'

const props = withDefaults(
  defineProps<{
    era: string | null | undefined
  }>(),
  { era: null },
)

const OMNIA_CYCLE: Array<string | null> = ['lith', 'meso', 'neo', 'axi']
const omniaIndex = ref(0)
let timer: number | undefined

const isOmnia = computed(() => props.era === 'omnia')

onMounted(() => {
  if (!isOmnia.value) return
  timer = window.setInterval(() => {
    omniaIndex.value = (omniaIndex.value + 1) % OMNIA_CYCLE.length
  }, 1800)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

const eraClass = computed(() => relicEraClassName(props.era))
const src = computed(() =>
  relicEraIconUrl(isOmnia.value ? OMNIA_CYCLE[omniaIndex.value] : props.era),
)
</script>

<template>
  <img
    :src="src"
    alt=""
    aria-hidden="true"
    draggable="false"
    class="shrink-0 select-none object-contain"
    :class="eraClass"
  />
</template>
