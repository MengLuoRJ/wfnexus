<script setup lang="ts">
import { computed } from 'vue'
import type { GamedataEntityRef } from '@/api/gamedata'
import { gamedataEntityRoute } from '@/lib/gamedata'

const props = defineProps<{
  entity: GamedataEntityRef | null | undefined
  label: string
}>()

const to = computed(() => gamedataEntityRoute(props.entity))
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-1">
    <RouterLink
      v-if="to"
      :to="to"
      class="min-w-0 break-words font-medium text-primary underline-offset-2 hover:underline"
      data-testid="gamedata-entity-link"
      :data-module="entity?.module"
      :data-kind="entity?.kind"
      :data-entity-id="entity?.id"
    >
      {{ label }}
    </RouterLink>
    <span v-else class="min-w-0 break-words text-toned" data-testid="gamedata-entity-text">
      {{ label }}
    </span>
  </span>
</template>
