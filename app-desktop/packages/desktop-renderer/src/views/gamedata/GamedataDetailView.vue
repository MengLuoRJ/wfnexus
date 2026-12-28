<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  fetchGamedataComponents,
  fetchGamedataDetail,
  type GamedataComponent,
  type GamedataConsumable,
  type GamedataCosmetic,
  type GamedataCurrency,
  type GamedataEntityRef,
  type GamedataLibraryEntity,
  type GamedataLibraryModule,
  type GamedataRailjackPart,
} from '@/api/gamedata'
import {
  GAMEDATA_MODULE_META,
  formatGamedataChance,
  gamedataDetailPath,
  isGamedataLibraryModule,
  normalizeDropRarityKey,
} from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import CatalogImage from '@/components/CatalogImage.vue'
import RarityBadge from '@/components/RarityBadge.vue'

const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const moduleKey = computed<GamedataLibraryModule>(() => {
  const value = route.params.module
  return isGamedataLibraryModule(value) ? value : 'components'
})
const entityId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const detailQuery = useQuery({
  queryKey: computed(() => [
    'gamedata-detail',
    moduleKey.value,
    preferences.realm,
    lang.value,
    entityId.value,
  ]),
  queryFn: () => fetchGamedataDetail(moduleKey.value, lang.value, entityId.value),
  enabled: computed(() => Boolean(entityId.value)),
})
const item = computed<GamedataLibraryEntity | null>(() => detailQuery.data.value ?? null)

const component = computed<GamedataComponent | null>(() =>
  moduleKey.value === 'components' ? (item.value as GamedataComponent | null) : null,
)
const cosmetic = computed<GamedataCosmetic | null>(() =>
  moduleKey.value === 'cosmetics' ? (item.value as GamedataCosmetic | null) : null,
)
const currency = computed<GamedataCurrency | null>(() =>
  moduleKey.value === 'currencies' ? (item.value as GamedataCurrency | null) : null,
)
const consumable = computed<GamedataConsumable | null>(() =>
  moduleKey.value === 'consumables' ? (item.value as GamedataConsumable | null) : null,
)
const railjackPart = computed<GamedataRailjackPart | null>(() =>
  moduleKey.value === 'railjack' ? (item.value as GamedataRailjackPart | null) : null,
)
const componentRecipe = computed(() => component.value?.recipe ?? null)
const parentRef = computed<GamedataEntityRef | null>(() => component.value?.parent ?? null)
const parentIsLibrary = computed(() =>
  Boolean(parentRef.value && isGamedataLibraryModule(parentRef.value.module)),
)

const parentQuery = useQuery({
  queryKey: computed(() => [
    'gamedata-parent',
    preferences.realm,
    lang.value,
    parentRef.value?.module ?? '',
    parentRef.value?.id ?? '',
  ]),
  queryFn: () => {
    const ref = parentRef.value
    if (!ref || !isGamedataLibraryModule(ref.module)) {
      throw new Error('Missing parent reference')
    }
    return fetchGamedataDetail(ref.module, lang.value, ref.id)
  },
  enabled: parentIsLibrary,
})
const parentItem = computed<GamedataLibraryEntity | null>(() => parentQuery.data.value ?? null)

const childrenQuery = useQuery({
  queryKey: computed(() => [
    'gamedata-component-children',
    preferences.realm,
    lang.value,
    entityId.value,
  ]),
  queryFn: () => fetchGamedataComponents(lang.value, { parentId: entityId.value, page: 1 }),
  enabled: computed(() => moduleKey.value === 'components' && Boolean(component.value)),
})
const childComponents = computed<GamedataComponent[]>(() => childrenQuery.data.value?.items ?? [])

type BadgeColor = 'primary' | 'neutral' | 'info' | 'warning' | 'success' | 'secondary'
interface DetailBadge {
  label: string
  color: BadgeColor
  variant: 'soft' | 'outline' | 'subtle'
}

function kindLabel(group: string, key: string): string {
  const path = `gamedata.kinds.${group}.${key}`
  return te(path) ? t(path) : key
}

function entityKindLabel(kind: string): string {
  const path = `gamedata.entityKinds.${kind}`
  return te(path) ? t(path) : kind
}

const detailBadges = computed<DetailBadge[]>(() => {
  if (!item.value) return []
  const badges: DetailBadge[] = []
  switch (moduleKey.value) {
    case 'components': {
      const value = component.value
      if (!value) break
      badges.push({
        label: kindLabel('components', value.kind),
        color: 'primary',
        variant: 'soft',
      })
      if (value.slot) {
        badges.push({
          label: t('gamedata.badges.slot', { slot: value.slot }),
          color: 'neutral',
          variant: 'outline',
        })
      }
      if (value.variant) {
        badges.push({
          label: t('gamedata.badges.variant', { variant: value.variant }),
          color: 'neutral',
          variant: 'outline',
        })
      }
      break
    }
    case 'cosmetics': {
      const value = cosmetic.value
      if (!value) break
      badges.push({
        label: kindLabel('cosmetics', value.kind),
        color: 'primary',
        variant: 'soft',
      })
      badges.push({
        label: value.tradable ? t('gamedata.badges.tradable') : t('gamedata.badges.untradable'),
        color: value.tradable ? 'success' : 'neutral',
        variant: 'soft',
      })
      break
    }
    case 'currencies': {
      const value = currency.value
      if (!value) break
      if (value.key) {
        badges.push({ label: value.key, color: 'neutral', variant: 'outline' })
      }
      break
    }
    case 'consumables': {
      const value = consumable.value
      if (!value) break
      badges.push({
        label: kindLabel('consumables', value.kind),
        color: 'primary',
        variant: 'soft',
      })
      if (value.durationDays !== null) {
        badges.push({
          label: t('gamedata.badges.durationDays', { days: value.durationDays }),
          color: 'info',
          variant: 'soft',
        })
      }
      break
    }
    case 'railjack': {
      const value = railjackPart.value
      if (!value) break
      if (value.house) {
        badges.push({
          label: t(`gamedata.railjackHouses.${value.house}`),
          color: 'primary',
          variant: 'soft',
        })
      }
      badges.push({
        label: kindLabel('railjackCategories', value.category),
        color: 'neutral',
        variant: 'soft',
      })
      if (value.mark) {
        badges.push({
          label: t('gamedata.badges.mark', { mark: value.mark }),
          color: 'info',
          variant: 'outline',
        })
      }
      break
    }
  }
  return badges
})

const secondaryName = computed(() => {
  const current = item.value
  if (!current) return ''
  if (current.nameEn && current.nameEn !== current.name) return current.nameEn
  if (current.nameZh && current.nameZh !== current.name) return current.nameZh
  if (current.nameCn && current.nameCn !== current.name) return current.nameCn
  return ''
})

const description = computed(() => {
  const current = item.value
  if (!current) return ''
  if (current.description) return current.description
  if (lang.value === 'en') return current.descriptionEn
  return current.descriptionZh || current.descriptionEn
})

interface InfoRow {
  label: string
  value: string
}

const infoRows = computed<InfoRow[]>(() => {
  if (!item.value) return []
  const rows: InfoRow[] = []
  switch (moduleKey.value) {
    case 'components': {
      const value = component.value
      if (!value) break
      rows.push({
        label: t('gamedata.fields.kind'),
        value: kindLabel('components', value.kind),
      })
      if (value.slot) rows.push({ label: t('gamedata.fields.slot'), value: value.slot })
      if (value.variant) rows.push({ label: t('gamedata.fields.variant'), value: value.variant })
      if (value.blueprintName) {
        rows.push({ label: t('gamedata.fields.blueprintName'), value: value.blueprintName })
      }
      break
    }
    case 'cosmetics': {
      const value = cosmetic.value
      if (!value) break
      rows.push({
        label: t('gamedata.fields.kind'),
        value: kindLabel('cosmetics', value.kind),
      })
      rows.push({
        label: t('gamedata.fields.tradable'),
        value: value.tradable ? t('common.yes') : t('common.no'),
      })
      break
    }
    case 'currencies': {
      const value = currency.value
      if (!value) break
      rows.push({ label: t('gamedata.fields.key'), value: value.key })
      if (value.resourceId) {
        rows.push({ label: t('gamedata.fields.resourceId'), value: value.resourceId })
      }
      break
    }
    case 'consumables': {
      const value = consumable.value
      if (!value) break
      rows.push({
        label: t('gamedata.fields.kind'),
        value: kindLabel('consumables', value.kind),
      })
      if (value.durationDays !== null) {
        rows.push({
          label: t('gamedata.fields.durationDays'),
          value: t('gamedata.badges.durationDays', { days: value.durationDays }),
        })
      }
      break
    }
    case 'railjack': {
      const value = railjackPart.value
      if (!value) break
      rows.push({ label: t('gamedata.fields.key'), value: value.key })
      if (value.house) {
        rows.push({
          label: t('gamedata.fields.house'),
          value: t(`gamedata.railjackHouses.${value.house}`),
        })
      }
      rows.push({
        label: t('gamedata.fields.category'),
        value: kindLabel('railjackCategories', value.category),
      })
      if (value.mark) {
        rows.push({ label: t('gamedata.fields.mark'), value: value.mark })
      }
      break
    }
  }
  return rows
})

function formatBuildTime(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '—'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const rest = hours % 24
    return `${days}${t('planning.days')} ${rest}${t('planning.hours')}`
  }
  if (hours > 0) return `${hours}${t('planning.hours')} ${minutes}${t('planning.minutes')}`
  return `${minutes}${t('planning.minutes')}`
}

function entityPath(ref: GamedataEntityRef | null): string | null {
  if (!ref) return null
  if (ref.module === 'relics' && ref.kind === 'relic') {
    return `/fissures-relics?tab=relics&relic=${encodeURIComponent(ref.id)}`
  }
  if (!isGamedataLibraryModule(ref.module)) return null
  return gamedataDetailPath(ref.module, ref.id)
}

function hasEntityLink(ref: GamedataEntityRef | null): boolean {
  return Boolean(entityPath(ref))
}

function openRef(ref: GamedataEntityRef | null) {
  const path = entityPath(ref)
  if (path) void router.push(path)
}

function openParent() {
  openRef(parentRef.value)
}

function openChild(entry: GamedataComponent) {
  void router.push(gamedataDetailPath('components', entry.id))
}

function goBack() {
  const historyState = router.options.history.state as { back?: string | null } | undefined
  const back = typeof historyState?.back === 'string' ? historyState.back : ''
  if (back.startsWith('/gamedata')) {
    router.back()
    return
  }
  void router.replace({ path: '/gamedata', query: { module: moduleKey.value } })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <LibraryDetailShell @back="goBack">
      <LoadingBlock v-if="detailQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="detailQuery.isError.value"
        :message="(detailQuery.error.value as Error)?.message"
        @retry="detailQuery.refetch()" />
      <template v-else-if="item">
        <UCard>
          <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
            <CatalogImage
              :src="item.imageUrl"
              :alt="item.name"
              :icon="GAMEDATA_MODULE_META[moduleKey].icon"
              class="size-28 shrink-0 sm:size-32" />
            <div class="min-w-0 flex-1 space-y-3">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                    {{ item.name }}
                  </h1>
                  <UBadge
                    v-for="badge in detailBadges"
                    :key="`${badge.label}-${badge.variant}`"
                    :color="badge.color"
                    :variant="badge.variant"
                    size="sm">
                    {{ badge.label }}
                  </UBadge>
                </div>
                <p v-if="secondaryName" class="mt-1 text-sm text-muted">{{ secondaryName }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge color="neutral" variant="soft" size="sm">
                  {{
                    t('gamedata.moduleLabel', {
                      module: t(GAMEDATA_MODULE_META[moduleKey].labelKey),
                    })
                  }}
                </UBadge>
                <UBadge color="neutral" variant="outline" size="sm">
                  {{ t('gamedata.badges.dropCount', { count: item.drops.length }) }}
                </UBadge>
              </div>
            </div>
          </div>
        </UCard>

        <UCard>
          <section>
            <h2 class="text-sm font-semibold text-highlighted">{{ t('gamedata.description') }}</h2>
            <p v-if="description" class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
              {{ description }}
            </p>
            <p v-else class="mt-2 text-sm text-muted">{{ t('gamedata.noDescription') }}</p>
            <dl
              v-if="infoRows.length"
              class="mt-4 grid gap-2 border-t border-default/60 pt-4 sm:grid-cols-2">
              <div
                v-for="row in infoRows"
                :key="row.label"
                class="flex min-w-0 items-baseline gap-2 rounded-lg border border-default/60 bg-default/30 px-3 py-2 text-sm">
                <dt class="w-24 shrink-0 text-xs text-muted">{{ row.label }}</dt>
                <dd class="min-w-0 break-words text-toned">{{ row.value }}</dd>
              </div>
            </dl>
          </section>
        </UCard>

        <UCard v-if="component">
          <section class="space-y-4">
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('gamedata.hierarchyTitle') }}
            </h2>
            <div class="rounded-xl border border-default/70 bg-elevated/15 p-3">
              <p class="text-xs font-medium text-muted">{{ t('gamedata.parentTitle') }}</p>
              <template v-if="parentRef">
                <div class="mt-1.5 flex flex-wrap items-center gap-2">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ entityKindLabel(parentRef.kind) }}
                  </UBadge>
                  <button
                    v-if="parentIsLibrary"
                    type="button"
                    class="text-sm font-medium text-primary transition-colors hover:underline"
                    @click="openParent">
                    {{ parentItem?.name ?? parentRef.id }}
                  </button>
                  <span v-else class="break-all text-sm text-toned">{{ parentRef.id }}</span>
                  <span v-if="!parentIsLibrary" class="text-xs text-muted">
                    {{ t('gamedata.parentCatalogHint') }}
                  </span>
                </div>
                <p
                  v-if="parentIsLibrary && parentQuery.isFetching.value"
                  class="mt-1 text-[11px] text-muted">
                  {{ t('common.loading') }}
                </p>
              </template>
              <p v-else class="mt-1.5 text-sm text-muted">{{ t('gamedata.parentEmpty') }}</p>
            </div>

            <div class="rounded-xl border border-default/70 bg-elevated/15 p-3">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-medium text-muted">{{ t('gamedata.childrenTitle') }}</p>
                <span class="text-[11px] tabular-nums text-muted">
                  {{ childrenQuery.data.value?.total ?? 0 }}
                </span>
              </div>
              <LoadingBlock
                v-if="childrenQuery.isPending.value"
                compact
                :label="t('common.loading')" />
              <p v-else-if="!childComponents.length" class="mt-1.5 text-sm text-muted">
                {{ t('gamedata.childrenEmpty') }}
              </p>
              <div v-else class="mt-2 grid gap-2 sm:grid-cols-2">
                <button
                  v-for="child in childComponents"
                  :key="child.id"
                  type="button"
                  class="group flex min-w-0 items-center gap-2.5 rounded-lg border border-default bg-default/40 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-elevated/70"
                  @click="openChild(child)">
                  <CatalogImage
                    :src="child.imageUrl"
                    :alt="child.name"
                    icon="i-tabler-components"
                    class="size-9 shrink-0" />
                  <span class="min-w-0 flex-1">
                    <span
                      class="block truncate text-[13px] font-medium text-default group-hover:text-primary">
                      {{ child.name }}
                    </span>
                    <span class="mt-0.5 block truncate text-[11px] text-muted">
                      {{ kindLabel('components', child.kind) }}
                    </span>
                  </span>
                  <UIcon name="i-tabler-chevron-right" class="size-4 shrink-0 text-muted" />
                </button>
              </div>
            </div>
          </section>
        </UCard>

        <UCard v-if="componentRecipe">
          <section class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('gamedata.recipeTitle') }}
              </h2>
              <div class="flex flex-wrap items-center gap-1.5 text-xs">
                <span
                  v-if="componentRecipe.credits !== null"
                  class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1">
                  <UIcon name="i-tabler-coin" class="size-4 shrink-0 text-amber-400" />
                  <span class="text-muted">{{ t('planning.creditsCost') }}</span>
                  <span class="font-mono font-medium text-highlighted">
                    {{ componentRecipe.credits.toLocaleString() }}
                  </span>
                </span>
                <span
                  v-if="componentRecipe.buildTime !== null"
                  class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1">
                  <UIcon name="i-tabler-clock" class="size-4 shrink-0 text-primary" />
                  <span class="text-muted">{{ t('gamedata.buildTime') }}</span>
                  <span class="font-mono font-medium text-highlighted">
                    {{ formatBuildTime(componentRecipe.buildTime) }}
                  </span>
                </span>
              </div>
            </div>
            <p v-if="!componentRecipe.items.length" class="text-sm text-muted">
              {{ t('gamedata.recipeItemsEmpty') }}
            </p>
            <div v-else class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div
                v-for="(entry, index) in componentRecipe.items"
                :key="`${entry.uniqueName}-${index}`"
                class="flex min-w-0 items-center gap-2.5 rounded-xl border border-default bg-default/40 px-3 py-2 text-sm">
                <div
                  class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60 text-muted">
                  <UIcon name="i-tabler-package" class="size-4" />
                </div>
                <span class="min-w-0 flex-1">
                  <span class="block break-words text-toned">{{ entry.name }}</span>
                  <span class="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span
                      v-if="entry.nameEn && entry.nameEn !== entry.name"
                      class="truncate text-[11px] text-muted">
                      {{ entry.nameEn }}
                    </span>
                    <UBadge v-if="entry.entity" color="neutral" variant="outline" size="sm">
                      {{ entityKindLabel(entry.entity.kind) }}
                    </UBadge>
                  </span>
                </span>
                <span
                  class="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs tabular-nums text-highlighted">
                  ×{{ entry.count }}
                </span>
                <UButton
                  v-if="hasEntityLink(entry.entity)"
                  icon="i-tabler-arrow-up-right"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="t('gamedata.viewEntity')"
                  :title="t('gamedata.viewEntity')"
                  @click="openRef(entry.entity)" />
              </div>
            </div>
          </section>
        </UCard>

        <UCard>
          <section class="space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('gamedata.dropsTitle') }}
              </h2>
              <UBadge color="neutral" variant="soft" size="sm">{{ item.drops.length }}</UBadge>
            </div>
            <p v-if="!item.drops.length" class="text-sm text-muted">
              {{ t('gamedata.dropsEmpty') }}
            </p>
            <template v-else>
              <p class="text-xs text-muted">{{ t('gamedata.dropsHint') }}</p>
              <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <div
                  v-for="(drop, index) in item.drops"
                  :key="`${drop.place}-${drop.rarity}-${drop.chance}-${index}`"
                  class="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-default/40 px-3 py-2.5 text-sm">
                  <div class="flex items-start justify-between gap-2">
                    <span class="min-w-0 break-words font-medium leading-5 text-highlighted">
                      {{ drop.place }}
                    </span>
                    <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
                      {{ formatGamedataChance(drop.chance) }}
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <RarityBadge
                      :rarity-key="normalizeDropRarityKey(drop.rarity)"
                      :rarity="drop.rarity" />
                  </div>
                </div>
              </div>
            </template>
          </section>
        </UCard>

        <div class="flex flex-wrap items-center gap-3 px-1 text-xs text-muted">
          <span>{{ t('gamedata.uniqueName') }}:</span>
          <span class="break-all text-toned">{{ item.uniqueName || item.id }}</span>
        </div>
      </template>
    </LibraryDetailShell>
  </div>
</template>
