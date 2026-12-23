<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DropEntry } from '@/api/database'
import DatabasePagination from '@/components/DatabasePagination.vue'
import RarityBadge from '@/components/RarityBadge.vue'
import RelicEraIcon from '@/components/RelicEraIcon.vue'
import {
  ENTITY_DROPS_PAGE_SIZE,
  formatDropChance,
  pageCountFor,
} from '@/lib/database'

const props = withDefaults(
  defineProps<{
    drops: DropEntry[]
    sourceNote?: string | null
  }>(),
  { sourceNote: null },
)
const hasDrops = computed(() => props.drops.length > 0)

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
        {{ hasDrops ? t('database.entity.dropsTitle') : t('database.entity.sourceTitle') }}
      </h3>
      <UBadge v-if="hasDrops" color="neutral" variant="soft" size="sm">
        {{ t('database.entity.dropsCount', { count: drops.length }) }}
      </UBadge>
    </div>

    <p
      v-if="!hasDrops"
      class="rounded-xl border border-dashed border-default px-3 py-4 text-sm text-muted"
      data-testid="entity-drops-empty"
    >
      {{ sourceNote || t('database.entity.sourceEmpty') }}
    </p>

    <template v-else>
      <p class="text-xs text-muted">{{ t('database.entity.dropsHint') }}</p>
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="(drop, index) in visibleDrops"
          :key="`${drop.place}-${drop.rarityKey}-${drop.chance}-${drop.source ?? ''}-${index}`"
          class="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-default/40 px-3 py-2.5 text-sm"
          data-testid="entity-drop-row"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 flex-1 items-start gap-2">
              <RelicEraIcon
                v-if="drop.relicEra"
                :era="drop.relicEra"
                class="mt-0.5 size-5"
              />
              <RouterLink
                v-if="drop.codexEntryId"
                :to="{ name: 'codex-enemies', query: { entry: drop.codexEntryId } }"
                class="min-w-0 break-words font-medium leading-5 text-highlighted underline-offset-2 hover:text-primary hover:underline"
                data-testid="entity-drop-codex-link"
              >
                {{ drop.place }}
              </RouterLink>
              <span v-else class="min-w-0 break-words font-medium leading-5 text-highlighted">
                {{ drop.place }}
              </span>
            </div>
            <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
              {{ formatDropChance(drop.chance) }}
            </span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <RarityBadge :rarity-key="drop.rarityKey" :rarity="drop.rarity" />
            <span
              v-if="drop.source"
              class="inline-flex max-w-full items-center gap-1 rounded-md bg-elevated/70 px-1.5 py-0.5 text-xs text-muted"
            >
              <span class="shrink-0">{{ t('database.entity.sourceLabel') }}:</span>
              <span class="min-w-0 break-words text-toned">{{ drop.source }}</span>
            </span>
          </div>
        </div>
      </div>
      <DatabasePagination :page="page" :total-pages="totalPages" @update:page="page = $event" />
    </template>
  </section>
</template>
