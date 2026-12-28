<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchComponents,
  fetchConsumables,
  fetchCosmetics,
  fetchCurrencies,
  fetchGamedataOverview,
  fetchRailjack,
  type GamedataComponent,
  type GamedataComponentsListDto,
  type GamedataConsumable,
  type GamedataConsumablesListDto,
  type GamedataCosmetic,
  type GamedataCosmeticsListDto,
  type GamedataCurrenciesListDto,
  type GamedataCurrency,
  type GamedataRailjackListDto,
  type GamedataRailjackPart,
} from '@/api/gamedata'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CodexPillFilter from '@/components/CodexPillFilter.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import {
  GAMEDATA_COMPONENT_KINDS,
  GAMEDATA_CONSUMABLE_KINDS,
  GAMEDATA_COSMETIC_KINDS,
  GAMEDATA_CURRENCY_KEYS,
  GAMEDATA_MODULE_ICONS,
  GAMEDATA_MODULE_KEYS,
  GAMEDATA_RAILJACK_CATEGORIES,
  GAMEDATA_RAILJACK_HOUSES,
  GAMEDATA_RAILJACK_MARKS,
  isGamedataModuleKey,
  parseComponentKind,
  parseConsumableKind,
  parseCosmeticKind,
  parseCurrencyKey,
  parseRailjackCategory,
  parseRailjackHouse,
  parseRailjackMark,
  type GamedataModuleKey,
} from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'

type GamedataListItem =
  | GamedataComponent
  | GamedataCosmetic
  | GamedataCurrency
  | GamedataConsumable
  | GamedataRailjackPart

type GamedataListResult =
  | GamedataComponentsListDto
  | GamedataCosmeticsListDto
  | GamedataCurrenciesListDto
  | GamedataConsumablesListDto
  | GamedataRailjackListDto

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({ title: computed(() => t('meta.gamedataTitle')) })

const activeModule = computed<GamedataModuleKey>(() => {
  const value = normalizeOptionalQuery(route.query.module)
  return isGamedataModuleKey(value) ? value : 'components'
})
const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedKind = computed<string | null>(() => {
  const raw = normalizeOptionalQuery(route.query.kind)
  switch (activeModule.value) {
    case 'components':
      return parseComponentKind(raw)
    case 'cosmetics':
      return parseCosmeticKind(raw)
    case 'consumables':
      return parseConsumableKind(raw)
    default:
      return null
  }
})
const selectedCurrencyKey = computed<string | null>(() =>
  activeModule.value === 'currencies'
    ? parseCurrencyKey(normalizeOptionalQuery(route.query.key))
    : null,
)
const selectedHouse = computed<string | null>(() =>
  activeModule.value === 'railjack'
    ? parseRailjackHouse(normalizeOptionalQuery(route.query.house))
    : null,
)
const selectedCategory = computed<string | null>(() =>
  activeModule.value === 'railjack'
    ? parseRailjackCategory(normalizeOptionalQuery(route.query.category))
    : null,
)
const selectedMark = computed<string | null>(() =>
  activeModule.value === 'railjack'
    ? parseRailjackMark(normalizeOptionalQuery(route.query.mark))
    : null,
)
const page = computed(() => parsePageQuery(route.query.page, 1))

function updateQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) next[key] = value
    else delete next[key]
  }
  void router.replace({ query: next })
}

const searchInput = ref(queryText.value)
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) {
      updateQuery({ q: next || undefined, page: undefined })
    }
  }, 300)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const overviewQuery = useQuery({
  queryKey: computed(() => ['gamedata', 'overview', preferences.realm, apiLang.value]),
  queryFn: () => fetchGamedataOverview(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const moduleTabs = computed(() => {
  const modules = overviewQuery.data.value?.modules
  const counts = new Map((modules ?? []).map((entry) => [entry.key, entry.count]))
  const keys = modules?.length
    ? GAMEDATA_MODULE_KEYS.filter((key) => modules.some((entry) => entry.key === key))
    : [...GAMEDATA_MODULE_KEYS]
  return keys.map((key) => ({
    key,
    label: t(`gamedata.modules.${key}`),
    icon: GAMEDATA_MODULE_ICONS[key],
    count: counts.get(key) ?? null,
    to:
      key === 'components'
        ? { name: 'gamedata-home' }
        : { name: 'gamedata-home', query: { module: key } },
    testId: `gamedata-module-${key}`,
  }))
})

const activeModuleLabel = computed(() => t(`gamedata.modules.${activeModule.value}`))
const activeModuleDescription = computed(() =>
  t(`gamedata.moduleDescriptions.${activeModule.value}`),
)
const activeModuleIcon = computed(() => GAMEDATA_MODULE_ICONS[activeModule.value])

const listQuery = useQuery({
  queryKey: computed(() => [
    'gamedata',
    activeModule.value,
    preferences.realm,
    apiLang.value,
    queryText.value,
    selectedKind.value ?? '',
    selectedCurrencyKey.value ?? '',
    selectedHouse.value ?? '',
    selectedCategory.value ?? '',
    selectedMark.value ?? '',
    page.value,
  ]),
  queryFn: async (): Promise<GamedataListResult> => {
    const lang = apiLang.value
    const q = queryText.value || undefined
    switch (activeModule.value) {
      case 'components':
        return fetchComponents(lang, {
          q,
          kind: parseComponentKind(selectedKind.value) ?? undefined,
          page: page.value,
        })
      case 'cosmetics':
        return fetchCosmetics(lang, {
          q,
          kind: parseCosmeticKind(selectedKind.value) ?? undefined,
          page: page.value,
        })
      case 'currencies':
        return fetchCurrencies(lang, {
          q,
          key: selectedCurrencyKey.value ?? undefined,
          page: page.value,
        })
      case 'consumables':
        return fetchConsumables(lang, {
          q,
          kind: parseConsumableKind(selectedKind.value) ?? undefined,
          page: page.value,
        })
      case 'railjack':
        return fetchRailjack(lang, {
          q,
          house: parseRailjackHouse(selectedHouse.value) ?? undefined,
          category: parseRailjackCategory(selectedCategory.value) ?? undefined,
          mark: parseRailjackMark(selectedMark.value) ?? undefined,
          page: page.value,
        })
    }
  },
  placeholderData: (previousData, previousQuery) =>
    previousQuery?.queryKey[1] === activeModule.value ? previousData : undefined,
  staleTime: 5 * 60_000,
  retry: 1,
})

const items = computed<GamedataListItem[]>(
  () => (listQuery.data.value?.items ?? []) as GamedataListItem[],
)
const total = computed(() => listQuery.data.value?.total ?? null)
const totalPages = computed(() => listQuery.data.value?.totalPages ?? 1)
const currentPage = computed(() => listQuery.data.value?.page ?? page.value)

function componentKindLabel(kind: string): string {
  return t(`gamedata.componentKinds.${kind}`)
}

function cosmeticKindLabel(kind: string): string {
  return parseCosmeticKind(kind) ? t(`gamedata.cosmeticKinds.${kind}`) : kind
}

function consumableKindLabel(kind: string): string {
  return t(`gamedata.consumableKinds.${kind}`)
}

function currencyKeyLabel(key: string): string {
  return parseCurrencyKey(key) ? t(`gamedata.currencyKeys.${key}`) : key
}

function railjackHouseLabel(house: string): string {
  return t(`gamedata.railjackHouses.${house.toLowerCase()}`)
}

function railjackCategoryLabel(category: string): string {
  return t(`gamedata.railjackCategories.${category}`)
}

const componentKindOptions = computed(() =>
  GAMEDATA_COMPONENT_KINDS.map((kind) => ({ key: kind, label: componentKindLabel(kind) })),
)
const consumableKindOptions = computed(() =>
  GAMEDATA_CONSUMABLE_KINDS.map((kind) => ({ key: kind, label: consumableKindLabel(kind) })),
)
const currencyKeyOptions = computed(() =>
  GAMEDATA_CURRENCY_KEYS.map((key) => ({ key, label: currencyKeyLabel(key) })),
)
const cosmeticFacetOptions = computed<Array<{ key: string; label: string; count?: number }>>(() => {
  const facets = listQuery.data.value?.facets ?? []
  if (facets.length) {
    return facets.map((facet) => ({
      key: facet.key,
      label: cosmeticKindLabel(facet.key),
      count: facet.count,
    }))
  }
  return GAMEDATA_COSMETIC_KINDS.map((kind) => ({
    key: kind,
    label: cosmeticKindLabel(kind),
  }))
})
const cosmeticFacetTotal = computed(() =>
  cosmeticFacetOptions.value.reduce((sum, option) => sum + (option.count ?? 0), 0),
)
const railjackHouseOptions = computed(() =>
  GAMEDATA_RAILJACK_HOUSES.map((house) => ({ key: house, label: railjackHouseLabel(house) })),
)
const railjackCategoryOptions = computed(() =>
  GAMEDATA_RAILJACK_CATEGORIES.map((category) => ({
    key: category,
    label: railjackCategoryLabel(category),
  })),
)
const railjackMarkOptions = computed(() =>
  GAMEDATA_RAILJACK_MARKS.map((mark) => ({ key: mark, label: mark })),
)

function setKind(value: string | null) {
  updateQuery({ kind: value ?? undefined, page: undefined })
}

function setCurrencyKey(value: string | null) {
  updateQuery({ key: value ?? undefined, page: undefined })
}

function setHouse(value: string | null) {
  updateQuery({ house: value ?? undefined, page: undefined })
}

function setCategory(value: string | null) {
  updateQuery({ category: value ?? undefined, page: undefined })
}

function setMark(value: string | null) {
  updateQuery({ mark: value ?? undefined, page: undefined })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function itemBadges(item: GamedataListItem): string[] {
  switch (activeModule.value) {
    case 'components': {
      const component = item as GamedataComponent
      const badges = [componentKindLabel(component.kind)]
      if (component.variant) {
        badges.push(t('gamedata.card.variant', { variant: component.variant }))
      }
      return badges
    }
    case 'cosmetics': {
      const cosmetic = item as GamedataCosmetic
      return [
        cosmeticKindLabel(cosmetic.kind),
        cosmetic.tradable ? t('gamedata.card.tradable') : t('gamedata.card.untradable'),
      ]
    }
    case 'currencies': {
      const currency = item as GamedataCurrency
      return [currencyKeyLabel(currency.key)]
    }
    case 'consumables': {
      const consumable = item as GamedataConsumable
      const badges = [consumableKindLabel(consumable.kind)]
      if (consumable.durationDays !== null) {
        badges.push(t('gamedata.card.durationDays', { days: consumable.durationDays }))
      }
      return badges
    }
    case 'railjack': {
      const part = item as GamedataRailjackPart
      const badges = [railjackCategoryLabel(part.category)]
      if (part.house) badges.push(part.house)
      if (part.mark) badges.push(t('gamedata.card.mark', { mark: part.mark }))
      return badges
    }
  }
}
</script>

<template>
  <div class="space-y-6" data-testid="gamedata-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('gamedata.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">{{ realmLabel }}</UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('gamedata.subtitle') }}
      </p>
      <RouterLink
        :to="{ name: 'codex-home' }"
        class="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
        data-testid="gamedata-back-codex"
      >
        <UIcon name="i-tabler-arrow-left" class="size-4" />
        {{ t('gamedata.backToCodex') }}
      </RouterLink>
    </div>

    <div class="space-y-2">
      <nav
        class="flex flex-wrap items-center gap-1.5"
        role="tablist"
        :aria-label="t('gamedata.modulesLabel')"
        data-testid="gamedata-module-tabs"
      >
        <RouterLink
          v-for="tab in moduleTabs"
          :key="tab.key"
          :to="tab.to"
          role="tab"
          :aria-selected="activeModule === tab.key"
          :aria-current="activeModule === tab.key ? 'page' : undefined"
          :data-testid="tab.testId"
          class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
          :class="
            activeModule === tab.key
              ? 'border-primary bg-primary/15 text-primary'
              : 'border-default bg-elevated/30 text-muted hover:border-primary/40 hover:text-highlighted'
          "
        >
          <UIcon :name="tab.icon" class="size-4 shrink-0" />
          <span>{{ tab.label }}</span>
          <span v-if="tab.count !== null" class="tabular-nums opacity-70">{{ tab.count }}</span>
        </RouterLink>
      </nav>
      <p class="text-xs text-muted" data-testid="gamedata-module-description">
        {{ activeModuleDescription }}
      </p>
    </div>

    <UCard>
      <div class="space-y-3">
        <template v-if="activeModule === 'components'">
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.kind') }}
            </span>
            <CodexPillFilter
              :model-value="selectedKind"
              :options="componentKindOptions"
              :all-label="t('gamedata.filters.allKinds')"
              :label="t('gamedata.filters.kind')"
              test-id-prefix="gamedata-kind-filter"
              @update:model-value="setKind"
            />
          </div>
        </template>

        <template v-else-if="activeModule === 'cosmetics'">
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.kind') }}
            </span>
            <CodexPillFilter
              :model-value="selectedKind"
              :options="cosmeticFacetOptions"
              :all-label="t('gamedata.filters.allKinds')"
              :all-count="cosmeticFacetTotal || undefined"
              :label="t('gamedata.filters.kind')"
              test-id-prefix="gamedata-cosmetic-kind-filter"
              @update:model-value="setKind"
            />
          </div>
        </template>

        <template v-else-if="activeModule === 'consumables'">
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.kind') }}
            </span>
            <CodexPillFilter
              :model-value="selectedKind"
              :options="consumableKindOptions"
              :all-label="t('gamedata.filters.allKinds')"
              :label="t('gamedata.filters.kind')"
              test-id-prefix="gamedata-consumable-kind-filter"
              @update:model-value="setKind"
            />
          </div>
        </template>

        <template v-else-if="activeModule === 'currencies'">
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.key') }}
            </span>
            <CodexPillFilter
              :model-value="selectedCurrencyKey"
              :options="currencyKeyOptions"
              :all-label="t('gamedata.filters.allKeys')"
              :label="t('gamedata.filters.key')"
              test-id-prefix="gamedata-currency-key-filter"
              @update:model-value="setCurrencyKey"
            />
          </div>
        </template>

        <template v-else-if="activeModule === 'railjack'">
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.house') }}
            </span>
            <CodexPillFilter
              :model-value="selectedHouse"
              :options="railjackHouseOptions"
              :all-label="t('gamedata.filters.allHouses')"
              :label="t('gamedata.filters.house')"
              test-id-prefix="gamedata-house-filter"
              @update:model-value="setHouse"
            />
          </div>
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.category') }}
            </span>
            <CodexPillFilter
              :model-value="selectedCategory"
              :options="railjackCategoryOptions"
              :all-label="t('gamedata.filters.allCategories')"
              :label="t('gamedata.filters.category')"
              test-id-prefix="gamedata-category-filter"
              @update:model-value="setCategory"
            />
          </div>
          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('gamedata.filters.mark') }}
            </span>
            <CodexPillFilter
              :model-value="selectedMark"
              :options="railjackMarkOptions"
              :all-label="t('gamedata.filters.allMarks')"
              :label="t('gamedata.filters.mark')"
              test-id-prefix="gamedata-mark-filter"
              @update:model-value="setMark"
            />
          </div>
        </template>

        <div class="space-y-2 border-t border-default/60 pt-3">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div class="w-full sm:max-w-md">
              <label for="gamedata-search" class="mb-1 block text-xs font-medium text-muted">
                {{ t('gamedata.searchLabel') }}
              </label>
              <UInput
                id="gamedata-search"
                v-model="searchInput"
                type="search"
                size="md"
                class="w-full"
                maxlength="100"
                :placeholder="t('gamedata.searchPlaceholder', { module: activeModuleLabel })"
                :aria-label="t('gamedata.searchLabel')"
                data-testid="gamedata-search"
              />
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span v-if="total !== null" class="tabular-nums" data-testid="gamedata-total">
                {{ t('gamedata.total', { total }) }}
              </span>
            </div>
          </div>
          <p class="text-xs text-muted">{{ t('gamedata.searchHint') }}</p>
        </div>
      </div>
    </UCard>

    <div>
      <div
        v-if="listQuery.isPending.value"
        class="py-10 text-center text-sm text-muted"
        data-testid="gamedata-loading"
      >
        {{ t('gamedata.loading') }}
      </div>
      <UCard v-else-if="listQuery.isError.value" data-testid="gamedata-load-error">
        <div class="py-8 text-center">
          <p class="font-medium text-highlighted">{{ t('gamedata.loadFailedTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('gamedata.loadFailedDescription') }}</p>
        </div>
      </UCard>
      <template v-else-if="listQuery.data.value">
        <div
          v-if="items.length === 0"
          class="rounded-xl border border-default bg-default/40 px-4 py-10 text-center"
          data-testid="gamedata-empty"
        >
          <p class="font-medium text-highlighted">{{ t('gamedata.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('gamedata.emptyDescription') }}</p>
        </div>
        <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="gamedata-grid">
          <RouterLink
            v-for="item in items"
            :key="item.id"
            :to="{ name: 'gamedata-detail', params: { module: activeModule, id: item.id } }"
            class="group flex flex-col gap-3 rounded-2xl border border-default bg-default/40 p-4 transition hover:border-primary/50 hover:bg-elevated/30"
            :data-testid="`gamedata-card-${item.id}`"
          >
            <div class="flex items-start gap-3">
              <CatalogImage
                :src="item.imageUrl"
                :alt="item.name"
                class="size-14 shrink-0"
                :icon="activeModuleIcon"
              />
              <div class="min-w-0 flex-1">
                <h2
                  class="line-clamp-2 text-sm font-semibold leading-5 text-highlighted group-hover:text-primary"
                >
                  {{ item.name }}
                </h2>
                <p
                  v-if="item.nameEn && item.nameEn !== item.name"
                  class="mt-0.5 truncate text-xs text-muted"
                >
                  {{ item.nameEn }}
                </p>
                <div class="mt-1.5 flex flex-wrap items-center gap-1">
                  <UBadge
                    v-for="badge in itemBadges(item)"
                    :key="badge"
                    color="neutral"
                    variant="soft"
                    size="xs"
                  >
                    {{ badge }}
                  </UBadge>
                </div>
              </div>
            </div>

            <p v-if="item.description" class="line-clamp-2 text-xs leading-5 text-muted">
              {{ item.description }}
            </p>

            <div class="mt-auto flex items-center justify-between gap-2 text-xs text-muted">
              <span v-if="item.drops.length > 0" class="tabular-nums">
                {{ t('gamedata.card.drops', { count: item.drops.length }) }}
              </span>
              <span v-else />
              <UIcon
                name="i-tabler-chevron-right"
                class="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
              />
            </div>
          </RouterLink>
        </div>

        <div class="mt-6">
          <DatabasePagination
            :page="currentPage"
            :total-pages="totalPages"
            @update:page="setPage"
          />
        </div>
      </template>
    </div>
  </div>
</template>
