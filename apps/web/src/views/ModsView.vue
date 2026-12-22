<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchModDetail, fetchMods } from '@/api/database'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import DatabaseTabs from '@/components/DatabaseTabs.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import { dropRarityColor, normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type ModFilterField = 'type' | 'polarity' | 'rarity'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.modsTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedType = computed(() => normalizeOptionalQuery(route.query.type))
const selectedPolarity = computed(() => normalizeOptionalQuery(route.query.polarity))
const selectedRarity = computed(() => normalizeOptionalQuery(route.query.rarity))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.mod))

function updateQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) {
      next[key] = value
    } else {
      delete next[key]
    }
  }
  void router.replace({ query: next })
}

function setFilter(field: ModFilterField, value: string | null) {
  updateQuery({
    [field]: value ?? undefined,
    page: undefined,
    mod: undefined,
  })
}

function onSelectChange(field: ModFilterField, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  setFilter(field, value || null)
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined, mod: undefined })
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
      updateQuery({ q: next || undefined, page: undefined, mod: undefined })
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

const {
  data: detailData,
  isPending: detailPending,
  isError: detailIsError,
  error: detailError,
  refetch: refetchDetail,
} = useQuery({
  queryKey: computed(() => ['database', 'mod-detail', 'global', apiLang.value, selectedId.value]),
  queryFn: () => fetchModDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailData.value?.mod ?? null)
const detailNotFound = computed(() => getHttpStatus(detailError.value) === 404)

const detailPanel = ref<HTMLElement | null>(null)

function openMod(id: string) {
  updateQuery({ mod: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeMod() {
  updateQuery({ mod: undefined })
}

const typeOptions = computed(() => data.value?.facets.types ?? [])
const polarityOptions = computed(() => data.value?.facets.polarities ?? [])
const rarityOptions = computed(() => data.value?.facets.rarities ?? [])
</script>

<template>
  <div class="space-y-6" data-testid="mods-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('database.mods.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('database.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">
        {{ t('database.mods.subtitle') }}
      </p>
    </div>

    <DatabaseTabs />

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

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="mod-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <CatalogImage
                v-if="detail"
                :src="detail.imageUrl"
                :alt="detail.name"
                class="size-14 shrink-0"
                icon="i-lucide-sparkles"
              />
              <div v-if="detail" class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ detail.typeName }}
                  </UBadge>
                  <UBadge
                    v-if="detail.rarity"
                    :color="dropRarityColor(detail.rarityKey ?? '')"
                    variant="soft"
                    size="sm"
                  >
                    {{ detail.rarity }}
                  </UBadge>
                  <UBadge v-if="detail.isAugment" color="info" variant="soft" size="sm">
                    {{ t('database.entity.augment') }}
                  </UBadge>
                </div>
                <p v-if="detail.nameEn && detail.nameEn !== detail.name" class="text-xs text-muted">
                  {{ detail.nameEn }}
                </p>
              </div>
              <div v-else class="text-sm font-medium text-muted">
                {{ t('database.mods.detailTitle') }}
              </div>
            </div>
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-lucide-x"
              :aria-label="t('database.entity.close')"
              data-testid="mod-detail-close"
              @click="closeMod()"
            >
              {{ t('database.entity.close') }}
            </UButton>
          </div>
        </template>

        <div v-if="detailPending && !detail" class="space-y-3" data-testid="mod-detail-loading">
          <p class="text-sm text-muted">{{ t('database.mods.detailLoading') }}</p>
          <div class="h-24 animate-pulse rounded-xl bg-elevated" />
          <div class="h-40 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="detailIsError && !detail" class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="detailNotFound ? t('database.mods.detailNotFound') : t('database.mods.detailLoadFailed')"
            :description="detailNotFound ? '' : t('database.mods.detailLoadFailedDescription')"
            data-testid="mod-detail-error"
          />
          <UButton
            v-if="!detailNotFound"
            variant="outline"
            color="neutral"
            size="sm"
            @click="refetchDetail()"
          >
            {{ t('common.retry') }}
          </UButton>
        </div>

        <div v-else-if="detail" class="space-y-6">
          <div class="flex flex-wrap items-center gap-1.5">
            <UBadge :color="detail.tradable ? 'success' : 'neutral'" variant="soft" size="sm">
              {{ detail.tradable ? t('database.entity.tradable') : t('database.entity.untradable') }}
            </UBadge>
          </div>

          <section v-if="detail.description">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h3>
            <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
              {{ detail.description }}
            </p>
          </section>

          <section>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.statsTitle') }}
            </h3>
            <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              <div
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ t('database.entity.metaDrain') }}</dt>
                <dd class="text-right font-medium tabular-nums text-highlighted">
                  {{ detail.baseDrain ?? t('database.entity.none') }}
                </dd>
              </div>
              <div
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ t('database.entity.metaFusionLimit') }}</dt>
                <dd class="text-right font-medium tabular-nums text-highlighted">
                  {{ detail.fusionLimit ?? t('database.entity.none') }}
                </dd>
              </div>
              <div
                class="flex items-center justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ t('database.entity.metaRarity') }}</dt>
                <dd class="text-right">
                  <UBadge
                    v-if="detail.rarity"
                    :color="dropRarityColor(detail.rarityKey ?? '')"
                    variant="soft"
                    size="sm"
                  >
                    {{ detail.rarity }}
                  </UBadge>
                  <span v-else class="text-muted">{{ t('database.entity.none') }}</span>
                </dd>
              </div>
              <div
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ t('database.entity.metaPolarity') }}</dt>
                <dd class="text-right font-medium text-highlighted">
                  {{ detail.polarityName ?? t('database.entity.none') }}
                </dd>
              </div>
              <div
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm sm:col-span-2 lg:col-span-2"
              >
                <dt class="text-muted">{{ t('database.entity.metaCompat') }}</dt>
                <dd class="text-right font-medium text-highlighted">
                  {{ detail.compatName ?? t('database.entity.none') }}
                </dd>
              </div>
            </dl>
          </section>

          <section>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.effectsTitle') }}
            </h3>
            <template v-if="detail.effects.length">
              <p v-if="detail.effects.length > 1" class="mt-1 text-xs text-muted">
                {{ t('database.entity.effectsRanksHint') }}
              </p>
              <ul class="mt-2 space-y-2" data-testid="mod-effects">
                <li
                  v-for="effect in detail.effects"
                  :key="`${effect.rank}-${effect.text}`"
                  class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ t('database.entity.rankBadge', { rank: effect.rank }) }}
                  </UBadge>
                  <span class="whitespace-pre-line text-toned">{{ effect.text }}</span>
                </li>
              </ul>
            </template>
            <p v-else class="mt-2 text-sm text-muted">{{ t('database.entity.noEffects') }}</p>
          </section>

          <EntityDrops :drops="detail.drops" />

          <EntityCommunityPanel
            target-kind="mod"
            :target-id="detail.id"
            :target-name="detail.name"
          />
        </div>
      </UCard>
    </div>

    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="mods-loading">
        <p class="text-sm text-muted">{{ t('database.mods.loading') }}</p>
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
          <button
            v-for="mod in data.items"
            :key="mod.id"
            type="button"
            class="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors"
            :class="
              selectedId === mod.id
                ? 'border-primary bg-primary/5'
                : 'border-default hover:border-primary/50'
            "
            :aria-pressed="selectedId === mod.id"
            :data-testid="`mod-card-${mod.id}`"
            @click="openMod(mod.id)"
          >
            <CatalogImage
              :src="mod.imageUrl"
              :alt="mod.name"
              class="size-16 shrink-0"
              icon="i-lucide-sparkles"
            />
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
                <span v-if="mod.polarityName">{{ mod.polarityName }}</span>
                <span v-if="mod.compatName" class="break-words">{{ mod.compatName }}</span>
                <span v-if="mod.dropCount > 0">
                  {{ t('database.mods.cardDrops', { count: mod.dropCount }) }}
                </span>
              </span>
            </span>
          </button>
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
  </div>
</template>
