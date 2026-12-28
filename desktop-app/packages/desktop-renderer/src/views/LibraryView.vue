<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  searchLibrary,
  type LibrarySearchKind,
  type LibrarySearchResult,
} from '@/api/librarySearch'
import { usePreferencesStore } from '@/stores/preferences'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import LibraryItemsPanel from './library/LibraryItemsPanel.vue'
import LibraryModsPanel from './library/LibraryModsPanel.vue'
import LibraryResourcesPanel from './library/LibraryResourcesPanel.vue'
import LibraryDropsPanel from './library/LibraryDropsPanel.vue'
import LibraryCodexPanel from './library/LibraryCodexPanel.vue'
import LibraryGlyphsPanel from './library/LibraryGlyphsPanel.vue'
import LibraryPalettesPanel from './library/LibraryPalettesPanel.vue'
import LibraryTitlesPanel from './library/LibraryTitlesPanel.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const tabs = [
  {
    key: 'items',
    labelKey: 'library.tabItems',
    icon: 'i-tabler-box',
    component: LibraryItemsPanel,
  },
  { key: 'mods', labelKey: 'library.tabMods', icon: 'i-tabler-cards', component: LibraryModsPanel },
  {
    key: 'resources',
    labelKey: 'library.tabResources',
    icon: 'i-tabler-packages',
    component: LibraryResourcesPanel,
  },
  {
    key: 'drops',
    labelKey: 'library.tabDrops',
    icon: 'i-tabler-map-pin',
    component: LibraryDropsPanel,
  },
  {
    key: 'codex',
    labelKey: 'library.tabCodex',
    icon: 'i-tabler-book-2',
    component: LibraryCodexPanel,
  },
  {
    key: 'glyphs',
    labelKey: 'library.tabGlyphs',
    icon: 'i-tabler-sparkles',
    component: LibraryGlyphsPanel,
  },
  {
    key: 'palettes',
    labelKey: 'library.tabPalettes',
    icon: 'i-tabler-palette',
    component: LibraryPalettesPanel,
  },
  {
    key: 'titles',
    labelKey: 'library.tabTitles',
    icon: 'i-tabler-id-badge-2',
    component: LibraryTitlesPanel,
  },
] as const

const activeTab = computed(() => {
  const value = route.query.tab
  return typeof value === 'string' && tabs.some((tab) => tab.key === value) ? value : 'items'
})
const current = computed(() => tabs.find((tab) => tab.key === activeTab.value) ?? tabs[0])

function selectTab(key: string) {
  const query: Record<string, string> = { tab: key }
  void router.replace({ path: '/library', query })
}

// ---------- Global search ----------
const globalQuery = ref('')
const appliedGlobalQuery = ref('')
let globalSearchTimer: number | undefined
watch(globalQuery, (value) => {
  if (globalSearchTimer !== undefined) window.clearTimeout(globalSearchTimer)
  globalSearchTimer = window.setTimeout(() => {
    appliedGlobalQuery.value = value.trim()
  }, 300)
})

const globalActive = computed(() => appliedGlobalQuery.value.length > 0)
const globalSearchQuery = useQuery({
  queryKey: computed(() => [
    'library-global-search',
    preferences.realm,
    lang.value,
    appliedGlobalQuery.value,
  ]),
  queryFn: () => searchLibrary(lang.value, appliedGlobalQuery.value),
  enabled: globalActive,
})
const globalResults = computed(() => globalSearchQuery.data.value ?? [])

const KIND_META: Record<LibrarySearchKind, { tab: string; labelKey: string; icon: string }> = {
  item: { tab: 'items', labelKey: 'library.tabItems', icon: 'i-tabler-box' },
  mod: { tab: 'mods', labelKey: 'library.tabMods', icon: 'i-tabler-cards' },
  resource: { tab: 'resources', labelKey: 'library.tabResources', icon: 'i-tabler-packages' },
  drop: { tab: 'drops', labelKey: 'library.tabDrops', icon: 'i-tabler-map-pin' },
  codex: { tab: 'codex', labelKey: 'library.tabCodex', icon: 'i-tabler-book-2' },
  glyph: { tab: 'glyphs', labelKey: 'library.tabGlyphs', icon: 'i-tabler-sparkles' },
  palette: { tab: 'palettes', labelKey: 'library.tabPalettes', icon: 'i-tabler-palette' },
  title: { tab: 'titles', labelKey: 'library.tabTitles', icon: 'i-tabler-id-badge-2' },
}

const groupedResults = computed(() => {
  const groups: Array<{
    kind: LibrarySearchKind
    label: string
    icon: string
    items: LibrarySearchResult[]
  }> = []
  for (const result of globalResults.value) {
    let group = groups.find((entry) => entry.kind === result.kind)
    if (!group) {
      const meta = KIND_META[result.kind]
      group = { kind: result.kind, label: t(meta.labelKey), icon: meta.icon, items: [] }
      groups.push(group)
    }
    group.items.push(result)
  }
  return groups
})

function clearGlobalSearch() {
  globalQuery.value = ''
  appliedGlobalQuery.value = ''
}

async function openResult(result: LibrarySearchResult) {
  const meta = KIND_META[result.kind]
  const query: Record<string, string> = { tab: meta.tab }
  if (result.kind === 'drop') {
    query.q = result.query ?? result.name
  } else {
    query.entry = result.id
    if (result.category) query.category = result.category
  }
  await router.replace({ path: '/library', query })
  clearGlobalSearch()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('library.title')" :subtitle="t('library.subtitle')" />

    <div class="mb-3 flex shrink-0 flex-wrap items-center gap-2">
      <UInput
        v-model="globalQuery"
        icon="i-tabler-search"
        size="md"
        class="w-full max-w-2xl"
        :placeholder="t('library.globalSearchPlaceholder')" />
      <UButton
        v-if="globalQuery"
        icon="i-tabler-x"
        size="sm"
        color="neutral"
        variant="ghost"
        @click="clearGlobalSearch">
        {{ t('library.globalSearchClear') }}
      </UButton>
      <span class="ml-auto text-[11px] text-muted">{{ t('library.globalSearchHint') }}</span>
    </div>

    <template v-if="globalActive">
      <LoadingBlock
        v-if="globalSearchQuery.isPending.value || globalSearchQuery.isFetching.value"
        :label="t('library.globalSearchLoading')" />
      <ErrorBlock
        v-else-if="globalSearchQuery.isError.value"
        :message="(globalSearchQuery.error.value as Error)?.message"
        @retry="globalSearchQuery.refetch()" />
      <EmptyState
        v-else-if="!globalResults.length"
        icon="i-tabler-search"
        :title="t('library.globalSearchEmptyTitle')"
        :description="t('library.globalSearchEmptyDescription')" />
      <div v-else class="wf-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-0.5">
        <div class="mb-3 text-xs text-muted">
          {{ t('library.globalSearchCount', { count: globalResults.length }) }}
        </div>
        <div class="space-y-3">
          <section
            v-for="group in groupedResults"
            :key="group.kind"
            class="rounded-xl border border-default bg-elevated/25 p-3">
            <div class="mb-2 flex items-center gap-2 text-sm font-semibold text-highlighted">
              <UIcon :name="group.icon" class="size-4 text-primary" />
              <span>{{ group.label }}</span>
              <UBadge color="neutral" variant="soft" size="sm">{{ group.items.length }}</UBadge>
            </div>
            <div class="grid gap-2 md:grid-cols-2">
              <button
                v-for="result in group.items"
                :key="result.key"
                type="button"
                class="flex min-w-0 items-center gap-2.5 rounded-lg border border-default bg-default/40 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-elevated/70"
                @click="openResult(result)">
                <div
                  v-if="result.imageUrl"
                  class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
                  <img
                    :src="result.imageUrl"
                    alt=""
                    loading="lazy"
                    class="size-full object-contain" />
                </div>
                <div
                  v-else-if="result.preview?.length"
                  class="grid size-9 shrink-0 grid-cols-5 grid-rows-2 gap-px overflow-hidden rounded-md border border-default/60">
                  <span
                    v-for="(hex, index) in result.preview.slice(0, 10)"
                    :key="index"
                    :style="{ backgroundColor: hex }" />
                </div>
                <div
                  v-else
                  class="flex size-9 shrink-0 items-center justify-center rounded-md bg-default/60 text-muted">
                  <UIcon :name="group.icon" class="size-4" />
                </div>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-[13px] font-medium text-default">{{ result.name }}</div>
                  <div class="mt-0.5 truncate text-[11px] text-muted">{{ result.subtitle }}</div>
                </div>
                <UIcon name="i-tabler-arrow-up-right" class="size-4 shrink-0 text-muted" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="mb-3 flex shrink-0 flex-wrap items-center gap-1 border-b border-default pb-2">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
          :class="
            activeTab === tab.key
              ? 'bg-primary/12 text-primary'
              : 'text-muted hover:bg-elevated hover:text-default'
          "
          @click="selectTab(tab.key)">
          <UIcon :name="tab.icon" class="size-4" />
          {{ t(tab.labelKey) }}
        </button>
      </div>
      <div class="flex min-h-0 flex-1 flex-col">
        <component :is="current.component" v-if="current" :key="current.key" />
      </div>
    </template>
  </div>
</template>
