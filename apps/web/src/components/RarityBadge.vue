<script setup lang="ts">
import { computed } from 'vue'
import { dropRarityColor } from '@/lib/database'
import { rarityIconUrl } from '@/lib/relics'

const props = defineProps<{
  rarityKey: string
  rarity: string
}>()

const color = computed(() => dropRarityColor(props.rarityKey))
const icon = computed(() => rarityIconUrl(props.rarityKey))
</script>

<template>
  <UBadge :color="color" variant="soft" size="sm" class="gap-1">
    <img
      v-if="icon"
      :src="icon"
      alt=""
      aria-hidden="true"
      class="size-3.5 shrink-0 object-contain"
      data-testid="drop-rarity-icon"
    />
    {{ rarity }}
  </UBadge>
</template>
