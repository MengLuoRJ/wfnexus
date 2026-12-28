<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  fetchGamedataComponents,
  fetchGamedataConsumables,
  fetchGamedataCosmetics,
  fetchGamedataCurrencies,
  fetchGamedataOverview,
  fetchGamedataRailjack,
  type GamedataComponent,
  type GamedataConsumable,
  type GamedataCosmetic,
  type GamedataCurrency,
  type GamedataLibraryEntity,
  type GamedataLibraryListDto,
  type GamedataLibraryModule,
  type GamedataRailjackPart,
} from '@/api/gamedata'
import {
  GAMEDATA_LIBRARY_MODULES,
  GAMEDATA_MODULE_META,
  gamedataDetailPath,
  isGamedataLibraryModule,
} from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import CatalogImage from '@/components/CatalogImage.vue'

const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const COMPONENT_KINDS = ['aspect', 'part', 'blueprint'] as const
const COSMETIC_KINDS = [
  'scene',
  'decoration',
  'noggle',
  'simulacrum',
  'syandana',
  'emote',
  'stencil',
  'armor',
  'skin',
  'sigil',
  'ephemera',
] as const
const CONSUMABLE_KINDS = ['booster', 'consumable'] as const
const RAILJACK_HOUSES = ['Lavan', 'Vidar', 'Zetki'] as const
const RAILJACK_CATEGORIES = ['engine', 'reactor', 'plating', 'shield', 'weapon', 'other'] as const
const RAILJACK_MARKS = ['I', 'II', 'III', 'IV'] as const

const activeModule = computed<GamedataLibraryModule>(() => {
  const value = route.query.module
  return isGamedataLibraryModule(value) ? value : 'components'
})

const q = ref('')
const appliedQ = ref('')
const page = ref(1)
const componentKind = ref('__all__')
const componentParentId = ref(typeof route.query.parentId === 'string' ? route.query.parentId : '')
const cosmeticKind = ref('__all__')
const consumableKind = ref('__all__')
const railjackHouse = ref('__all__')
const railjackCategory = ref('__all__')
const railjackMark = ref('__all__')

let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
    page.value = 1
  }, 300)
})

watch(
  () => route.query.parentId,
  (value) => {
    if (activeModule.value !== 'components') return
    componentParentId.value = typeof value === 'string' ? value : ''
  },
)

watch([componentKind, componentParentId, cosmeticKind, consumableKind], () => {
  page.value = 1
})
watch([railjackHouse, railjackCategory, railjackMark], () => {
  page.value = 1
})

watch(activeModule, (next) => {
  q.value = ''
  appliedQ.value = ''
  page.value = 1
  componentKind.value = '__all__'
  componentParentId.value =
    next === 'components' && typeof route.query.parentId === 'string' ? route.query.parentId : ''
  cosmeticKind.value = '__all__'
  consumableKind.value = '__all__'
  railjackHouse.value = '__all__'
  railjackCategory.value = '__all__'
  railjackMark.value = '__all__'
})

function selectModule(key: GamedataLibraryModule) {
  if (key === activeModule.value) return
  void router.replace({ path: '/gamedata', query: { module: key } })
}

const searchPlaceholder = computed(() => {
  switch (activeModule.value) {
    case 'components':
      return t('gamedata.searchComponents')
    case 'cosmetics':
      return t('gamedata.searchCosmetics')
    case 'currencies':
      return t('gamedata.searchCurrencies')
    case 'consumables':
      return t('gamedata.searchConsumables')
    case 'railjack':
      return t('gamedata.searchRailjack')
    default:
      return t('gamedata.searchComponents')
  }
})

function kindLabel(group: string, key: string): string {
  const path = `gamedata.kinds.${group}.${key}`
  return te(path) ? t(path) : key
}

const componentKindOptions = computed(() => [
  { value: '__all__', label: t('gamedata.kindAll') },
  ...COMPONENT_KINDS.map((key) => ({ value: key, label: kindLabel('components', key) })),
])
const cosmeticKindOptions = computed(() => [
  { value: '__all__', label: t('gamedata.kindAll') },
  ...COSMETIC_KINDS.map((key) => ({ value: key, label: kindLabel('cosmetics', key) })),
])
const consumableKindOptions = computed(() => [
  { value: '__all__', label: t('gamedata.kindAll') },
  ...CONSUMABLE_KINDS.map((key) => ({ value: key, label: kindLabel('consumables', key) })),
])
const railjackHouseOptions = computed(() => [
  { value: '__all__', label: t('gamedata.houseAll') },
  ...RAILJACK_HOUSES.map((key) => ({ value: key, label: t(`gamedata.railjackHouses.${key}`) })),
])
const railjackCategoryOptions = computed(() => [
  { value: '__all__', label: t('gamedata.categoryAll') },
  ...RAILJACK_CATEGORIES.map((key) => ({
    value: key,
    label: kindLabel('railjackCategories', key),
  })),
])
const railjackMarkOptions = computed(() => [
  { value: '__all__', label: t('gamedata.markAll') },
  ...RAILJACK_MARKS.map((key) => ({ value: key, label: t(`gamedata.marks.${key}`) })),
])

const overviewQuery = useQuery({
  queryKey: computed(() => ['gamedata-overview', preferences.realm, lang.value]),
  queryFn: () => fetchGamedataOverview(lang.value),
})
const moduleCounts = computed<Partial<Record<GamedataLibraryModule, number>>>(() => {
  const data = overviewQuery.data.value
  if (!data) return {}
  const counts: Partial<Record<GamedataLibraryModule, number>> = {}
  for (const entry of data.modules) counts[entry.key] = entry.count
  return counts
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'gamedata-list',
    activeModule.value,
    preferences.realm,
    lang.value,
    appliedQ.value,
    activeModule.value === 'components' ? `${componentKind.value}:${componentParentId.value}` : '',
    activeModule.value === 'cosmetics' ? cosmeticKind.value : '',
    activeModule.value === 'consumables' ? consumableKind.value : '',
    activeModule.value === 'railjack'
      ? `${railjackHouse.value}:${railjackCategory.value}:${railjackMark.value}`
      : '',
    page.value,
  ]),
  queryFn: (): Promise<GamedataLibraryListDto> => {
    const search = appliedQ.value || undefined
    switch (activeModule.value) {
      case 'components':
        return fetchGamedataComponents(lang.value, {
          q: search,
          kind:
            componentKind.value === '__all__'
              ? undefined
              : (componentKind.value as GamedataComponent['kind']),
          parentId: componentParentId.value || undefined,
          page: page.value,
        })
      case 'cosmetics':
        return fetchGamedataCosmetics(lang.value, {
          q: search,
          kind:
            cosmeticKind.value === '__all__'
              ? undefined
              : (cosmeticKind.value as GamedataCosmetic['kind']),
          page: page.value,
        })
      case 'currencies':
        return fetchGamedataCurrencies(lang.value, { q: search, page: page.value })
      case 'consumables':
        return fetchGamedataConsumables(lang.value, {
          q: search,
          kind:
            consumableKind.value === '__all__'
              ? undefined
              : (consumableKind.value as GamedataConsumable['kind']),
          page: page.value,
        })
      case 'railjack':
        return fetchGamedataRailjack(lang.value, {
          q: search,
          house:
            railjackHouse.value === '__all__'
              ? undefined
              : (railjackHouse.value as NonNullable<GamedataRailjackPart['house']>),
          category:
            railjackCategory.value === '__all__'
              ? undefined
              : (railjackCategory.value as GamedataRailjackPart['category']),
          mark:
            railjackMark.value === '__all__'
              ? undefined
              : (railjackMark.value as NonNullable<GamedataRailjackPart['mark']>),
          page: page.value,
        })
    }
  },
})

type BadgeColor = 'primary' | 'neutral' | 'info' | 'warning' | 'success' | 'secondary'
interface CardBadge {
  label: string
  color: BadgeColor
  variant: 'soft' | 'outline' | 'subtle'
}
interface GamedataCard {
  id: string
  name: string
  nameEn: string
  imageUrl: string | null
  badges: CardBadge[]
  dropCount: number
}

const cards = computed<GamedataCard[]>(() => {
  const items = (listQuery.data.value?.items ?? []) as GamedataLibraryEntity[]
  const currentModule = activeModule.value
  return items.map((entry) => {
    const badges: CardBadge[] = []
    switch (currentModule) {
      case 'components': {
        const item = entry as GamedataComponent
        badges.push({
          label: kindLabel('components', item.kind),
          color: 'primary',
          variant: 'soft',
        })
        if (item.variant) {
          badges.push({
            label: t('gamedata.badges.variant', { variant: item.variant }),
            color: 'neutral',
            variant: 'outline',
          })
        }
        break
      }
      case 'cosmetics': {
        const item = entry as GamedataCosmetic
        badges.push({
          label: kindLabel('cosmetics', item.kind),
          color: 'primary',
          variant: 'soft',
        })
        badges.push({
          label: item.tradable ? t('gamedata.badges.tradable') : t('gamedata.badges.untradable'),
          color: item.tradable ? 'success' : 'neutral',
          variant: 'soft',
        })
        break
      }
      case 'currencies': {
        const item = entry as GamedataCurrency
        if (item.key) {
          badges.push({ label: item.key, color: 'neutral', variant: 'outline' })
        }
        break
      }
      case 'consumables': {
        const item = entry as GamedataConsumable
        badges.push({
          label: kindLabel('consumables', item.kind),
          color: 'primary',
          variant: 'soft',
        })
        if (item.durationDays !== null) {
          badges.push({
            label: t('gamedata.badges.durationDays', { days: item.durationDays }),
            color: 'info',
            variant: 'soft',
          })
        }
        break
      }
      case 'railjack': {
        const item = entry as GamedataRailjackPart
        if (item.house) {
          badges.push({
            label: t(`gamedata.railjackHouses.${item.house}`),
            color: 'primary',
            variant: 'soft',
          })
        }
        badges.push({
          label: kindLabel('railjackCategories', item.category),
          color: 'neutral',
          variant: 'soft',
        })
        if (item.mark) {
          badges.push({
            label: t('gamedata.badges.mark', { mark: item.mark }),
            color: 'info',
            variant: 'outline',
          })
        }
        break
      }
    }
    return {
      id: entry.id,
      name: entry.name,
      nameEn: entry.nameEn,
      imageUrl: entry.imageUrl,
      badges,
      dropCount: entry.drops.length,
    }
  })
})

const currentMeta = computed(() => GAMEDATA_MODULE_META[activeModule.value])

function openDetail(id: string) {
  void router.push(gamedataDetailPath(activeModule.value, id))
}

function clearParentFilter() {
  componentParentId.value = ''
  if (typeof route.query.parentId === 'string') {
    const query: Record<string, string> = { module: activeModule.value }
    for (const [key, value] of Object.entries(route.query)) {
      if (key === 'parentId' || typeof value !== 'string' || !value) continue
      query[key] = value
    }
    void router.replace({ path: '/gamedata', query })
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('gamedata.title')" :subtitle="t('gamedata.subtitle')">
      <span
        v-if="overviewQuery.data.value"
        class="text-[11px] text-muted"
        data-testid="gamedata-version">
        {{ t('gamedata.dataVersion', { version: overviewQuery.data.value.meta.dataVersion }) }}
      </span>
    </PageHeader>

    <div class="mb-3 flex shrink-0 flex-wrap items-center gap-1 border-b border-default pb-2">
      <button
        v-for="moduleKey in GAMEDATA_LIBRARY_MODULES"
        :key="moduleKey"
        type="button"
        class="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
        :class="
          activeModule === moduleKey
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        :data-testid="`gamedata-tab-${moduleKey}`"
        @click="selectModule(moduleKey)">
        <UIcon :name="GAMEDATA_MODULE_META[moduleKey].icon" class="size-4" />
        {{ t(GAMEDATA_MODULE_META[moduleKey].labelKey) }}
        <UBadge
          v-if="moduleCounts[moduleKey] !== undefined"
          color="neutral"
          variant="soft"
          size="sm">
          {{ moduleCounts[moduleKey] }}
        </UBadge>
      </button>
    </div>

    <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
      <UInput
        v-model="q"
        icon="i-tabler-search"
        size="sm"
        class="w-64"
        :placeholder="searchPlaceholder" />
      <template v-if="activeModule === 'components'">
        <USelect v-model="componentKind" :items="componentKindOptions" size="sm" class="w-40" />
        <UButton
          v-if="componentParentId"
          size="sm"
          color="primary"
          variant="soft"
          icon="i-tabler-x"
          :title="t('gamedata.clearParentFilter')"
          @click="clearParentFilter">
          {{ t('gamedata.parentFilter', { id: componentParentId }) }}
        </UButton>
      </template>
      <USelect
        v-else-if="activeModule === 'cosmetics'"
        v-model="cosmeticKind"
        :items="cosmeticKindOptions"
        size="sm"
        class="w-40" />
      <USelect
        v-else-if="activeModule === 'consumables'"
        v-model="consumableKind"
        :items="consumableKindOptions"
        size="sm"
        class="w-40" />
      <template v-else-if="activeModule === 'railjack'">
        <USelect v-model="railjackHouse" :items="railjackHouseOptions" size="sm" class="w-36" />
        <USelect
          v-model="railjackCategory"
          :items="railjackCategoryOptions"
          size="sm"
          class="w-36" />
        <USelect v-model="railjackMark" :items="railjackMarkOptions" size="sm" class="w-28" />
      </template>
      <span class="ml-auto text-[11px] text-muted">
        {{ t('common.total', { total: listQuery.data.value?.total ?? 0 }) }}
      </span>
    </div>

    <LoadingBlock v-if="listQuery.isPending.value" :label="t('common.loading')" />
    <ErrorBlock
      v-else-if="listQuery.isError.value"
      :message="(listQuery.error.value as Error)?.message"
      @retry="listQuery.refetch()" />
    <EmptyState
      v-else-if="!cards.length"
      :icon="currentMeta.icon"
      :title="t('gamedata.emptyTitle')"
      :description="t('gamedata.emptyDescription')" />
    <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <button
          v-for="card in cards"
          :key="card.id"
          type="button"
          class="group flex min-w-0 items-center gap-3 rounded-xl border border-default bg-elevated/25 p-2.5 text-left transition-colors hover:border-primary/45 hover:bg-elevated/60"
          data-testid="gamedata-card"
          @click="openDetail(card.id)">
          <CatalogImage
            :src="card.imageUrl"
            :alt="card.name"
            :icon="currentMeta.icon"
            class="size-12 shrink-0" />
          <span class="min-w-0 flex-1">
            <span
              class="block truncate text-sm font-medium text-highlighted group-hover:text-primary">
              {{ card.name }}
            </span>
            <span
              v-if="card.nameEn && card.nameEn !== card.name"
              class="block truncate text-[11px] text-muted">
              {{ card.nameEn }}
            </span>
            <span class="mt-1.5 flex flex-wrap items-center gap-1">
              <UBadge
                v-for="badge in card.badges"
                :key="badge.label"
                :color="badge.color"
                :variant="badge.variant"
                size="sm">
                {{ badge.label }}
              </UBadge>
              <UBadge v-if="card.dropCount > 0" color="neutral" variant="outline" size="sm">
                {{ t('gamedata.badges.dropCount', { count: card.dropCount }) }}
              </UBadge>
            </span>
          </span>
          <UIcon name="i-tabler-chevron-right" class="size-4 shrink-0 text-muted" />
        </button>
      </div>
      <PaginationBar
        :page="listQuery.data.value?.page ?? 1"
        :total-pages="listQuery.data.value?.totalPages ?? 1"
        :total="listQuery.data.value?.total ?? 0"
        @update:page="page = $event" />
    </div>
  </div>
</template>
