<script setup lang="ts">
import { computed } from 'vue'
import { rarityClassName, rarityIconUrl } from '@/lib/relics'

const props = defineProps<{
  rarityKey: string
  rarity: string
}>()

const className = computed(() => rarityClassName(props.rarityKey))
const icon = computed(() => rarityIconUrl(props.rarityKey))
</script>

<template>
  <span
    class="rarity-tag"
    :class="className"
    data-testid="drop-rarity-badge"
  >
    <img
      v-if="icon"
      :src="icon"
      alt=""
      aria-hidden="true"
      class="size-4 shrink-0 object-contain"
      data-testid="drop-rarity-icon"
    />
    {{ rarity }}
  </span>
</template>
