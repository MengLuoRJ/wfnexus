<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchComponentDetail,
  fetchConsumableDetail,
  fetchCosmeticDetail,
  fetchCurrencyDetail,
  fetchRailjackDetail,
  type GamedataComponent,
  type GamedataConsumable,
  type GamedataCosmetic,
  type GamedataCurrency,
  type GamedataDetailDto,
  type GamedataEntityRef,
  type GamedataRailjackPart,
} from '@/api/gamedata'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import GamedataEntityLink from '@/components/GamedataEntityLink.vue'
import GamedataRecipeNode from '@/components/GamedataRecipeNode.vue'
import { formatBuildSeconds } from '@/lib/crafting'
import {
  GAMEDATA_HOME_ICON,
  GAMEDATA_MODULE_ICONS,
  gamedataDropsToEntries,
  isGamedataModuleKey,
  type GamedataModuleKey,
} from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'

type GamedataDetailItem =
  | GamedataComponent
  | GamedataCosmetic
  | GamedataCurrency
  | GamedataConsumable
  | GamedataRailjackPart

interface GamedataMetaRow {
  label: string
  value: string
  link?: GamedataEntityRef | null
}

const { t, locale } = useI18n()
const colon = computed(() => (locale.value.startsWith('zh') ? '：' : ':'))
const route = useRoute()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const moduleKey = computed<GamedataModuleKey | null>(() => {
  const value = route.params.module
  return isGamedataModuleKey(value) ? value : null
})
const selectedId = computed(() => {
  const value = route.params.id
  return typeof value === 'string' ? value : ''
})

const detailQuery = useQuery({
  queryKey: computed(() => [
    'gamedata',
    moduleKey.value ?? 'invalid',
    'detail',
    preferences.realm,
    apiLang.value,
    selectedId.value,
  ]),
  queryFn: async (): Promise<GamedataDetailDto<GamedataDetailItem>> => {
    const module = moduleKey.value
    if (!module) throw new Error('Invalid gamedata module')
    const lang = apiLang.value
    const id = selectedId.value
    switch (module) {
      case 'components':
        return fetchComponentDetail(lang, id)
      case 'cosmetics':
        return fetchCosmeticDetail(lang, id)
      case 'currencies':
        return fetchCurrencyDetail(lang, id)
      case 'consumables':
        return fetchConsumableDetail(lang, id)
      case 'railjack':
        return fetchRailjackDetail(lang, id)
    }
  },
  enabled: computed(() => Boolean(moduleKey.value) && Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed<GamedataDetailItem | null>(() => detailQuery.data.value?.item ?? null)
const detailNotFound = computed(() => getHttpStatus(detailQuery.error.value) === 404)
const moduleLabel = computed(() =>
  moduleKey.value ? t(`gamedata.modules.${moduleKey.value}`) : t('gamedata.title'),
)
const moduleIcon = computed(() =>
  moduleKey.value ? GAMEDATA_MODULE_ICONS[moduleKey.value] : GAMEDATA_HOME_ICON,
)

useHead({
  title: computed(() =>
    detail.value ? `${detail.value.name} · ${moduleLabel.value}` : t('meta.gamedataDetailTitle'),
  ),
})

const componentDetail = computed(() =>
  moduleKey.value === 'components' && detail.value ? (detail.value as GamedataComponent) : null,
)
const cosmeticDetail = computed(() =>
  moduleKey.value === 'cosmetics' && detail.value ? (detail.value as GamedataCosmetic) : null,
)
const currencyDetail = computed(() =>
  moduleKey.value === 'currencies' && detail.value ? (detail.value as GamedataCurrency) : null,
)
const consumableDetail = computed(() =>
  moduleKey.value === 'consumables' && detail.value ? (detail.value as GamedataConsumable) : null,
)
const railjackDetail = computed(() =>
  moduleKey.value === 'railjack' && detail.value ? (detail.value as GamedataRailjackPart) : null,
)

const componentRecipe = computed(() => componentDetail.value?.recipe ?? null)
const recipeItems = computed(() => componentRecipe.value?.items ?? [])

const backLink = computed(() =>
  moduleKey.value && moduleKey.value !== 'components'
    ? { name: 'gamedata-home', query: { module: moduleKey.value } }
    : { name: 'gamedata-home' },
)

function componentKindLabel(kind: string): string {
  return t(`gamedata.componentKinds.${kind}`)
}

function cosmeticKindLabel(kind: string): string {
  return t(`gamedata.cosmeticKinds.${kind}`)
}

function consumableKindLabel(kind: string): string {
  return t(`gamedata.consumableKinds.${kind}`)
}

function railjackCategoryLabel(category: string): string {
  return t(`gamedata.railjackCategories.${category}`)
}

const detailBadges = computed<string[]>(() => {
  if (!detail.value) return []
  if (componentDetail.value) {
    return [componentKindLabel(componentDetail.value.kind)]
  }
  if (cosmeticDetail.value) {
    return [
      cosmeticKindLabel(cosmeticDetail.value.kind),
      cosmeticDetail.value.tradable ? t('gamedata.card.tradable') : t('gamedata.card.untradable'),
    ]
  }
  if (currencyDetail.value) {
    return [currencyDetail.value.key]
  }
  if (consumableDetail.value) {
    const badges = [consumableKindLabel(consumableDetail.value.kind)]
    if (consumableDetail.value.durationDays !== null) {
      badges.push(t('gamedata.card.durationDays', { days: consumableDetail.value.durationDays }))
    }
    return badges
  }
  if (railjackDetail.value) {
    const badges = [railjackCategoryLabel(railjackDetail.value.category)]
    if (railjackDetail.value.house) badges.push(railjackDetail.value.house)
    if (railjackDetail.value.mark) {
      badges.push(t('gamedata.card.mark', { mark: railjackDetail.value.mark }))
    }
    return badges
  }
  return []
})

const metaRows = computed<GamedataMetaRow[]>(() => {
  const item = detail.value
  if (!item) return []
  const rows: GamedataMetaRow[] = []
  if (componentDetail.value) {
    if (componentDetail.value.slot) {
      rows.push({ label: t('gamedata.detail.slot'), value: componentDetail.value.slot })
    }
    if (componentDetail.value.variant) {
      rows.push({ label: t('gamedata.detail.variant'), value: componentDetail.value.variant })
    }
    if (componentDetail.value.blueprintName) {
      rows.push({
        label: t('gamedata.detail.blueprintName'),
        value: componentDetail.value.blueprintName,
      })
    }
  } else if (cosmeticDetail.value) {
    rows.push({
      label: t('gamedata.detail.tradable'),
      value: cosmeticDetail.value.tradable
        ? t('gamedata.card.tradable')
        : t('gamedata.card.untradable'),
    })
  } else if (currencyDetail.value) {
    rows.push({ label: t('gamedata.detail.key'), value: currencyDetail.value.key })
    if (currencyDetail.value.resourceId) {
      rows.push({
        label: t('gamedata.detail.resourceId'),
        value: currencyDetail.value.resourceId,
        link: { module: 'catalog', kind: 'resource', id: currencyDetail.value.resourceId },
      })
    }
  } else if (consumableDetail.value) {
    rows.push({
      label: t('gamedata.detail.kind'),
      value: consumableKindLabel(consumableDetail.value.kind),
    })
    if (consumableDetail.value.durationDays !== null) {
      rows.push({
        label: t('gamedata.detail.durationDays'),
        value: t('gamedata.card.durationDays', { days: consumableDetail.value.durationDays }),
      })
    }
  } else if (railjackDetail.value) {
    rows.push({ label: t('gamedata.detail.key'), value: railjackDetail.value.key })
    if (railjackDetail.value.house) {
      rows.push({ label: t('gamedata.detail.house'), value: railjackDetail.value.house })
    }
    rows.push({
      label: t('gamedata.detail.category'),
      value: railjackCategoryLabel(railjackDetail.value.category),
    })
    if (railjackDetail.value.mark) {
      rows.push({ label: t('gamedata.detail.mark'), value: railjackDetail.value.mark })
    }
  }
  if (item.uniqueName) {
    rows.push({ label: t('gamedata.detail.uniqueName'), value: item.uniqueName })
  }
  return rows
})

const dropEntries = computed(() => gamedataDropsToEntries(detail.value?.drops ?? []))

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatBuildTime(seconds: number): string {
  return formatBuildSeconds(seconds, {
    d: t('database.entity.days'),
    h: t('database.entity.hours'),
    m: t('database.entity.minutes'),
    s: t('database.entity.seconds'),
  })
}
</script>

<template>
  <div class="space-y-5" data-testid="gamedata-detail-page">
    <RouterLink
      :to="backLink"
      class="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
      data-testid="gamedata-detail-back"
    >
      <UIcon name="i-tabler-arrow-left" class="size-4" />
      {{ t('gamedata.detail.back', { module: moduleLabel }) }}
    </RouterLink>

    <UCard v-if="!moduleKey || !selectedId">
      <UAlert
        color="error"
        variant="subtle"
        icon="i-tabler-alert-circle"
        :title="t('gamedata.detail.notFound')"
        description=""
        data-testid="gamedata-detail-invalid"
      />
    </UCard>

    <UCard v-else-if="detailQuery.isPending.value && !detail">
      <div class="space-y-3" data-testid="gamedata-detail-loading">
        <p class="text-sm text-muted">{{ t('gamedata.detail.loading') }}</p>
        <div class="h-28 animate-pulse rounded-xl bg-elevated" />
        <div class="h-48 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="detailQuery.isError.value && !detail">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="detailNotFound ? t('gamedata.detail.notFound') : t('gamedata.detail.loadFailed')"
          :description="detailNotFound ? '' : t('gamedata.detail.loadFailedDescription')"
          data-testid="gamedata-detail-error"
        />
        <UButton
          v-if="!detailNotFound"
          variant="outline"
          color="neutral"
          size="sm"
          @click="detailQuery.refetch()"
        >
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="detail">
      <UCard>
        <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
          <CatalogImage
            :src="detail.imageUrl"
            :alt="detail.name"
            class="size-28 shrink-0 sm:size-32"
            :icon="moduleIcon"
            data-testid="gamedata-detail-image"
          />
          <div class="min-w-0 flex-1 space-y-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                  {{ detail.name }}
                </h1>
                <UBadge color="primary" variant="soft" size="sm">{{ moduleLabel }}</UBadge>
                <UBadge
                  v-for="badge in detailBadges"
                  :key="badge"
                  color="neutral"
                  variant="soft"
                  size="sm"
                >
                  {{ badge }}
                </UBadge>
              </div>
              <p class="mt-1 text-sm text-muted" data-testid="gamedata-detail-name-en">
                {{ t('gamedata.detail.englishName') }}{{ colon }}{{ detail.nameEn || '—' }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('gamedata.card.drops', { count: detail.drops.length }) }}
              </UBadge>
            </div>
          </div>
        </div>
      </UCard>

      <UCard>
        <section>
          <h2 class="text-sm font-semibold text-highlighted">
            {{ t('database.entity.descriptionTitle') }}
          </h2>
          <p
            v-if="detail.description"
            class="mt-2 whitespace-pre-line text-sm leading-6 text-toned"
            data-testid="gamedata-detail-description"
          >
            {{ detail.description }}
          </p>
          <p v-else class="mt-2 text-sm text-muted">
            {{ t('gamedata.detail.noDescription') }}
          </p>
        </section>
      </UCard>

      <UCard v-if="metaRows.length || componentDetail?.parent">
        <div class="space-y-4">
          <dl v-if="metaRows.length" class="grid gap-2 sm:grid-cols-2">
            <div
              v-for="row in metaRows"
              :key="`${row.label}-${row.value}`"
              class="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-default px-3 py-2 text-sm"
            >
              <dt class="text-xs text-muted">{{ row.label }}</dt>
              <dd class="min-w-0 text-right text-toned">
                <GamedataEntityLink v-if="row.link" :entity="row.link" :label="row.value" />
                <span v-else class="break-words">{{ row.value }}</span>
              </dd>
            </div>
          </dl>

          <div
            v-if="componentDetail?.parent"
            class="flex flex-wrap items-center gap-2 rounded-lg border border-default px-3 py-2 text-sm"
            data-testid="gamedata-component-parent"
          >
            <span class="text-xs text-muted">{{ t('gamedata.detail.parent') }}</span>
            <GamedataEntityLink
              :entity="componentDetail.parent"
              :label="componentDetail.parent.id"
            />
          </div>
        </div>
      </UCard>

      <UCard v-if="componentDetail" data-testid="gamedata-recipe-card">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('gamedata.detail.recipeTitle') }}
            </h2>
            <div v-if="componentRecipe" class="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                v-if="componentRecipe.credits !== null"
                class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1"
              >
                <img
                  src="/codex/icons/credits.webp"
                  alt=""
                  aria-hidden="true"
                  class="size-4 shrink-0 object-contain"
                  data-testid="gamedata-recipe-credits-icon"
                />
                <span class="text-toned">
                  {{
                    t('database.entity.credits', { count: formatNumber(componentRecipe.credits) })
                  }}
                </span>
              </span>
              <span
                v-if="componentRecipe.buildTime !== null"
                class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1 text-toned"
              >
                <UIcon name="i-tabler-clock" class="size-4 shrink-0 text-primary" />
                <span>
                  {{
                    t('database.entity.buildTime', {
                      time: formatBuildTime(componentRecipe.buildTime),
                    })
                  }}
                </span>
              </span>
            </div>
          </div>

          <template v-if="componentRecipe">
            <ul v-if="recipeItems.length" class="space-y-1.5" data-testid="gamedata-recipe-tree">
              <GamedataRecipeNode
                v-for="(item, index) in recipeItems"
                :key="`${item.uniqueName}-${index}`"
                :item="item"
                :depth="0"
                :ancestor-ids="[]"
              />
            </ul>
            <p v-else class="text-sm text-muted">
              {{ t('gamedata.detail.recipeNoParts') }}
            </p>
          </template>
          <p v-else class="text-sm text-muted">
            {{ t('gamedata.detail.recipeNone') }}
          </p>
        </div>
      </UCard>

      <UCard data-testid="gamedata-drops-card">
        <EntityDrops :drops="dropEntries" />
      </UCard>
    </template>
  </div>
</template>
