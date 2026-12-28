<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchItemsResources,
  type CatalogEntityKind,
  type ItemsResourcesGroup,
} from '@/api/database'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CodexDropLookup from '@/components/CodexDropLookup.vue'
import CodexPillFilter from '@/components/CodexPillFilter.vue'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  group: ItemsResourcesGroup
}>()

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

const isArsenal = computed(() => props.group === 'arsenal')
const boardKey = computed(() => (isArsenal.value ? 'arsenal' : 'items'))
const pageKey = computed(() => (isArsenal.value ? 'arsenalPage' : 'itemsPage'))

useHead({
  title: computed(() =>
    isArsenal.value ? t('meta.codexArsenalTitle') : t('meta.codexItemsTitle'),
  ),
})

const activeTab = computed<'list' | 'drops'>(() =>
  route.query.tab === 'drops' ? 'drops' : 'list',
)
const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedKind = computed<CatalogEntityKind | null>(() => {
  if (route.query.kind === 'item' || route.query.kind === 'resource') return route.query.kind
  return null
})
const selectedCategory = computed(() => normalizeOptionalQuery(route.query.category))
const selectedSubtype = computed(() => normalizeOptionalQuery(route.query.subtype))
const selectedVariant = computed(() => normalizeOptionalQuery(route.query.variant))
const selectedMaxMastery = computed<number | null>(() => {
  const raw = normalizeOptionalQuery(route.query.maxMastery)
  if (!raw || !/^\d+$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) && value >= 0 && value <= 99 ? value : null
})
const page = computed(() => parsePageQuery(route.query.page, 1))

const KIND_ROUTES: Record<CatalogEntityKind, string> = {
  item: 'codex-item-detail',
  resource: 'codex-resource-detail',
}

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

function setTab(tab: 'list' | 'drops') {
  updateQuery({ tab: tab === 'drops' ? 'drops' : undefined })
}

function setKind(kind: CatalogEntityKind | null) {
  const nextCategory =
    kind && selectedCategory.value && !selectedCategory.value.startsWith(`${kind}:`)
      ? undefined
      : selectedCategory.value ?? undefined
  updateQuery({
    kind: kind ?? undefined,
    category: nextCategory,
    subtype: undefined,
    variant: undefined,
    page: undefined,
  })
}

function setCategory(category: string | null) {
  if (!category) {
    updateQuery({
      category: undefined,
      subtype: undefined,
      variant: undefined,
      page: undefined,
    })
    return
  }
  if (isArsenal.value) {
    updateQuery({
      category,
      subtype: undefined,
      variant: undefined,
      page: undefined,
    })
    return
  }
  const kind = category.startsWith('item:') ? 'item' : 'resource'
  updateQuery({ category, kind, subtype: undefined, variant: undefined, page: undefined })
}

function setSubtype(subtype: string | null) {
  updateQuery({ subtype: subtype ?? undefined, page: undefined })
}

function setVariant(variant: string | null) {
  updateQuery({ variant: variant ?? undefined, page: undefined })
}

function onMasterySelect(value: unknown) {
  if (typeof value !== 'string') return
  updateQuery({
    maxMastery: value === 'all' ? undefined : value,
    page: undefined,
  })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
}

const searchInput = ref(queryText.value)
let searchTimer: number | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value.trim()) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) {
      updateQuery({ q: next || undefined, page: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [
    'database',
    'items-resources',
    preferences.realm,
    apiLang.value,
    props.group,
    queryText.value,
    isArsenal.value ? null : selectedKind.value,
    selectedCategory.value,
    isArsenal.value ? selectedSubtype.value : null,
    isArsenal.value ? selectedVariant.value : null,
    isArsenal.value ? selectedMaxMastery.value : null,
    page.value,
  ]),
  queryFn: () =>
    fetchItemsResources(apiLang.value, {
      q: queryText.value || undefined,
      kind: isArsenal.value ? undefined : (selectedKind.value ?? undefined),
      category: selectedCategory.value ?? undefined,
      group: props.group,
      subtype: isArsenal.value ? (selectedSubtype.value ?? undefined) : undefined,
      variant: isArsenal.value ? (selectedVariant.value ?? undefined) : undefined,
      maxMastery:
        isArsenal.value && selectedMaxMastery.value !== null
          ? selectedMaxMastery.value
          : undefined,
      page: page.value,
    }),
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

watch(
  () => data.value,
  (value) => {
    if (value && page.value > value.totalPages) {
      updateQuery({
        page: value.totalPages > 1 ? String(value.totalPages) : undefined,
      })
    }
  },
)

const kindPillOptions = computed(() => {
  const kinds = data.value?.facets.kinds ?? []
  const itemCount = kinds.find((entry) => entry.key === 'item')?.count ?? 0
  const resourceCount = kinds.find((entry) => entry.key === 'resource')?.count ?? 0
  return {
    allCount: itemCount + resourceCount,
    options: [
      { key: 'item', label: t('database.entityKinds.item'), count: itemCount },
      { key: 'resource', label: t('database.entityKinds.resource'), count: resourceCount },
    ],
  }
})

const itemCategories = computed(() => data.value?.facets.items ?? [])
const resourceCategories = computed(() => data.value?.facets.resources ?? [])
const categoryPillOptions = computed(() => {
  const itemOptions = itemCategories.value.map((option) => ({
    key: option.key,
    label: option.name,
    count: option.count,
  }))
  const resourceOptions = isArsenal.value
    ? []
    : resourceCategories.value.map((option) => ({
        key: option.key,
        label: option.name,
        count: option.count,
      }))
  return [...itemOptions, ...resourceOptions]
})

function onKindPillChange(value: string | null) {
  setKind(value === 'item' || value === 'resource' ? value : null)
}

const selectedArsenalCategory = computed(() => {
  if (!isArsenal.value) return null
  const category = selectedCategory.value
  return category?.startsWith('item:') ? category.slice('item:'.length) : null
})

const subtypePillOptions = computed(() =>
  (data.value?.facets.subtypes ?? []).map((option) => ({
    key: option.key,
    label: option.name,
    count: option.count,
  })),
)

const variantPillOptions = computed(() =>
  (data.value?.facets.variants ?? []).map((option) => ({
    key: option.key,
    label: option.name,
    count: option.count,
  })),
)

const subtypeFilterLabel = computed(() => {
  switch (selectedArsenalCategory.value) {
    case 'warframes':
      return t('database.arsenalFilters.warframes')
    case 'companions':
      return t('database.arsenalFilters.companions')
    default:
      return t('database.arsenalFilters.weapons')
  }
})

const masteryFilterItems = computed(() => [
  { value: 'all', label: t('database.arsenalFilters.masteryAny') },
  { value: '0', label: t('database.arsenalFilters.masteryNone') },
  ...Array.from({ length: 17 }, (_, index) => {
    const rank = index + 1
    return {
      value: String(rank),
      label: t('database.arsenalFilters.masteryAtMost', { rank }),
    }
  }),
])

function entryKindLabel(entry: { kind: CatalogEntityKind; categoryKey: string }): string {
  if (isArsenal.value && entry.kind === 'item') {
    const key = entry.categoryKey.replace(/^item:/, '')
    if (key === 'warframes') return t('database.arsenalKinds.warframe')
    if (key === 'primary' || key === 'secondary' || key === 'melee') {
      return t('database.arsenalKinds.weapon')
    }
    if (key === 'companions') return t('database.arsenalKinds.companion')
  }
  return t(`database.entityKinds.${entry.kind}`)
}

function formatMastery(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function entryRoute(entry: { kind: CatalogEntityKind; id: string }) {
  return { name: KIND_ROUTES[entry.kind], params: { id: entry.id } }
}

function entryIcon(kind: CatalogEntityKind): string {
  return kind === 'item' ? 'i-tabler-package' : 'i-tabler-diamond'
}
</script>

<template>
  <div
    class="space-y-6"
    :data-testid="isArsenal ? 'codex-arsenal-page' : 'codex-items-page'"
  >
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t(`codexHub.cards.${boardKey}.title`) }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ realmLabel }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t(`codexHub.${pageKey}.subtitle`) }}</p>
    </div>

    <CodexSectionTabs :active="boardKey" />

    <div
      v-if="!isArsenal"
      class="inline-flex items-center gap-1 rounded-xl border border-default bg-elevated/30 p-1"
      role="tablist"
      :aria-label="t('codexHub.tabsLabel')"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'list'"
        class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
        :class="
          activeTab === 'list'
            ? 'bg-primary/15 text-primary'
            : 'text-muted hover:bg-elevated hover:text-highlighted'
        "
        data-testid="codex-items-tab-list"
        @click="setTab('list')"
      >
        {{ t('codexHub.tabs.list') }}
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'drops'"
        class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
        :class="
          activeTab === 'drops'
            ? 'bg-primary/15 text-primary'
            : 'text-muted hover:bg-elevated hover:text-highlighted'
        "
        data-testid="codex-items-tab-drops"
        @click="setTab('drops')"
      >
        {{ t('codexHub.tabs.drops') }}
      </button>
    </div>

    <CodexDropLookup v-if="!isArsenal && activeTab === 'drops'" kind="item-resource" />

    <template v-if="isArsenal || activeTab !== 'drops'">
      <UCard>
        <div class="space-y-3">
          <div
            v-if="!isArsenal"
            class="flex flex-col gap-1.5 sm:flex-row sm:items-center"
          >
            <span class="w-20 shrink-0 text-xs font-medium text-muted">
              {{ t('codexHub.itemsPage.filterKind') }}
            </span>
            <CodexPillFilter
              :model-value="selectedKind"
              :options="kindPillOptions.options"
              :all-label="t('codexHub.itemsPage.allKinds')"
              :all-count="kindPillOptions.allCount"
              :label="t('codexHub.itemsPage.filterKind')"
              test-id-prefix="catalog-kind"
              @update:model-value="onKindPillChange"
            />
          </div>

          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('codexHub.itemsPage.filterCategory') }}
            </span>
            <CodexPillFilter
              :model-value="selectedCategory"
              :options="categoryPillOptions"
              :all-label="t('codexHub.itemsPage.allCategories')"
              :label="t('codexHub.itemsPage.filterCategory')"
              test-id-prefix="catalog-category"
              @update:model-value="setCategory"
            />
          </div>

          <div
            v-if="isArsenal && subtypePillOptions.length > 0"
            class="flex flex-col gap-1.5 sm:flex-row sm:items-start"
          >
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ subtypeFilterLabel }}
            </span>
            <CodexPillFilter
              :model-value="selectedSubtype"
              :options="subtypePillOptions"
              :all-label="t('codexHub.itemsPage.allKinds')"
              :label="subtypeFilterLabel"
              test-id-prefix="arsenal-subtype"
              @update:model-value="setSubtype"
            />
          </div>

          <div
            v-if="isArsenal && variantPillOptions.length > 0"
            class="flex flex-col gap-1.5 sm:flex-row sm:items-start"
          >
            <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
              {{ t('database.arsenalFilters.variant') }}
            </span>
            <CodexPillFilter
              :model-value="selectedVariant"
              :options="variantPillOptions"
              :all-label="t('codexHub.itemsPage.allKinds')"
              :label="t('database.arsenalFilters.variant')"
              test-id-prefix="arsenal-variant"
              @update:model-value="setVariant"
            />
          </div>

          <div class="space-y-2 border-t border-default/60 pt-3">
            <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div class="w-full sm:max-w-md sm:flex-1">
                <label for="catalog-search" class="mb-1 block text-xs font-medium text-muted">
                  {{ t('database.items.searchLabel') }}
                </label>
                <UInput
                  id="catalog-search"
                  v-model="searchInput"
                  type="search"
                  size="md"
                  class="w-full"
                  maxlength="100"
                  :placeholder="t(`codexHub.${pageKey}.searchPlaceholder`)"
                  :aria-label="t('database.items.searchLabel')"
                  data-testid="catalog-search"
                />
              </div>
              <div v-if="isArsenal" class="w-full sm:w-48">
                <label
                  for="arsenal-mastery-filter"
                  class="mb-1 block text-xs font-medium text-muted"
                >
                  {{ t('database.arsenalFilters.mastery') }}
                </label>
                <USelect
                  id="arsenal-mastery-filter"
                  :model-value="
                    selectedMaxMastery === null ? 'all' : String(selectedMaxMastery)
                  "
                  :items="masteryFilterItems"
                  value-key="value"
                  label-key="label"
                  size="md"
                  :aria-label="t('database.arsenalFilters.mastery')"
                  class="w-full"
                  data-testid="arsenal-mastery-filter"
                  @update:model-value="onMasterySelect"
                />
              </div>
            </div>
            <p class="text-xs text-muted">{{ t('database.items.searchHint') }}</p>
          </div>
        </div>
      </UCard>

      <UCard v-if="isPending && !data">
        <div class="space-y-4" data-testid="catalog-loading">
          <p class="text-sm text-muted">{{ t(`codexHub.${pageKey}.loading`) }}</p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="index in 9" :key="index" class="h-24 animate-pulse rounded-xl bg-elevated" />
          </div>
        </div>
      </UCard>

      <UCard v-else-if="isError && !data">
        <div class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="t(`codexHub.${pageKey}.loadFailedTitle`)"
            :description="t(`codexHub.${pageKey}.loadFailedDescription`)"
            data-testid="catalog-error"
          />
          <UButton variant="outline" color="neutral" @click="refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>
      </UCard>

      <template v-else-if="data">
        <UCard>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <span class="font-medium text-highlighted" data-testid="catalog-total">
              {{ t(`codexHub.${pageKey}.total`, { total: data.total }) }}
            </span>
          </div>

          <div
            v-if="data.entries.length === 0"
            class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
            data-testid="catalog-empty"
          >
            <p class="font-medium text-highlighted">{{ t(`codexHub.${pageKey}.emptyTitle`) }}</p>
            <p class="mt-1 text-sm text-muted">{{ t(`codexHub.${pageKey}.emptyDescription`) }}</p>
          </div>

          <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <RouterLink
              v-for="entry in data.entries"
              :key="`${entry.kind}-${entry.id}`"
              :to="entryRoute(entry)"
              class="flex items-start gap-3 rounded-xl border border-default p-3 text-left transition-colors hover:border-primary/50"
              :data-testid="`catalog-card-${entry.kind}-${entry.id}`"
            >
              <CatalogImage
                :src="entry.imageUrl"
                :alt="entry.name"
                class="size-16 shrink-0"
                :icon="entryIcon(entry.kind)"
              />
              <span class="min-w-0 flex-1 space-y-1.5">
                <span class="flex flex-wrap items-center gap-1.5">
                  <span class="break-words text-sm font-medium leading-5 text-highlighted">
                    {{ entry.name }}
                  </span>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ entryKindLabel(entry) }}
                  </UBadge>
                  <UBadge v-if="entry.isPrime" color="warning" variant="soft" size="sm">
                    {{ t('database.entity.prime') }}
                  </UBadge>
                </span>
                <span
                  v-if="entry.nameEn && entry.nameEn !== entry.name"
                  class="block break-words text-xs text-muted"
                >
                  {{ entry.nameEn }}
                </span>
                <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                  <span>{{ entry.categoryName }}</span>
                  <span v-if="entry.typeName && entry.typeName !== entry.categoryName">
                    · {{ entry.typeName }}
                  </span>
                  <span v-if="entry.masteryReq && entry.masteryReq > 0">
                    · {{ t('database.entity.mastery', { value: entry.masteryReq }) }}
                  </span>
                  <span v-if="entry.masteryXp" data-testid="catalog-card-mastery-xp">
                    · {{ t('database.entity.masteryXp', { value: formatMastery(entry.masteryXp) }) }}
                  </span>
                  <span v-if="entry.hasRecipe">· {{ t('database.items.cardRecipe') }}</span>
                  <span v-if="entry.dropCount > 0">
                    · {{ t('database.items.cardDrops', { count: entry.dropCount }) }}
                  </span>
                </span>
              </span>
            </RouterLink>
          </div>

          <DatabasePagination
            v-if="data.entries.length > 0"
            class="mt-4"
            :page="page"
            :total-pages="data.totalPages"
            @update:page="setPage"
          />
        </UCard>
      </template>
    </template>
  </div>
</template>
