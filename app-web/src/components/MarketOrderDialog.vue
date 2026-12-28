<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  createMarketOrder,
  fetchMarketItem,
  marketKeys,
  searchMarketItems,
  updateMarketOrder,
  type MarketItemDto,
  type MarketOrderDto,
  type MarketOrderInput,
  type MarketOrderUpdateInput,
  type MarketRealm,
} from '@/api/market'
import CatalogImage from '@/components/CatalogImage.vue'
import {
  buildOrderWhisperCode,
  buildTradeAdCode,
  copyText,
  marketErrorMessage,
  subtypeLabel,
} from '@/lib/market'

const props = withDefaults(
  defineProps<{
    realm: MarketRealm
    mode?: 'create' | 'edit'
    initialItem?: MarketItemDto | null
    initialType?: 'sell' | 'buy'
    order?: MarketOrderDto | null
  }>(),
  { mode: 'create', initialItem: null, initialType: 'sell', order: null },
)

const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { required: true })

const { t, locale } = useI18n()
const toast = useToast()
const router = useRouter()

const orderType = ref<'sell' | 'buy'>('sell')
const selectedItem = ref<MarketItemDto | null>(null)
const searchInput = ref('')
const searchQuery = ref('')
let searchTimer: number | undefined

const platinumValue = ref('10')
const quantityValue = ref('1')
const perTradeValue = ref('1')
const rankValue = ref('0')
const subtype = ref('')
const amberValue = ref('0')
const cyanValue = ref('0')

const saving = ref(false)
const submitError = ref('')
const createdOrder = ref<MarketOrderDto | null>(null)

const editItemQuery = useQuery({
  queryKey: computed(() =>
    props.order ? marketKeys.item(props.order.itemKey, props.realm) : ['market', 'dialog', 'none'],
  ),
  queryFn: () => fetchMarketItem(props.order!.itemKey, props.realm),
  enabled: computed(() => open.value && props.mode === 'edit' && Boolean(props.order)),
  staleTime: 30_000,
})

const searchResultsQuery = useQuery({
  queryKey: computed(() => marketKeys.search(searchQuery.value, props.realm)),
  queryFn: ({ signal }) => searchMarketItems(searchQuery.value, props.realm, signal),
  enabled: computed(
    () =>
      open.value &&
      props.mode === 'create' &&
      !selectedItem.value &&
      searchQuery.value.trim().length > 0,
  ),
  staleTime: 60_000,
})

const item = computed<MarketItemDto | null>(() => {
  if (props.mode === 'edit') return editItemQuery.data.value?.item ?? null
  return selectedItem.value
})

const displayItem = computed(() => {
  if (item.value) return item.value
  if (props.mode === 'edit' && props.order) {
    return {
      nameZh: props.order.itemNameZh,
      nameEn: props.order.itemNameEn,
      iconUrl: props.order.iconUrl,
    }
  }
  return null
})

const subtypeItems = computed(() =>
  (item.value?.subtypes ?? []).map((value) => ({
    value,
    label: subtypeLabel(value, locale.value) ?? value,
  })),
)

const editItemLoading = computed(
  () => props.mode === 'edit' && open.value && editItemQuery.isPending.value && !item.value,
)
const editItemFailed = computed(
  () => props.mode === 'edit' && open.value && editItemQuery.isError.value,
)

function setDefaultsForItem(next: MarketItemDto | null) {
  rankValue.value = '0'
  subtype.value = next?.subtypes[0] ?? ''
  perTradeValue.value = '1'
  amberValue.value = '0'
  cyanValue.value = '0'
}

watch(
  () => open.value,
  (isOpen) => {
    if (!isOpen) {
      if (searchTimer !== undefined) window.clearTimeout(searchTimer)
      createdOrder.value = null
      submitError.value = ''
      return
    }
    submitError.value = ''
    createdOrder.value = null
    searchInput.value = ''
    searchQuery.value = ''
    if (props.mode === 'edit' && props.order) {
      orderType.value = props.order.type
      selectedItem.value = null
      platinumValue.value = String(props.order.platinum)
      quantityValue.value = String(props.order.quantity)
      perTradeValue.value = props.order.perTrade !== null ? String(props.order.perTrade) : '1'
      rankValue.value = props.order.rank !== null ? String(props.order.rank) : '0'
      subtype.value = props.order.subtype ?? ''
      amberValue.value = props.order.amberStars !== null ? String(props.order.amberStars) : '0'
      cyanValue.value = props.order.cyanStars !== null ? String(props.order.cyanStars) : '0'
      return
    }
    orderType.value = props.initialType
    selectedItem.value = props.initialItem
    platinumValue.value = '10'
    quantityValue.value = '1'
    setDefaultsForItem(props.initialItem)
  },
)

watch(
  () => props.initialItem,
  (next) => {
    if (!open.value || props.mode !== 'create' || selectedItem.value) return
    selectedItem.value = next
    setDefaultsForItem(next)
  },
)

watch(selectedItem, (next, previous) => {
  if (props.mode !== 'create' || next === previous) return
  if (next) setDefaultsForItem(next)
})

watch(editItemQuery.data, (data) => {
  if (!data || props.mode !== 'edit' || !props.order) return
  const current = props.order
  subtype.value = current.subtype ?? data.item.subtypes[0] ?? ''
})

watch(searchInput, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    searchQuery.value = value.trim()
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

function pickItem(next: MarketItemDto) {
  selectedItem.value = next
  searchInput.value = ''
  searchQuery.value = ''
}

function changeItem() {
  selectedItem.value = null
  setDefaultsForItem(null)
}

function parseIntField(value: string, field: string): number | null {
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) {
    submitError.value = t('market.dialog.invalidNumber', { field })
    return null
  }
  return Number(trimmed)
}

async function submit() {
  if (saving.value) return
  submitError.value = ''
  const currentItem = item.value
  if (!currentItem) {
    submitError.value = t('market.dialog.selectItem')
    return
  }
  const platinum = parseIntField(platinumValue.value, t('market.fields.price'))
  const quantity = parseIntField(quantityValue.value, t('market.fields.quantity'))
  const perTrade = currentItem.rules.requiresPerTrade
    ? parseIntField(perTradeValue.value, t('market.fields.perTrade'))
    : null
  const rank = currentItem.rules.requiresRank ? parseIntField(rankValue.value, t('market.fields.rank')) : null
  const amber = currentItem.rules.requiresStars
    ? parseIntField(amberValue.value || '0', t('market.fields.amberStars'))
    : null
  const cyan = currentItem.rules.requiresStars
    ? parseIntField(cyanValue.value || '0', t('market.fields.cyanStars'))
    : null
  if (platinum === null || quantity === null) return
  if (currentItem.rules.requiresPerTrade && perTrade === null) return
  if (currentItem.rules.requiresRank && rank === null) return
  if (currentItem.rules.requiresStars && (amber === null || cyan === null)) return

  saving.value = true
  try {
    if (props.mode === 'edit' && props.order) {
      const payload: MarketOrderUpdateInput = {
        platinum,
        quantity,
        perTrade,
        rank,
        subtype: currentItem.rules.requiresSubtype ? subtype.value : null,
        amberStars: amber,
        cyanStars: cyan,
      }
      await updateMarketOrder(props.order.id, payload)
      toast.add({ title: t('market.toast.orderUpdated'), color: 'success' })
      emit('saved')
      open.value = false
      return
    }
    const payload: MarketOrderInput = {
      realm: props.realm,
      type: orderType.value,
      itemKey: currentItem.slug,
      platinum,
      quantity,
      perTrade,
      rank,
      subtype: currentItem.rules.requiresSubtype ? subtype.value : null,
      amberStars: amber,
      cyanStars: cyan,
    }
    const created = await createMarketOrder(payload)
    createdOrder.value = created
    toast.add({ title: t('market.toast.orderCreated'), color: 'success' })
    emit('saved')
  } catch (error) {
    submitError.value = marketErrorMessage(error, (key) => t(key))
  } finally {
    saving.value = false
  }
}

const whisperCode = computed(() => (createdOrder.value ? buildOrderWhisperCode(createdOrder.value) : ''))
const adCode = computed(() => (createdOrder.value ? buildTradeAdCode(createdOrder.value) : ''))

async function copy(text: string) {
  const ok = await copyText(text)
  if (ok) {
    toast.add({
      title: t('market.toast.copied'),
      description: text,
      color: 'success',
      duration: 9000,
      ui: { description: 'break-all whitespace-pre-wrap text-xs leading-5' },
    })
  } else {
    toast.add({ title: t('market.toast.copyFailed'), color: 'error' })
  }
}

function goMyMarket() {
  open.value = false
  void router.push({ name: 'market-me' })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="mode === 'edit' ? t('market.dialog.editTitle') : t('market.dialog.createTitle')"
    :description="t('market.dialog.description')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <template v-if="createdOrder">
          <div class="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
            <UIcon name="i-tabler-circle-check" class="mt-0.5 size-5 shrink-0 text-success" />
            <div class="min-w-0 space-y-1">
              <p class="font-medium text-highlighted">{{ t('market.dialog.createdTitle') }}</p>
              <p class="text-sm text-muted">
                {{
                  t('market.dialog.createdSummary', {
                    type: createdOrder.type === 'sell' ? t('market.typeSell') : t('market.typeBuy'),
                    item: locale.startsWith('zh')
                      ? createdOrder.itemNameZh
                      : createdOrder.itemNameEn,
                    price: createdOrder.platinum,
                    quantity: createdOrder.quantity,
                  })
                }}
              </p>
            </div>
          </div>

          <div class="space-y-3">
            <div>
              <p class="mb-1 text-xs font-medium text-muted">
                {{ t('market.dialog.whisperCodeHint') }}
              </p>
              <div class="flex items-start gap-2 rounded-lg border border-default bg-elevated/50 p-2.5">
                <code class="min-w-0 flex-1 break-all text-xs text-highlighted">{{ whisperCode }}</code>
                <UButton size="xs" variant="outline" color="neutral" @click="copy(whisperCode)">
                  {{ t('market.copy') }}
                </UButton>
              </div>
            </div>
            <div>
              <p class="mb-1 text-xs font-medium text-muted">{{ t('market.dialog.adCodeHint') }}</p>
              <div class="flex items-start gap-2 rounded-lg border border-default bg-elevated/50 p-2.5">
                <code class="min-w-0 flex-1 break-all text-xs text-highlighted">{{ adCode }}</code>
                <UButton size="xs" variant="outline" color="neutral" @click="copy(adCode)">
                  {{ t('market.copy') }}
                </UButton>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap justify-end gap-2">
            <UButton variant="outline" color="neutral" @click="goMyMarket">
              {{ t('market.dialog.goMyMarket') }}
            </UButton>
            <UButton @click="open = false">{{ t('market.close') }}</UButton>
          </div>
        </template>

        <template v-else>
          <div v-if="mode === 'create'" class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors"
              :class="
                orderType === 'sell'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default text-muted hover:bg-elevated'
              "
              @click="orderType = 'sell'"
            >
              <span class="inline-flex items-center justify-center gap-1.5">
                <UIcon name="i-tabler-upload" class="size-4" />
                {{ t('market.typeSell') }}
              </span>
            </button>
            <button
              type="button"
              class="rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors"
              :class="
                orderType === 'buy'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default text-muted hover:bg-elevated'
              "
              @click="orderType = 'buy'"
            >
              <span class="inline-flex items-center justify-center gap-1.5">
                <UIcon name="i-tabler-download" class="size-4" />
                {{ t('market.typeBuy') }}
              </span>
            </button>
          </div>

          <div v-if="editItemLoading" class="rounded-xl border border-default p-4 text-sm text-muted">
            {{ t('common.loading') }}
          </div>
          <UAlert
            v-else-if="editItemFailed"
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="t('market.dialog.itemLoadFailed')"
          />

          <template v-else>
            <div v-if="displayItem" class="flex items-center gap-3 rounded-xl border border-default bg-elevated/30 p-3">
              <CatalogImage :src="displayItem.iconUrl" :alt="displayItem.nameZh" class="size-12 shrink-0" />
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-highlighted">{{ displayItem.nameZh }}</p>
                <p class="truncate text-xs text-muted">{{ displayItem.nameEn }}</p>
              </div>
              <UButton
                v-if="mode === 'create' && selectedItem"
                size="xs"
                variant="ghost"
                color="neutral"
                @click="changeItem"
              >
                {{ t('market.dialog.changeItem') }}
              </UButton>
            </div>

            <div v-if="mode === 'create' && !selectedItem" class="space-y-2">
              <UInput
                v-model="searchInput"
                :placeholder="t('market.searchPlaceholder')"
                icon="i-tabler-search"
                size="md"
                class="w-full"
                autofocus
              />
              <div
                v-if="searchResultsQuery.isPending.value && searchQuery"
                class="rounded-lg border border-default p-3 text-sm text-muted"
              >
                {{ t('common.loading') }}
              </div>
              <div
                v-else-if="searchResultsQuery.data.value?.length"
                class="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-default p-1"
              >
                <button
                  v-for="result in searchResultsQuery.data.value"
                  :key="result.slug"
                  type="button"
                  class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-elevated"
                  @click="pickItem(result)"
                >
                  <CatalogImage :src="result.iconUrl" :alt="result.nameZh" class="size-8 shrink-0" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium text-highlighted">{{ result.nameZh }}</span>
                    <span class="block truncate text-xs text-muted">{{ result.nameEn }}</span>
                  </span>
                </button>
              </div>
              <p v-else-if="searchQuery" class="text-sm text-muted">{{ t('market.noItems') }}</p>
            </div>

            <form v-if="item" class="space-y-4" @submit.prevent="submit">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-price">
                    {{ t('market.fields.price') }}
                  </label>
                  <UInput
                    id="market-price"
                    v-model="platinumValue"
                    type="number"
                    min="1"
                    max="900000"
                    class="w-full"
                    :placeholder="t('market.fields.pricePlaceholder')"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-quantity">
                    {{ t('market.fields.quantity') }}
                  </label>
                  <UInput
                    id="market-quantity"
                    v-model="quantityValue"
                    type="number"
                    min="1"
                    max="9999"
                    class="w-full"
                  />
                </div>
              </div>

              <div class="grid gap-4 sm:grid-cols-2">
                <div v-if="item.rules.requiresRank">
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-rank">
                    {{ t('market.fields.rank') }}
                  </label>
                  <UInput
                    id="market-rank"
                    v-model="rankValue"
                    type="number"
                    min="0"
                    :max="item.maxRank ?? 0"
                    class="w-full"
                    :placeholder="t('market.fields.rankPlaceholder', { max: item.maxRank ?? 0 })"
                  />
                </div>
                <div v-if="item.rules.requiresSubtype">
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-subtype">
                    {{ t('market.fields.subtype') }}
                  </label>
                  <USelect
                    id="market-subtype"
                    v-model="subtype"
                    :items="subtypeItems"
                    value-key="value"
                    label-key="label"
                    class="w-full"
                  />
                </div>
                <div v-if="item.rules.requiresPerTrade">
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-per-trade">
                    {{ t('market.fields.perTrade') }}
                  </label>
                  <UInput
                    id="market-per-trade"
                    v-model="perTradeValue"
                    type="number"
                    min="1"
                    max="6"
                    class="w-full"
                    :placeholder="t('market.fields.perTradePlaceholder')"
                  />
                </div>
              </div>

              <div v-if="item.rules.requiresStars" class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-amber">
                    {{ t('market.fields.amberStars') }}
                  </label>
                  <UInput
                    id="market-amber"
                    v-model="amberValue"
                    type="number"
                    min="0"
                    :max="item.maxAmberStars ?? 0"
                    class="w-full"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs font-medium text-muted" for="market-cyan">
                    {{ t('market.fields.cyanStars') }}
                  </label>
                  <UInput
                    id="market-cyan"
                    v-model="cyanValue"
                    type="number"
                    min="0"
                    :max="item.maxCyanStars ?? 0"
                    class="w-full"
                  />
                </div>
              </div>

              <p class="text-xs text-muted">{{ t('market.dialog.singlePriceHint') }}</p>
              <p v-if="item.rules.requiresPerTrade" class="text-xs text-muted">
                {{ t('market.dialog.perTradeHint') }}
              </p>

              <UAlert
                v-if="submitError"
                color="error"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="submitError"
              />

              <div class="flex flex-wrap justify-end gap-2">
                <UButton variant="outline" color="neutral" :disabled="saving" @click="open = false">
                  {{ t('market.cancel') }}
                </UButton>
                <UButton type="submit" :loading="saving">
                  {{ mode === 'edit' ? t('market.dialog.saveChanges') : t('market.dialog.publish') }}
                </UButton>
              </div>
            </form>
          </template>
        </template>
      </div>
    </template>
  </UModal>
</template>
