<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchMods } from '@/api/database'
import { toWorldStateLang } from '@/api/worldstate'
import CodexDropLookup from '@/components/CodexDropLookup.vue'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import ModCard from '@/components/ModCard.vue'
import { dropRarityColor, normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type ModFilterField = 'type' | 'polarity' | 'rarity'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.codexModsTitle')) })

const activeTab = computed<'list' | 'drops'>(() =>
  route.query.tab === 'drops' ? 'drops' : 'list',
)
const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedType = computed(() => normalizeOptionalQuery(route.query.type))
const selectedPolarity = computed(() => normalizeOptionalQuery(route.query.polarity))
const selectedRarity = computed(() => normalizeOptionalQuery(route.query.rarity))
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

function setTab(tab: 'list' | 'drops') {
  updateQuery({ tab: tab === 'drops' ? 'drops' : undefined })
}

function setFilter(field: ModFilterField, value: string | null) {
  updateQuery({
    [field]: value ?? undefined,
    page: undefined,
  })
}

function onSelectChange(field: ModFilterField, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  setFilter(field, value || null)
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
    'mods',
    'global',
    apiLang.value,
    queryText.value,
    selectedType.value,
    selectedPolarity.value,
    selectedRarity.value,
    page.value,
  ]),
  queryFn: () =>
    fetchMods(apiLang.value, {
      q: queryText.value || undefined,
      type: selectedType.value ?? undefined,
      polarity: selectedPolarity.value ?? undefined,
      rarity: selectedRarity.value ?? undefined,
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

const typeOptions = computed(() => data.value?.facets.types ?? [])
const polarityOptions = computed(() => data.value?.facets.polarities ?? [])
const rarityOptions = computed(() => data.value?.facets.rarities ?? [])
</script>

<template>
  <div class="space-y-6" data-testid="codex-mods-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('codexHub.cards.mods.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('database.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t('codexHub.modsPage.subtitle') }}</p>
    </div>

    <CodexSectionTabs active="mods" />

    <div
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
        data-testid="codex-mods-tab-list"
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
        data-testid="codex-mods-tab-drops"
        @click="setTab('drops')"
      >
        {{ t('codexHub.tabs.drops') }}
      </button>
    </div>

    <CodexDropLookup v-if="activeTab === 'drops'" kind="mod" />

    <template v-else>
      <UCard>
        <div class="space-y-4">
          <div class="w-full sm:max-w-md">
            <label for="mod-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('database.mods.searchLabel') }}
            </label>
            <UInput
              id="mod-search"
              v-model="searchInput"
              type="search"
              size="md"
              class="w-full"
              maxlength="100"
              :placeholder="t('database.mods.searchPlaceholder')"
              :aria-label="t('database.mods.searchLabel')"
              data-testid="mods-search"
            />
            <p class="mt-1 text-xs text-muted">{{ t('database.mods.searchHint') }}</p>
          </div>

          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label for="mod-type-filter" class="mb-1 block text-xs font-medium text-muted">
                {{ t('database.mods.filterType') }}
              </label>
              <select
                id="mod-type-filter"
                :value="selectedType ?? ''"
                class="w-full rounded-md border border-default bg-default px-2.5 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                :aria-label="t('database.mods.filterType')"
                data-testid="mod-type-filter"
                @change="onSelectChange('type', $event)"
              >
                <option value="">{{ t('database.mods.allTypes') }}</option>
                <option v-for="option in typeOptions" :key="option.key" :value="option.key">
                  {{ option.name }} ({{ option.count }})
                </option>
              </select>
            </div>
            <div>
              <label for="mod-polarity-filter" class="mb-1 block text-xs font-medium text-muted">
                {{ t('database.mods.filterPolarity') }}
              </label>
              <select
                id="mod-polarity-filter"
                :value="selectedPolarity ?? ''"
                class="w-full rounded-md border border-default bg-default px-2.5 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                :aria-label="t('database.mods.filterPolarity')"
                data-testid="mod-polarity-filter"
                @change="onSelectChange('polarity', $event)"
              >
                <option value="">{{ t('database.mods.allPolarities') }}</option>
                <option v-for="option in polarityOptions" :key="option.key" :value="option.key">
                  {{ option.name }} ({{ option.count }})
                </option>
              </select>
            </div>
            <div>
              <label for="mod-rarity-filter" class="mb-1 block text-xs font-medium text-muted">
                {{ t('database.mods.filterRarity') }}
              </label>
              <select
                id="mod-rarity-filter"
                :value="selectedRarity ?? ''"
                class="w-full rounded-md border border-default bg-default px-2.5 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                :aria-label="t('database.mods.filterRarity')"
                data-testid="mod-rarity-filter"
                @change="onSelectChange('rarity', $event)"
              >
                <option value="">{{ t('database.mods.allRarities') }}</option>
                <option v-for="option in rarityOptions" :key="option.key" :value="option.key">
                  {{ option.name }} ({{ option.count }})
                </option>
              </select>
            </div>
          </div>
        </div>
      </UCard>

      <UCard v-if="isPending && !data">
        <div class="space-y-4" data-testid="mods-loading">
          <p class="text-sm text-muted">{{ t('database.mods.loading') }}</p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="index in 9" :key="index" class="h-36 animate-pulse rounded-xl bg-elevated" />
          </div>
        </div>
      </UCard>

      <UCard v-else-if="isError && !data">
        <div class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('database.mods.loadFailedTitle')"
            :description="t('database.mods.loadFailedDescription')"
            data-testid="mods-error"
          />
          <UButton variant="outline" color="neutral" @click="refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>
      </UCard>

      <template v-else-if="data">
        <UCard>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <span class="font-medium text-highlighted" data-testid="mods-total">
              {{ t('database.mods.total', { total: data.total }) }}
            </span>
          </div>

          <div
            v-if="data.items.length === 0"
            class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
            data-testid="mods-empty"
          >
            <p class="font-medium text-highlighted">{{ t('database.mods.emptyTitle') }}</p>
            <p class="mt-1 text-sm text-muted">{{ t('database.mods.emptyDescription') }}</p>
          </div>

          <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <RouterLink
              v-for="mod in data.items"
              :key="mod.id"
              :to="{ name: 'codex-mod-detail', params: { id: mod.id } }"
              class="flex items-start gap-3 rounded-xl border border-default p-3 text-left transition-colors hover:border-primary/50"
              :data-testid="`mod-card-${mod.id}`"
            >
              <ModCard :mod="mod" size="sm" />
              <span class="min-w-0 flex-1 space-y-1.5">
                <span class="flex flex-wrap items-center gap-1.5">
                  <span class="break-words text-sm font-medium leading-5 text-highlighted">
                    {{ mod.name }}
                  </span>
                  <UBadge v-if="mod.isAugment" color="info" variant="soft" size="sm">
                    {{ t('database.entity.augment') }}
                  </UBadge>
                </span>
                <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                  <UBadge color="neutral" variant="soft" size="sm">{{ mod.typeName }}</UBadge>
                  <UBadge
                    v-if="mod.rarity"
                    :color="dropRarityColor(mod.rarityKey ?? '')"
                    variant="soft"
                    size="sm"
                  >
                    {{ mod.rarity }}
                  </UBadge>
                </span>
                <span v-if="mod.compatName" class="block break-words text-xs text-muted">
                  {{ mod.compatName }}
                </span>
                <span class="block text-xs text-muted">
                  <template v-if="mod.polarityName">{{ mod.polarityName }}</template>
                  <template v-if="mod.baseDrain !== null">
                    · {{ t('database.entity.metaDrain') }} {{ mod.baseDrain }}
                  </template>
                  <template v-if="mod.dropCount > 0">
                    · {{ t('database.mods.cardDrops', { count: mod.dropCount }) }}
                  </template>
                </span>
              </span>
            </RouterLink>
          </div>

          <DatabasePagination
            v-if="data.items.length > 0"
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
