<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CodexDrop } from '@/api/codex'
import DatabasePagination from '@/components/DatabasePagination.vue'
import {
  dropRarityColor,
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
      <ul class="space-y-2">
        <li
          v-for="(drop, index) in visibleDrops"
          :key="`${drop.name}-${drop.rarityKey}-${drop.chance}-${drop.source ?? ''}-${index}`"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-default px-3 py-2 text-sm"
          data-testid="codex-drop-row"
        >
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
