<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchCodexCategories } from '@/api/codex'
import { toWorldStateLang } from '@/api/worldstate'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import {
  CODEX_CATEGORY_ICONS,
  CODEX_CATEGORY_ROUTES,
  CODEX_COMPENDIUM_CATEGORY_KEYS,
} from '@/lib/codex'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.codexCompendiumTitle')) })

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => ['codex', 'categories', apiLang.value]),
  queryFn: () => fetchCodexCategories(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const countByKey = computed(() => {
  const map = new Map<string, number>()
  for (const entry of data.value?.categories ?? []) map.set(entry.key, entry.count)
  return map
})

const cards = computed(() =>
  CODEX_COMPENDIUM_CATEGORY_KEYS.map((key) => ({
    key,
    icon: CODEX_CATEGORY_ICONS[key],
    route: CODEX_CATEGORY_ROUTES[key],
    name: t(`codex.categories.${key}`),
    description: t(`codex.categoryPages.${key}.subtitle`),
    count: countByKey.value.get(key) ?? null,
  })),
)

const compendiumTotal = computed(() =>
  cards.value.reduce((sum, card) => sum + (card.count ?? 0), 0),
)
</script>

<template>
  <div class="space-y-6" data-testid="codex-compendium-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('codexHub.cards.compendium.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('codex.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('codexHub.compendiumPage.subtitle') }}
      </p>
    </div>

    <CodexSectionTabs active="compendium" />

    <UCard v-if="isPending && !data">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="index in 6" :key="index" class="h-28 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('codex.loadFailedTitle')"
          :description="t('codex.loadFailedDescription')"
          data-testid="codex-compendium-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <UCard v-else-if="data">
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <span class="font-medium text-highlighted" data-testid="codex-compendium-total">
          {{ t('codexHub.compendiumPage.total', { total: compendiumTotal }) }}
        </span>
      </div>
      <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RouterLink
          v-for="card in cards"
          :key="card.key"
          :to="{ name: card.route }"
          class="group flex items-start gap-3 rounded-xl border border-default p-4 transition hover:border-primary/50 hover:bg-elevated/30"
          :data-testid="`codex-compendium-card-${card.key}`"
        >
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <UIcon :name="card.icon" class="size-6" />
          </span>
          <span class="min-w-0 flex-1 space-y-1">
            <span class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-highlighted group-hover:text-primary">
                {{ card.name }}
              </span>
              <UBadge v-if="card.count !== null" color="neutral" variant="soft" size="sm">
                {{ t('codexHub.compendiumPage.entries', { count: card.count }) }}
              </UBadge>
            </span>
            <span class="block text-sm leading-6 text-muted">{{ card.description }}</span>
          </span>
        </RouterLink>
      </div>
    </UCard>
  </div>
</template>
