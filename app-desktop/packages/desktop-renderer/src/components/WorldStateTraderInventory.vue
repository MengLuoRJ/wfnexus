<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { VoidTraderItem } from '@/api/worldstate'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'

defineProps<{
  items: VoidTraderItem[]
  title?: string
}>()

const { t } = useI18n()
const DUCAT_ICON = '/worldstate/rewards/ducat.webp'
const CREDITS_ICON = '/worldstate/rewards/credits.webp'
const REGAL_AYA_ICON = '/worldstate/rewards/regal-aya.webp'
const AYA_ICON = '/worldstate/rewards/aya.webp'

function formatNumber(value: number): string {
  return value.toLocaleString()
}
</script>

<template>
  <div class="space-y-2">
    <h4 class="text-sm font-medium text-highlighted">
      {{ title ?? t('worldstate.shops.inventory') }}
    </h4>
    <ul v-if="items.length" class="grid gap-2 sm:grid-cols-2">
      <li
        v-for="item in items"
        :key="`${item.uniqueName}-${item.name}`"
        class="flex items-center justify-between gap-2 rounded-lg border border-default/70 bg-elevated/20 px-2.5 py-2 text-sm">
        <span class="flex min-w-0 items-center gap-2">
          <WorldStateItemIcon :src="item.iconUrl" :alt="item.name" />
          <span class="min-w-0 truncate text-highlighted" :title="item.name">{{ item.name }}</span>
        </span>
        <span
          class="flex shrink-0 flex-wrap items-center justify-end gap-1 text-xs tabular-nums text-muted">
          <span v-if="(item.regalAya ?? 0) > 0" class="inline-flex items-center gap-1">
            <img :src="REGAL_AYA_ICON" alt="" class="size-4 object-contain" />
            <span>
              {{ t('worldstate.shops.regalAya', { value: formatNumber(item.regalAya ?? 0) }) }}
            </span>
          </span>
          <span v-if="(item.regalAya ?? 0) > 0 && (item.aya ?? 0) > 0" class="text-muted">+</span>
          <span v-if="(item.aya ?? 0) > 0" class="inline-flex items-center gap-1">
            <img :src="AYA_ICON" alt="" class="size-4 object-contain" />
            <span>{{ t('worldstate.shops.aya', { value: formatNumber(item.aya ?? 0) }) }}</span>
          </span>
          <span v-if="item.ducats > 0" class="inline-flex items-center gap-1">
            <img :src="DUCAT_ICON" alt="" class="size-4 object-contain" />
            <span>{{ t('worldstate.shops.ducats', { value: formatNumber(item.ducats) }) }}</span>
          </span>
          <span v-if="item.ducats > 0 && item.credits > 0" class="text-muted">+</span>
          <span v-if="item.credits > 0" class="inline-flex items-center gap-1">
            <img :src="CREDITS_ICON" alt="" class="size-4 object-contain" />
            <span>{{ t('worldstate.shops.credits', { value: formatNumber(item.credits) }) }}</span>
          </span>
        </span>
      </li>
    </ul>
    <p v-else class="rounded-lg border border-dashed border-default px-3 py-2 text-xs text-muted">
      {{ t('worldstate.shops.inventoryEmpty') }}
    </p>
  </div>
</template>
