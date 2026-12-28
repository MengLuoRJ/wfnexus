<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AcrithisShop, AcrithisShopPrice, AcrithisShopSection } from '@/api/worldstate'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'

const props = defineProps<{
  shop: AcrithisShop
}>()

const { t, te } = useI18n()
const activeKey = ref(props.shop.sections[0]?.key ?? 'weekly')

const activeSection = computed(
  () => props.shop.sections.find((section) => section.key === activeKey.value) ?? props.shop.sections[0],
)

function tabLabel(key: string): string {
  const i18nKey = `worldstate.acrithis.tabs.${key}`
  return te(i18nKey) ? t(i18nKey) : key
}

function sectionNote(section: AcrithisShopSection): string {
  const i18nKey = `worldstate.acrithis.notes.${section.key}`
  if (!te(i18nKey)) return ''
  return t(i18nKey, {
    pick: section.pickCount ?? 0,
    pool: section.poolSize,
    limit: section.items.find((item) => item.purchaseLimit !== null)?.purchaseLimit ?? 1,
  })
}

function sectionBadges(section: AcrithisShopSection): string[] {
  const badges: string[] = []
  if (section.durationMinHours !== null && section.durationMaxHours !== null) {
    badges.push(
      section.durationMinHours === section.durationMaxHours
        ? t('worldstate.acrithis.meta.durationHours', { hours: section.durationMinHours })
        : t('worldstate.acrithis.meta.durationRange', {
            min: section.durationMinHours,
            max: section.durationMaxHours,
          }),
    )
  }
  if (section.pickCount !== null) {
    badges.push(t('worldstate.acrithis.meta.pickPool', { pick: section.pickCount, pool: section.poolSize }))
  } else {
    badges.push(t('worldstate.acrithis.meta.staticList'))
  }
  return badges
}

function priceRange(price: AcrithisShopPrice): string {
  if (price.minCount === null) return price.name
  if (price.maxCount === null || price.minCount === price.maxCount) {
    return `${price.name} ×${price.minCount}`
  }
  return t('worldstate.acrithis.priceRange', {
    name: price.name,
    min: price.minCount,
    max: price.maxCount,
  })
}

function singlePoolPrice(section: AcrithisShopSection): AcrithisShopPrice | null {
  return section.randomizedPrice && section.pricePool.length === 1
    ? (section.pricePool[0] ?? null)
    : null
}

</script>

<template>
  <div class="space-y-4" data-testid="acrithis-shop-panel">
    <UAlert
      color="info"
      variant="subtle"
      icon="i-tabler-info-circle"
      :title="t('worldstate.acrithis.referenceBadge')"
      :description="t('worldstate.acrithis.sourceNote')"
      data-testid="acrithis-reference-note"
    />

    <div class="flex flex-wrap gap-1.5" role="tablist" data-testid="acrithis-tabs">
      <button
        v-for="section in shop.sections"
        :key="section.key"
        type="button"
        role="tab"
        class="rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
        :class="
          activeKey === section.key
            ? 'border-primary/50 bg-primary/10 text-primary'
            : 'border-default text-toned hover:border-primary/30 hover:text-primary'
        "
        :aria-selected="activeKey === section.key"
        :data-testid="`acrithis-tab-${section.key}`"
        @click="activeKey = section.key"
      >
        {{ tabLabel(section.key) }}
        <span class="ml-1 text-[11px] opacity-70">{{ section.items.length }}</span>
      </button>
    </div>

    <template v-if="activeSection">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <h4 class="text-base font-semibold text-highlighted">
            {{ tabLabel(activeSection.key) }}
          </h4>
          <UBadge
            v-for="badge in sectionBadges(activeSection)"
            :key="badge"
            color="neutral"
            variant="soft"
            size="sm"
          >
            {{ badge }}
          </UBadge>
        </div>
        <p v-if="sectionNote(activeSection)" class="text-sm text-muted">
          {{ sectionNote(activeSection) }}
        </p>
      </div>

      <div
        v-if="activeSection.randomizedPrice && activeSection.pricePool.length > 1"
        class="rounded-xl border border-default bg-elevated/20 p-3"
        data-testid="acrithis-price-pool"
      >
        <details>
          <summary class="cursor-pointer text-sm font-medium text-highlighted">
            {{ t('worldstate.acrithis.pricePool') }} · {{ activeSection.pricePool.length }}
          </summary>
          <p class="mt-1 text-xs text-muted">{{ t('worldstate.acrithis.pricePoolNote') }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span
              v-for="price in activeSection.pricePool"
              :key="price.uniqueName"
              class="inline-flex items-center gap-1.5 rounded-full border border-default bg-surface px-2 py-0.5 text-xs text-toned"
            >
              <WorldStateItemIcon :src="price.iconUrl" :alt="price.name" />
              <span>{{ priceRange(price) }}</span>
            </span>
          </div>
        </details>
      </div>

      <div class="overflow-hidden rounded-xl border border-default">
        <div
          class="hidden grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,13rem)_5rem] items-center gap-x-3 bg-elevated/40 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted sm:grid"
        >
          <span>{{ t('worldstate.acrithis.columns.item') }}</span>
          <span class="text-center">{{ t('worldstate.acrithis.columns.quantity') }}</span>
          <span>{{ t('worldstate.acrithis.columns.price') }}</span>
          <span class="text-right">{{ t('worldstate.acrithis.columns.limit') }}</span>
        </div>
        <div
          v-for="item in activeSection.items"
          :key="item.uniqueName"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t border-default px-3 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,13rem)_5rem]"
          :data-testid="`acrithis-item-${activeSection.key}`"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <WorldStateItemIcon :src="item.iconUrl" :alt="item.name" />
            <span class="min-w-0 truncate text-highlighted" :title="item.name">{{ item.name }}</span>
          </div>
          <span class="text-right text-xs tabular-nums text-muted sm:text-center">
            ×{{ item.quantity }}
          </span>
          <div class="col-span-2 flex flex-wrap items-center gap-1.5 text-xs text-toned sm:col-span-1">
            <template v-if="activeSection.randomizedPrice">
              <template v-if="singlePoolPrice(activeSection)">
                <span class="inline-flex items-center gap-1.5">
                  <WorldStateItemIcon
                    :src="singlePoolPrice(activeSection)?.iconUrl"
                    :alt="singlePoolPrice(activeSection)?.name ?? ''"
                   
                  />
                  <span>{{ priceRange(singlePoolPrice(activeSection)!) }}</span>
                </span>
              </template>
              <span v-else class="text-muted">{{ t('worldstate.acrithis.priceRandom') }}</span>
            </template>
            <template v-else>
              <span
                v-for="price in item.prices"
                :key="`${item.uniqueName}-${price.uniqueName}`"
                class="inline-flex items-center gap-1.5"
              >
                <WorldStateItemIcon :src="price.iconUrl" :alt="price.name" />
                <span>{{ priceRange(price) }}</span>
              </span>
              <span v-if="!item.prices.length" class="text-muted">
                {{ t('worldstate.acrithis.noPrice') }}
              </span>
            </template>
          </div>
          <span class="text-right text-xs tabular-nums text-muted">
            {{
              item.purchaseLimit !== null
                ? t('worldstate.acrithis.limitValue', { limit: item.purchaseLimit })
                : '—'
            }}
          </span>
        </div>
      </div>

      <p class="text-[11px] text-muted">
        {{ t('worldstate.acrithis.sourceFoot', { source: shop.sourceVersion }) }}
      </p>
    </template>
  </div>
</template>
