<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { VoidTraderItem } from '@/api/worldstate'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'

defineProps<{
  items: VoidTraderItem[]
}>()

const { t } = useI18n()

function priceText(item: VoidTraderItem): string {
  const parts: string[] = []
  if (item.ducats > 0) parts.push(t('worldstate.shops.ducats', { value: item.ducats }))
  if (item.credits > 0) parts.push(t('worldstate.shops.credits', { value: item.credits }))
  return parts.join(' + ')
}
</script>

<template>
  <div class="space-y-2">
    <h4 class="text-sm font-medium text-highlighted">{{ t('worldstate.shops.inventory') }}</h4>
    <ul v-if="items.length" class="grid gap-2 sm:grid-cols-2">
      <li
        v-for="item in items"
        :key="`${item.uniqueName}-${item.name}`"
        class="flex items-center justify-between gap-2 rounded-lg border border-default/70 bg-elevated/20 px-2.5 py-2 text-sm"
      >
        <span class="flex min-w-0 items-center gap-2">
          <WorldStateItemIcon :src="item.iconUrl" :alt="item.name" />
          <span class="min-w-0 truncate text-highlighted" :title="item.name">{{ item.name }}</span>
        </span>
        <span v-if="priceText(item)" class="shrink-0 text-xs tabular-nums text-muted">
          {{ priceText(item) }}
        </span>
      </li>
    </ul>
    <p v-else class="rounded-lg border border-dashed border-default px-3 py-2 text-xs text-muted">
      {{ t('worldstate.shops.inventoryEmpty') }}
    </p>
  </div>
</template>
