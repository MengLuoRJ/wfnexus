<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchCodexCategories } from '@/api/codex'
import { fetchGamedataOverview } from '@/api/gamedata'
import { fetchItemsResources, fetchMods } from '@/api/database'
import {
  fetchLibraryGlyphs,
  fetchLibraryPalettes,
  fetchLibraryTitles,
} from '@/api/library'
import { toWorldStateLang } from '@/api/worldstate'
import {
  CODEX_COMPENDIUM_CATEGORY_KEYS,
  CODEX_SECTION_ICONS,
  CODEX_SECTION_ROUTES,
  type CodexSectionKey,
} from '@/lib/codex'
import { GAMEDATA_HOME_ICON } from '@/lib/gamedata'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({ title: computed(() => t('meta.codexHomeTitle')) })

const arsenalQuery = useQuery({
  queryKey: computed(() => ['database', 'items-resources', 'overview', 'arsenal', apiLang.value]),
  queryFn: () => fetchItemsResources(apiLang.value, { group: 'arsenal' }),
  staleTime: 5 * 60_000,
  retry: 1,
})

const itemsQuery = useQuery({
  queryKey: computed(() => [
    'database',
    'items-resources',
    'overview',
    'items-resources',
    apiLang.value,
  ]),
  queryFn: () => fetchItemsResources(apiLang.value, { group: 'items-resources' }),
  staleTime: 5 * 60_000,
  retry: 1,
})

const modsQuery = useQuery({
  queryKey: computed(() => ['database', 'mods', 'overview', apiLang.value]),
  queryFn: () => fetchMods(apiLang.value, {}),
  staleTime: 5 * 60_000,
  retry: 1,
})

const compendiumQuery = useQuery({
  queryKey: computed(() => ['codex', 'categories', apiLang.value]),
  queryFn: () => fetchCodexCategories(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const glyphsQuery = useQuery({
  queryKey: computed(() => ['library', 'glyphs', 'overview', apiLang.value]),
  queryFn: () => fetchLibraryGlyphs(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const palettesQuery = useQuery({
  queryKey: computed(() => ['library', 'palettes', 'overview', apiLang.value]),
  queryFn: () => fetchLibraryPalettes(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const titlesQuery = useQuery({
  queryKey: computed(() => ['library', 'titles', 'overview', apiLang.value]),
  queryFn: () => fetchLibraryTitles(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const gamedataOverviewQuery = useQuery({
  queryKey: computed(() => ['gamedata', 'overview', preferences.realm, apiLang.value]),
  queryFn: () => fetchGamedataOverview(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const gamedataTotal = computed(() => {
  const modules = gamedataOverviewQuery.data.value?.modules
  if (!modules) return null
  return modules.reduce((sum, entry) => sum + entry.count, 0)
})

const glyphsTotal = computed(() => glyphsQuery.data.value?.total ?? null)
const palettesTotal = computed(() => palettesQuery.data.value?.total ?? null)
const titlesTotal = computed(() => titlesQuery.data.value?.total ?? null)

const arsenalCounts = computed(() => {
  const counts = new Map(
    (arsenalQuery.data.value?.facets.items ?? []).map((entry) => [entry.key, entry.count]),
  )
  const warframes = counts.get('item:warframes') ?? 0
  const weapons =
    (counts.get('item:primary') ?? 0) +
    (counts.get('item:secondary') ?? 0) +
    (counts.get('item:melee') ?? 0)
  const companions = counts.get('item:companions') ?? 0
  return { warframes, weapons, companions }
})

const arsenalTotal = computed(() => arsenalQuery.data.value?.total ?? null)

const itemResourceCounts = computed(() => {
  const kinds = itemsQuery.data.value?.facets.kinds ?? []
  return {
    items: kinds.find((entry) => entry.key === 'item')?.count ?? 0,
    resources: kinds.find((entry) => entry.key === 'resource')?.count ?? 0,
  }
})

const itemResourceTotal = computed(() => itemsQuery.data.value?.total ?? null)
const modTotal = computed(() => modsQuery.data.value?.total ?? null)

const codexCategoryCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const entry of compendiumQuery.data.value?.categories ?? []) {
    counts.set(entry.key, entry.count)
  }
  return counts
})

const compendiumTotal = computed(() => {
  if (!compendiumQuery.data.value) return null
  return CODEX_COMPENDIUM_CATEGORY_KEYS.reduce(
    (sum, key) => sum + (codexCategoryCounts.value.get(key) ?? 0),
    0,
  )
})
const questTotal = computed(() =>
  compendiumQuery.data.value ? (codexCategoryCounts.value.get('quests') ?? 0) : null,
)

const sections = computed(() => {
  const definitions: {
    key: CodexSectionKey
    stat: string
    features: string[]
  }[] = [
    {
      key: 'arsenal',
      stat:
        arsenalTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.arsenal.stat', {
              total: arsenalTotal.value,
              warframes: arsenalCounts.value.warframes,
              weapons: arsenalCounts.value.weapons,
              companions: arsenalCounts.value.companions,
            }),
      features: [
        t('codexHub.cards.arsenal.feature1'),
        t('codexHub.cards.arsenal.feature2'),
        t('codexHub.cards.arsenal.feature3'),
      ],
    },
    {
      key: 'items',
      stat:
        itemResourceTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.items.stat', {
              total: itemResourceTotal.value,
              items: itemResourceCounts.value.items,
              resources: itemResourceCounts.value.resources,
            }),
      features: [
        t('codexHub.cards.items.feature1'),
        t('codexHub.cards.items.feature2'),
        t('codexHub.cards.items.feature3'),
      ],
    },
    {
      key: 'mods',
      stat:
        modTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.mods.stat', { total: modTotal.value }),
      features: [
        t('codexHub.cards.mods.feature1'),
        t('codexHub.cards.mods.feature2'),
        t('codexHub.cards.mods.feature3'),
      ],
    },
    {
      key: 'compendium',
      stat:
        compendiumTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.compendium.stat', { total: compendiumTotal.value }),
      features: [
        t('codexHub.cards.compendium.feature1'),
        t('codexHub.cards.compendium.feature2'),
        t('codexHub.cards.compendium.feature3'),
      ],
    },
    {
      key: 'quests',
      stat:
        questTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.quests.stat', { total: questTotal.value }),
      features: [
        t('codexHub.cards.quests.feature1'),
        t('codexHub.cards.quests.feature2'),
        t('codexHub.cards.quests.feature3'),
      ],
    },
    {
      key: 'glyphs',
      stat:
        glyphsTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.glyphs.stat', { total: glyphsTotal.value }),
      features: [
        t('codexHub.cards.glyphs.feature1'),
        t('codexHub.cards.glyphs.feature2'),
        t('codexHub.cards.glyphs.feature3'),
      ],
    },
    {
      key: 'palettes',
      stat:
        palettesTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.palettes.stat', { total: palettesTotal.value }),
      features: [
        t('codexHub.cards.palettes.feature1'),
        t('codexHub.cards.palettes.feature2'),
        t('codexHub.cards.palettes.feature3'),
      ],
    },
    {
      key: 'titles',
      stat:
        titlesTotal.value === null
          ? t('codexHub.loading')
          : t('codexHub.cards.titles.stat', { total: titlesTotal.value }),
      features: [
        t('codexHub.cards.titles.feature1'),
        t('codexHub.cards.titles.feature2'),
        t('codexHub.cards.titles.feature3'),
      ],
    },
  ]

  return definitions.map(({ key, stat, features }) => ({
    key,
    route: CODEX_SECTION_ROUTES[key],
    icon: CODEX_SECTION_ICONS[key],
    title: t(`codexHub.cards.${key}.title`),
    description: t(`codexHub.cards.${key}.description`),
    stat,
    features,
    testId: `codex-card-${key}`,
  }))
})
</script>

<template>
  <div class="space-y-6" data-testid="codex-home">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('codexHub.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ realmLabel }}
        </UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('codexHub.subtitle') }}
      </p>
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <RouterLink
        v-for="section in sections"
        :key="section.key"
        :to="{ name: section.route }"
        class="group flex flex-col rounded-2xl border border-default bg-default/40 p-5 transition hover:border-primary/50 hover:bg-elevated/30"
        :data-testid="section.testId"
      >
        <div class="flex items-start gap-3">
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <UIcon :name="section.icon" class="size-6" />
          </span>
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-highlighted group-hover:text-primary">
              {{ section.title }}
            </h2>
            <p class="mt-1 text-sm leading-6 text-muted">{{ section.description }}</p>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <UBadge color="primary" variant="soft" size="sm">{{ section.stat }}</UBadge>
        </div>

        <ul class="mt-4 space-y-1.5 text-sm text-toned">
          <li v-for="feature in section.features" :key="feature" class="flex items-start gap-2">
            <UIcon name="i-tabler-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{{ feature }}</span>
          </li>
        </ul>

        <span class="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary">
          {{ t('codexHub.enter') }}
          <UIcon
            name="i-tabler-arrow-right"
            class="size-4 transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </RouterLink>

      <RouterLink
        :to="{ name: 'gamedata-home' }"
        class="group flex flex-col rounded-2xl border border-default bg-default/40 p-5 transition hover:border-primary/50 hover:bg-elevated/30"
        data-testid="codex-card-gamedata"
      >
        <div class="flex items-start gap-3">
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <UIcon :name="GAMEDATA_HOME_ICON" class="size-6" />
          </span>
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-highlighted group-hover:text-primary">
              {{ t('gamedata.homeCard.title') }}
            </h2>
            <p class="mt-1 text-sm leading-6 text-muted">
              {{ t('gamedata.homeCard.description') }}
            </p>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <UBadge color="primary" variant="soft" size="sm">
            {{
              gamedataTotal === null
                ? t('codexHub.loading')
                : t('gamedata.homeCard.stat', { total: gamedataTotal })
            }}
          </UBadge>
        </div>

        <ul class="mt-4 space-y-1.5 text-sm text-toned">
          <li class="flex items-start gap-2">
            <UIcon name="i-tabler-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{{ t('gamedata.homeCard.feature1') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-tabler-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{{ t('gamedata.homeCard.feature2') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-tabler-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{{ t('gamedata.homeCard.feature3') }}</span>
          </li>
        </ul>

        <span class="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary">
          {{ t('codexHub.enter') }}
          <UIcon
            name="i-tabler-arrow-right"
            class="size-4 transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </RouterLink>
    </div>
  </div>
</template>
