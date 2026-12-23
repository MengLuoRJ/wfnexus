<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CodexDrop } from '@/api/codex'
import DatabasePagination from '@/components/DatabasePagination.vue'
import RarityBadge from '@/components/RarityBadge.vue'
import {
  entityLinkTarget,
  formatDropChance,
  pageCountFor,
} from '@/lib/database'
import { CODEX_DROPS_PAGE_SIZE } from '@/lib/codex'

const props = defineProps<{
  drops: CodexDrop[]
}>()

const { t } = useI18n()
const page = ref(1)

watch(
  () => props.drops,
  () => {
    page.value = 1
  },
)

const totalPages = computed(() => pageCountFor(props.drops.length, CODEX_DROPS_PAGE_SIZE))

const visibleDrops = computed(() => {
  const start = (page.value - 1) * CODEX_DROPS_PAGE_SIZE
  return props.drops.slice(start, start + CODEX_DROPS_PAGE_SIZE)
})
</script>

<template>
  <section class="space-y-3" data-testid="codex-drops">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="text-sm font-semibold text-highlighted">
        {{ t('codex.detail.dropsTitle') }}
      </h3>
      <UBadge color="neutral" variant="soft" size="sm">
        {{ t('codex.detail.dropsCount', { count: drops.length }) }}
      </UBadge>
    </div>

    <p
      v-if="drops.length === 0"
      class="rounded-xl border border-dashed border-default px-3 py-4 text-sm text-muted"
      data-testid="codex-drops-empty"
    >
      {{ t('codex.detail.dropsEmpty') }}
    </p>

    <template v-else>
      <p class="text-xs text-muted">{{ t('codex.detail.dropsHint') }}</p>
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="(drop, index) in visibleDrops"
          :key="`${drop.name}-${drop.rarityKey}-${drop.chance}-${drop.source ?? ''}-${index}`"
          class="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-default/40 px-3 py-2.5 text-sm"
          data-testid="codex-drop-row"
        >
          <div class="flex items-start justify-between gap-2">
            <span class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <RouterLink
                v-if="drop.entity"
                :to="entityLinkTarget(drop.entity)"
                class="break-words font-medium text-highlighted underline-offset-2 hover:text-primary hover:underline"
                :title="t('database.drops.viewEntity')"
                data-testid="codex-drop-entity-link"
              >
                {{ drop.name }}
              </RouterLink>
              <span v-else class="break-words font-medium text-highlighted">
                {{ drop.name }}
              </span>
              <UBadge v-if="drop.entity" color="primary" variant="soft" size="sm">
                {{ t(`database.entityKinds.${drop.entity.kind}`) }}
              </UBadge>
            </span>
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
