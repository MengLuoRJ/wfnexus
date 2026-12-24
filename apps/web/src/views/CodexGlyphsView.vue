<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { getHttpStatus } from '@/api/http'
import {
  fetchLibraryGlyphDetail,
  fetchLibraryGlyphs,
  type LibraryGlyphSummary,
} from '@/api/library'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CodexPillFilter from '@/components/CodexPillFilter.vue'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import LibraryOwnedToggle from '@/components/LibraryOwnedToggle.vue'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({ title: computed(() => t('meta.codexGlyphsTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedGroup = computed(() => normalizeOptionalQuery(route.query.group))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.entry))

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

const searchInput = ref(queryText.value)
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) {
      updateQuery({ q: next || undefined, page: undefined })
    }
  }, 300)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const { data, isPending, isError, isFetching } = useQuery({
  queryKey: computed(() => [
    'library',
    'glyphs',
    preferences.realm,
    apiLang.value,
    queryText.value,
    selectedGroup.value ?? '',
    page.value,
  ]),
  queryFn: () =>
    fetchLibraryGlyphs(apiLang.value, {
      q: queryText.value || undefined,
      group: selectedGroup.value ?? undefined,
      page: page.value,
    }),
  enabled: computed(() => !selectedId.value),
  placeholderData: keepPreviousData,
  staleTime: 5 * 60_000,
  retry: 1,
})

const detailQuery = useQuery({
  queryKey: computed(() => [
    'library',
    'glyphs',
    'detail',
    preferences.realm,
    apiLang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchLibraryGlyphDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailQuery.data.value?.glyph ?? null)
const detailNotFound = computed(() => getHttpStatus(detailQuery.error.value) === 404)
const detailPanel = ref<HTMLElement | null>(null)

const groupOptions = computed(() =>
  (data.value?.groups ?? []).map((group) => ({
    key: group.key,
    label: group.name,
    count: group.count,
  })),
)
const groupTotal = computed(() =>
  (data.value?.groups ?? []).reduce((sum, group) => sum + group.count, 0),
)

const { userId, ownedIds, pendingIds, toggle } = useLibraryCollection('glyph')

async function toggleOwned(itemId: string) {
  const result = await toggle(itemId)
  if (result === 'loginRequired') {
    toast.add({ title: t('library.collection.loginRequired'), color: 'warning' })
  } else if (result === 'failed') {
    toast.add({ title: t('library.collection.saveFailed'), color: 'error' })
  }
}

function openEntry(id: string) {
  updateQuery({ entry: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeEntry() {
  updateQuery({ entry: undefined })
}

function setGroup(value: string | null) {
  updateQuery({ group: value ?? undefined, page: undefined })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function cardOwned(item: LibraryGlyphSummary): boolean {
  return ownedIds.value.has(item.id)
}

function formatDropChance(chance: number | null): string {
  if (chance === null || !Number.isFinite(chance)) return '—'
  const rounded = Math.round(chance * 100) / 100
  return `${rounded}%`
}
</script>

<template>
  <div class="space-y-6" data-testid="library-glyphs-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('library.glyphs.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">{{ realmLabel }}</UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('library.glyphs.subtitle') }}
      </p>
    </div>

    <CodexSectionTabs active="glyphs" />

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="glyph-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-tabler-arrow-left"
              data-testid="glyph-detail-back"
              @click="closeEntry"
            >
              {{ t('library.glyphs.backToList') }}
            </UButton>
            <LibraryOwnedToggle
              v-if="userId && detail"
              :owned="ownedIds.has(detail.id)"
              :pending="pendingIds.has(detail.id)"
              size="md"
              :test-id="`glyph-detail-owned-${detail.id}`"
              @toggle="toggleOwned(detail.id)"
            />
          </div>
        </template>

        <div v-if="detailQuery.isPending.value" class="py-6 text-center text-sm text-muted">
          {{ t('library.common.detailLoading') }}
        </div>
        <div v-else-if="detailNotFound" class="py-6 text-center text-sm text-muted">
          {{ t('library.common.notFound') }}
        </div>
        <div v-else-if="detailQuery.isError.value" class="py-6 text-center text-sm text-muted">
          {{ t('library.common.loadFailed') }}
        </div>
        <div v-else-if="detail" class="space-y-5">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
            <CatalogImage
              :src="detail.imageUrl"
              :alt="detail.name"
              class="size-36 shrink-0 rounded-2xl sm:size-44"
            />
            <div class="min-w-0 flex-1 space-y-2">
              <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
              <p class="text-sm text-muted">{{ detail.nameEn }}</p>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge color="primary" variant="soft" size="sm">{{ detail.groupName }}</UBadge>
                <UBadge v-if="detail.secret" color="neutral" variant="outline" size="sm">
                  {{ t('library.glyphs.secretBadge') }}
                </UBadge>
                <UBadge v-if="detail.tradable" color="success" variant="soft" size="sm">
                  {{ t('library.glyphs.tradableBadge') }}
                </UBadge>
                <UBadge v-if="detail.excludedFromCodex" color="neutral" variant="outline" size="sm">
                  {{ t('library.glyphs.excludedBadge') }}
                </UBadge>
                <UBadge v-if="ownedIds.has(detail.id)" color="primary" variant="solid" size="sm">
                  {{ t('library.collection.owned') }}
                </UBadge>
              </div>
              <p class="text-sm leading-6 text-toned">
                {{ detail.description || t('library.glyphs.noDescription') }}
              </p>
              <p v-if="detail.description && detail.description !== detail.nameEn" class="text-xs text-muted">
                {{ detail.uniqueName }}
              </p>
            </div>
          </div>

          <div class="border-t border-default/60 pt-4">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('library.glyphs.dropsTitle') }}
            </h3>
            <p v-if="detail.drops.length === 0" class="mt-2 text-sm text-muted">
              {{ t('library.glyphs.dropsEmpty') }}
            </p>
            <div v-else class="mt-2 space-y-2">
              <div
                v-for="(drop, index) in detail.drops"
                :key="`${drop.type}-${index}`"
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default/60 px-3 py-2 text-sm"
              >
                <div class="min-w-0">
                  <p class="font-medium text-highlighted">{{ drop.type }}</p>
                  <p class="text-xs text-muted">{{ drop.location }}</p>
                </div>
                <div class="flex items-center gap-2 text-xs text-muted">
                  <span>{{ drop.rarity }}</span>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ formatDropChance(drop.chance) }}
                  </UBadge>
                </div>
              </div>
            </div>
          </div>
        </div>
      </UCard>
    </div>

    <UCard>
      <div class="space-y-3">
        <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
            {{ t('library.glyphs.filterGroup') }}
          </span>
          <CodexPillFilter
            :model-value="selectedGroup"
            :options="groupOptions"
            :all-label="t('library.glyphs.allGroups')"
            :all-count="groupTotal || undefined"
            :label="t('library.glyphs.filterGroup')"
            test-id-prefix="glyph-group-filter"
            @update:model-value="setGroup"
          />
        </div>

        <div class="space-y-2 border-t border-default/60 pt-3">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div class="w-full sm:max-w-md">
              <label for="glyph-search" class="mb-1 block text-xs font-medium text-muted">
                {{ t('library.glyphs.searchLabel') }}
              </label>
              <UInput
                id="glyph-search"
                v-model="searchInput"
                type="search"
                size="md"
                class="w-full"
                maxlength="100"
                :placeholder="t('library.glyphs.searchPlaceholder')"
                :aria-label="t('library.glyphs.searchLabel')"
                data-testid="glyph-search"
              />
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span v-if="data" class="tabular-nums">
                {{ t('library.glyphs.total', { total: data.total }) }}
              </span>
              <template v-if="userId">
                <span class="tabular-nums">
                  {{ t('library.collection.ownedCount', { count: ownedIds.size }) }}
                </span>
              </template>
              <template v-else>
                <span>{{ t('library.collection.guestHint') }}</span>
                <UButton :to="{ name: 'login' }" variant="link" size="xs" color="primary" padding="none">
                  {{ t('library.collection.login') }}
                </UButton>
              </template>
            </div>
          </div>
          <p class="text-xs text-muted">{{ t('library.glyphs.searchHint') }}</p>
        </div>
      </div>
    </UCard>

    <div v-if="!selectedId">
      <div v-if="isPending" class="py-10 text-center text-sm text-muted" data-testid="glyph-loading">
        {{ t('library.glyphs.loading') }}
      </div>
      <UCard v-else-if="isError" data-testid="glyph-load-error">
        <div class="py-8 text-center">
          <p class="font-medium text-highlighted">{{ t('library.glyphs.loadFailedTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.glyphs.loadFailedDescription') }}</p>
        </div>
      </UCard>
      <template v-else-if="data">
        <div
          v-if="data.items.length === 0"
          class="rounded-xl border border-default bg-default/40 px-4 py-10 text-center"
          data-testid="glyph-empty"
        >
          <p class="font-medium text-highlighted">{{ t('library.glyphs.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.glyphs.emptyDescription') }}</p>
        </div>
        <div
          v-else
          class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          data-testid="glyph-grid"
        >
          <div
            v-for="item in data.items"
            :key="item.id"
            class="group relative flex flex-col rounded-2xl border border-default bg-default/40 p-3 transition hover:border-primary/50 hover:bg-elevated/30"
            :data-testid="`glyph-card-${item.id}`"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 flex-col text-left"
              :aria-label="item.name"
              @click="openEntry(item.id)"
            >
              <CatalogImage
                :src="item.imageUrl"
                :alt="item.name"
                class="aspect-square w-full rounded-xl"
              />
              <span class="mt-2 line-clamp-2 text-sm font-medium text-highlighted group-hover:text-primary">
                {{ item.name }}
              </span>
              <span class="mt-0.5 truncate text-xs text-muted">{{ item.groupName }}</span>
            </button>
            <div class="mt-2 flex items-center justify-between gap-1">
              <UBadge v-if="item.dropCount > 0" color="neutral" variant="soft" size="xs">
                {{ t('library.glyphs.cardDrops', { count: item.dropCount }) }}
              </UBadge>
              <span v-else />
              <button
                v-if="userId"
                type="button"
                class="inline-flex size-7 items-center justify-center rounded-full border transition-colors disabled:opacity-50"
                :class="
                  cardOwned(item)
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-default text-muted hover:border-primary/40 hover:text-highlighted'
                "
                :disabled="pendingIds.has(item.id)"
                :aria-pressed="cardOwned(item)"
                :aria-label="cardOwned(item) ? t('library.collection.owned') : t('library.collection.markOwned')"
                :title="cardOwned(item) ? t('library.collection.owned') : t('library.collection.markOwned')"
                :data-testid="`glyph-card-owned-${item.id}`"
                @click="toggleOwned(item.id)"
              >
                <UIcon
                  :name="cardOwned(item) ? 'i-tabler-square-check-filled' : 'i-tabler-square-plus'"
                  class="size-4"
                />
              </button>
            </div>
          </div>
        </div>

        <div class="mt-6">
          <DatabasePagination :page="data.page" :total-pages="data.totalPages" @update:page="setPage" />
        </div>
        <p v-if="isFetching" class="mt-2 text-center text-xs text-muted">
          {{ t('library.common.refreshing') }}
        </p>
      </template>
    </div>
  </div>
</template>
