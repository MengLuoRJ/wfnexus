<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import MarketPresenceSwitcher from '@/components/MarketPresenceSwitcher.vue'
import { useMarketContext } from '@/composables/useMarketContext'

withDefaults(
  defineProps<{
    showSource?: boolean
    showOrderType?: boolean
  }>(),
  { showSource: true, showOrderType: false },
)

const { t } = useI18n()
const { realm, source, orderType, setSource, setOrderType } = useMarketContext()
</script>

<template>
  <div class="flex flex-col items-start gap-2 sm:items-end">
    <div class="flex flex-wrap items-center gap-2">
      <MarketPresenceSwitcher />
    </div>

    <div v-if="showSource || showOrderType" class="flex flex-wrap items-center gap-2">
      <div
        v-if="showSource"
        class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
        role="group"
        :aria-label="t('market.switchSourceLabel')"
        data-testid="market-source-switch"
      >
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors"
          :class="
            source === 'wfn'
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="source === 'wfn'"
          data-testid="market-source-wfn"
          @click="setSource('wfn')"
        >
          <UIcon name="i-tabler-building-store" class="size-3.5" />
          {{ t('market.sourceWfn') }}
        </button>
        <button
          v-if="realm === 'global'"
          type="button"
          class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors"
          :class="
            source === 'wm'
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="source === 'wm'"
          data-testid="market-source-wm"
          @click="setSource('wm')"
        >
          <UIcon name="i-tabler-world" class="size-3.5" />
          {{ t('market.sourceWm') }}
        </button>
      </div>

      <div
        v-if="showOrderType"
        class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
        role="group"
        :aria-label="t('market.switchOrderTypeLabel')"
        data-testid="market-order-type-switch"
      >
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors"
          :class="
            orderType === 'sell'
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="orderType === 'sell'"
          data-testid="market-order-type-sell"
          @click="setOrderType('sell')"
        >
          <UIcon name="i-tabler-upload" class="size-3.5" />
          {{ t('market.orderTypeSell') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors"
          :class="
            orderType === 'buy'
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="orderType === 'buy'"
          data-testid="market-order-type-buy"
          @click="setOrderType('buy')"
        >
          <UIcon name="i-tabler-download" class="size-3.5" />
          {{ t('market.orderTypeBuy') }}
        </button>
      </div>
    </div>
  </div>
</template>
