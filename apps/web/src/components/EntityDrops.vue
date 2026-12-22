<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DropEntry } from '@/api/database'
import DatabasePagination from '@/components/DatabasePagination.vue'
import {
  ENTITY_DROPS_PAGE_SIZE,
  dropRarityColor,
  formatDropChance,
  pageCountFor,
} from '@/lib/database'

const props = defineProps<{
  drops: DropEntry[]
}>()

const { t } = useI18n()
const page = ref(1)

watch(
  () => props.drops,
  () => {
    page.value = 1
  },
)

const totalPages = computed(() => pageCountFor(props.drops.length, ENTITY_DROPS_PAGE_SIZE))

const visibleDrops = computed(() => {
  const start = (page.value - 1) * ENTITY_DROPS_PAGE_SIZE
  return props.drops.slice(start, start + ENTITY_DROPS_PAGE_SIZE)
})
</script>

<template>
  <section class="space-y-3" data-testid="entity-drops">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="text-sm font-semibold text-highlighted">
        {{ t('database.entity.dropsTitle') }}
      </h3>
      <UBadge color="neutral" variant="soft" size="sm">
        {{ t('database.entity.dropsCount', { count: drops.length }) }}
      </UBadge>
    </div>

    <p
      v-if="drops.length === 0"
      class="rounded-xl border border-dashed border-default px-3 py-4 text-sm text-muted"
      data-testid="entity-drops-empty"
    >
      {{ t('database.entity.dropsEmpty') }}
    </p>

    <template v-else>
      <p class="text-xs text-muted">{{ t('database.entity.dropsHint') }}</p>
      <ul class="space-y-2">
        <li
          v-for="(drop, index) in visibleDrops"
          :key="`${drop.place}-${drop.rarityKey}-${drop.chance}-${drop.source ?? ''}-${index}`"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-default px-3 py-2 text-sm"
          data-testid="entity-drop-row"
        >
          <span class="min-w-0 flex-1">
            <span class="block break-words text-toned">{{ drop.place }}</span>
            <span v-if="drop.source" class="mt-0.5 block text-xs text-muted">
              {{ t('database.entity.sourceLabel') }}: {{ drop.source }}
            </span>
          </span>
          <span class="flex shrink-0 items-center gap-2">
            <UBadge :color="dropRarityColor(drop.rarityKey)" variant="soft" size="sm">
              {{ drop.rarity }}
            </UBadge>
            <span class="w-14 text-right font-mono text-xs tabular-nums text-highlighted">
              {{ formatDropChance(drop.chance) }}
            </span>
          </span>
        </li>
      </ul>
      <DatabasePagination :page="page" :total-pages="totalPages" @update:page="page = $event" />
    </template>
  </section>
</template>
