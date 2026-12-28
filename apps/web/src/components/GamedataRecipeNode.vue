<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchComponentDetail, type GamedataRecipeItem } from '@/api/gamedata'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import GamedataEntityLink from '@/components/GamedataEntityLink.vue'
import {
  GAMEDATA_MODULE_ICONS,
  canExpandGamedataRecipeComponent,
  isGamedataModuleKey,
} from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(
  defineProps<{
    item: GamedataRecipeItem
    depth?: number
    ancestorIds?: string[]
  }>(),
  { depth: 0, ancestorIds: () => [] },
)

const { t } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const childComponentId = computed(() =>
  props.item.entity?.module === 'components' && props.item.entity.id ? props.item.entity.id : null,
)
const expandable = computed(() =>
  canExpandGamedataRecipeComponent(props.item.entity, props.depth, props.ancestorIds),
)
const expanded = ref(props.depth === 0 && expandable.value)

const childQuery = useQuery({
  queryKey: computed(() => [
    'gamedata',
    'components',
    'detail',
    preferences.realm,
    apiLang.value,
    childComponentId.value ?? '',
  ]),
  queryFn: () => fetchComponentDetail(apiLang.value, childComponentId.value ?? ''),
  enabled: computed(() => expanded.value && Boolean(childComponentId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const child = computed(() => childQuery.data.value?.item ?? null)
const childItems = computed(() => child.value?.recipe?.items ?? [])
const nextAncestorIds = computed(() =>
  childComponentId.value ? [...props.ancestorIds, childComponentId.value] : props.ancestorIds,
)

const itemIcon = computed(() => {
  const entity = props.item.entity
  if (!entity) return 'i-tabler-package'
  if (isGamedataModuleKey(entity.module)) return GAMEDATA_MODULE_ICONS[entity.module]
  if (entity.module === 'catalog' && entity.kind === 'resource') return 'i-tabler-diamond'
  return 'i-tabler-package'
})
</script>

<template>
  <li
    class="min-w-0"
    :class="depth > 0 ? 'ms-4 border-s border-default/60 ps-3' : ''"
    data-testid="gamedata-recipe-node"
    :data-depth="depth"
  >
    <div
      class="flex min-w-0 items-center gap-2 rounded-xl border border-default bg-default/40 px-2.5 py-2 text-sm"
    >
      <button
        v-if="expandable"
        type="button"
        class="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-highlighted"
        :aria-expanded="expanded"
        :aria-label="
          expanded ? t('gamedata.detail.recipeCollapse') : t('gamedata.detail.recipeExpand')
        "
        :title="expanded ? t('gamedata.detail.recipeCollapse') : t('gamedata.detail.recipeExpand')"
        data-testid="gamedata-recipe-node-toggle"
        @click="expanded = !expanded"
      >
        <UIcon
          :name="expanded ? 'i-tabler-chevron-down' : 'i-tabler-chevron-right'"
          class="size-4"
        />
      </button>
      <CatalogImage
        :src="null"
        :alt="item.name"
        class="size-8 shrink-0 rounded-lg"
        :icon="itemIcon"
      />
      <GamedataEntityLink :entity="item.entity" :label="item.name" class="min-w-0 flex-1" />
      <span
        class="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs tabular-nums text-highlighted"
      >
        ×{{ item.count }}
      </span>
    </div>

    <div
      v-if="expandable && expanded"
      class="mt-1.5 space-y-1.5"
      data-testid="gamedata-recipe-children"
    >
      <p v-if="childQuery.isPending.value" class="text-xs text-muted">
        {{ t('gamedata.detail.recipeLoading') }}
      </p>
      <p v-else-if="childQuery.isError.value" class="text-xs text-muted">
        {{ t('gamedata.detail.recipeLoadFailed') }}
      </p>
      <template v-else-if="child">
        <ul v-if="childItems.length" class="space-y-1.5">
          <GamedataRecipeNode
            v-for="(childItem, index) in childItems"
            :key="`${childItem.uniqueName}-${index}`"
            :item="childItem"
            :depth="depth + 1"
            :ancestor-ids="nextAncestorIds"
          />
        </ul>
        <p v-else class="text-xs text-muted">
          {{ t('gamedata.detail.recipeNoParts') }}
        </p>
      </template>
    </div>
  </li>
</template>
