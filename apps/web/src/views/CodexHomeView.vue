<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchCodexCategories } from '@/api/codex'
import { fetchItemsResources, fetchMods } from '@/api/database'
import { toWorldStateLang } from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.codexHomeTitle')) })

const catalogQuery = useQuery({
  queryKey: computed(() => ['database', 'items-resources', 'overview', apiLang.value]),
  queryFn: () => fetchItemsResources(apiLang.value, {}),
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

const kindCounts = computed(() => {
  const kinds = catalogQuery.data.value?.facets.kinds ?? []
  return {
    items: kinds.find((entry) => entry.key === 'item')?.count ?? 0,
    resources: kinds.find((entry) => entry.key === 'resource')?.count ?? 0,
  }
})

const catalogTotal = computed(() =>
  catalogQuery.data.value
    ? kindCounts.value.items + kindCounts.value.resources
    : null,
)
const modTotal = computed(() => modsQuery.data.value?.total ?? null)
const compendiumTotal = computed(() => compendiumQuery.data.value?.total ?? null)

const sections = computed(() => [
  {
    key: 'items',
    icon: 'i-lucide-package-search',
    route: 'codex-items',
    title: t('codexHub.cards.items.title'),
    description: t('codexHub.cards.items.description'),
    stat:
      catalogTotal.value === null
        ? t('codexHub.loading')
        : t('codexHub.cards.items.stat', {
            total: catalogTotal.value,
            items: kindCounts.value.items,
            resources: kindCounts.value.resources,
          }),
    features: [
      t('codexHub.cards.items.feature1'),
      t('codexHub.cards.items.feature2'),
      t('codexHub.cards.items.feature3'),
    ],
    testId: 'codex-card-items',
  },
  {
    key: 'mods',
    icon: 'i-lucide-sparkles',
    route: 'codex-mods',
    title: t('codexHub.cards.mods.title'),
    description: t('codexHub.cards.mods.description'),
    stat:
      modTotal.value === null
        ? t('codexHub.loading')
        : t('codexHub.cards.mods.stat', { total: modTotal.value }),
    features: [
      t('codexHub.cards.mods.feature1'),
      t('codexHub.cards.mods.feature2'),
      t('codexHub.cards.mods.feature3'),
    ],
    testId: 'codex-card-mods',
  },
  {
    key: 'compendium',
    icon: 'i-lucide-book-open-text',
    route: 'codex-compendium',
    title: t('codexHub.cards.compendium.title'),
    description: t('codexHub.cards.compendium.description'),
    stat:
      compendiumTotal.value === null
        ? t('codexHub.loading')
        : t('codexHub.cards.compendium.stat', { total: compendiumTotal.value }),
    features: [
      t('codexHub.cards.compendium.feature1'),
      t('codexHub.cards.compendium.feature2'),
      t('codexHub.cards.compendium.feature3'),
    ],
    testId: 'codex-card-compendium',
  },
])
</script>

<template>
  <div class="space-y-6" data-testid="codex-home">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('codexHub.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('codex.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('codexHub.subtitle') }}
      </p>
    </div>

    <div class="grid gap-4 lg:grid-cols-3">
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
            <UIcon name="i-lucide-check" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{{ feature }}</span>
          </li>
        </ul>

        <span class="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary">
          {{ t('codexHub.enter') }}
          <UIcon
            name="i-lucide-arrow-right"
            class="size-4 transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </RouterLink>
    </div>
  </div>
</template>
