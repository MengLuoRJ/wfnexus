<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useInfiniteQuery, useQuery } from '@tanstack/vue-query'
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
import LibraryOwnedToggle from '@/components/LibraryOwnedToggle.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import { normalizeOptionalQuery } from '@/lib/database'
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

const {
  data,
  isPending,
  isError,
  isFetchingNextPage,
  hasNextPage,
  fetchNextPage,
} = useInfiniteQuery({
  queryKey: computed(() => [
    'library',
    'glyphs',
    preferences.realm,
    apiLang.value,
    queryText.value,
    selectedGroup.value ?? '',
  ]),
  queryFn: ({ pageParam }) =>
    fetchLibraryGlyphs(apiLang.value, {
      q: queryText.value || undefined,
      group: selectedGroup.value ?? undefined,
      page: pageParam,
    }),
  initialPageParam: 1,
  getNextPageParam: (lastPage) =>
    lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  enabled: computed(() => !selectedId.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const pages = computed(() => data.value?.pages ?? [])
const firstPage = computed(() => pages.value[0] ?? null)
const glyphItems = computed(() => pages.value.flatMap((page) => page.items))
const glyphTotal = computed(() => firstPage.value?.total ?? null)
const isInitialLoading = computed(() => isPending.value && !firstPage.value)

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
  (firstPage.value?.groups ?? []).map((group) => ({
    key: group.key,
    label: group.name,
    count: group.count,
  })),
)
const groupTotal = computed(() =>
  (firstPage.value?.groups ?? []).reduce((sum, group) => sum + group.count, 0),
)

const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function maybeLoadMore() {
  if (!hasNextPage.value || isFetchingNextPage.value || isPending.value) return
  void fetchNextPage()
}

watch(sentinel, (element, previous) => {
  if (previous && observer) observer.unobserve(previous)
  if (!element) return
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) maybeLoadMore()
      },
      { rootMargin: '400px 0px' },
    )
  }
  observer.observe(element)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})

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

async function copyText(text: string, successMessage: string) {
  let copied = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      copied = true
    }
  } catch {
    copied = false
  }
  if (!copied) {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      copied = document.execCommand('copy')
      area.remove()
    } catch {
      copied = false
    }
  }
  toast.add({
    title: copied ? successMessage : t('library.palettes.copyFailed'),
    color: copied ? 'success' : 'error',
  })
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

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20 space-y-5" data-testid="glyph-detail">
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

          <div class="border-t border-default/60 pt-4" data-testid="glyph-acquisition">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('library.glyphs.dropsTitle') }}
            </h3>

            <div
              v-if="detail.promoCode"
              class="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5"
              data-testid="glyph-promo-code-block"
            >
              <div class="min-w-0">
                <p class="text-xs text-muted">{{ t('library.glyphs.promoCodeLabel') }}</p>
                <p
                  class="mt-0.5 font-mono text-base font-semibold tracking-wide text-highlighted"
                  data-testid="glyph-promo-code"
                >
                  {{ detail.promoCode }}
                </p>
                <p class="mt-1 text-xs text-muted">{{ t('library.glyphs.promoCodeHint') }}</p>
              </div>
              <UButton
                icon="i-tabler-copy"
                variant="soft"
                color="primary"
                size="sm"
                data-testid="glyph-copy-promo-code"
                @click="
                  copyText(
                    detail.promoCode,
                    t('library.glyphs.promoCodeCopied', { code: detail.promoCode }),
                  )
                "
              >
                {{ t('library.glyphs.copyCode') }}
              </UButton>
            </div>

            <div
              v-if="detail.glyphWave || detail.sourceLinks.length > 0 || detail.sourceNote"
              class="mt-3 space-y-2"
            >
              <p v-if="detail.glyphWave" class="text-xs text-muted" data-testid="glyph-wave">
                {{ t('library.glyphs.glyphWave', { wave: detail.glyphWave }) }}
              </p>
              <div v-if="detail.sourceLinks.length > 0" class="flex flex-wrap items-center gap-2">
                <span class="text-xs text-muted">{{ t('library.glyphs.creatorChannels') }}</span>
                <UButton
                  v-for="link in detail.sourceLinks"
                  :key="`${link.type}-${link.url}`"
                  :to="link.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outline"
                  color="neutral"
                  size="xs"
                  trailing-icon="i-tabler-external-link"
                  :data-testid="`glyph-source-link-${link.type.toLowerCase()}`"
                >
                  {{ link.type }}
                </UButton>
              </div>
              <div v-if="detail.sourceNote" class="rounded-lg border border-default/60 px-3 py-2">
                <p class="text-xs font-medium text-muted">{{ t('library.glyphs.creatorNote') }}</p>
                <p
                  class="mt-1 whitespace-pre-line text-sm leading-6 text-toned"
                  data-testid="glyph-source-note"
                >
                  {{ detail.sourceNote }}
                </p>
                <p class="mt-1 text-xs text-muted">{{ t('library.glyphs.creatorNoteHint') }}</p>
              </div>
              <p v-if="detail.currentlyPartnered === false" class="text-xs text-muted">
                {{ t('library.glyphs.partnerEnded') }}
              </p>
            </div>

            <div v-if="detail.drops.length > 0" class="mt-3">
              <h4 class="text-xs font-medium text-muted">{{ t('library.glyphs.dropSources') }}</h4>
              <div class="mt-2 space-y-2">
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

            <p
              v-if="
                !detail.promoCode &&
                detail.drops.length === 0 &&
                detail.sourceLinks.length === 0 &&
                !detail.sourceNote &&
                !detail.glyphWave
              "
              class="mt-2 text-sm text-muted"
            >
              {{ t('library.glyphs.dropsEmpty') }}
            </p>
          </div>
        </div>
      </UCard>
      <EntityWikiCard v-if="detail" entity-kind="glyph" :entity-id="detail.id" />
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
              <span v-if="glyphTotal !== null" class="tabular-nums">
                {{ t('library.glyphs.total', { total: glyphTotal }) }}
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
      <div v-if="isInitialLoading" class="py-10 text-center text-sm text-muted" data-testid="glyph-loading">
        {{ t('library.glyphs.loading') }}
      </div>
      <UCard v-else-if="isError && !firstPage" data-testid="glyph-load-error">
        <div class="py-8 text-center">
          <p class="font-medium text-highlighted">{{ t('library.glyphs.loadFailedTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.glyphs.loadFailedDescription') }}</p>
        </div>
      </UCard>
      <template v-else-if="firstPage">
        <div
          v-if="glyphItems.length === 0"
          class="rounded-xl border border-default bg-default/40 px-4 py-10 text-center"
          data-testid="glyph-empty"
        >
          <p class="font-medium text-highlighted">{{ t('library.glyphs.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.glyphs.emptyDescription') }}</p>
        </div>
        <div
          v-else
          class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8"
          data-testid="glyph-grid"
        >
          <div
            v-for="item in glyphItems"
            :key="item.id"
            class="group relative flex flex-col rounded-xl border border-default bg-default/40 p-1.5 transition hover:border-primary/50 hover:bg-elevated/30"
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
                class="aspect-square w-full rounded-lg"
              />
              <span class="mt-1.5 line-clamp-2 text-xs font-medium leading-4 text-highlighted group-hover:text-primary">
                {{ item.name }}
              </span>
              <span class="mt-0.5 truncate text-[11px] leading-4 text-muted">{{ item.groupName }}</span>
            </button>
            <UBadge
              v-if="item.dropCount > 0"
              color="neutral"
              variant="soft"
              size="xs"
              class="absolute bottom-10 left-1.5"
            >
              {{ t('library.glyphs.cardDrops', { count: item.dropCount }) }}
            </UBadge>
            <button
              v-if="userId"
              type="button"
              class="absolute right-2.5 top-2.5 inline-flex size-6 items-center justify-center rounded-full border bg-default/85 backdrop-blur transition-colors disabled:opacity-50"
              :class="
                cardOwned(item)
                  ? 'border-primary text-primary'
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

        <div ref="sentinel" class="h-4" aria-hidden="true" />
        <div
          v-if="isFetchingNextPage"
          class="py-4 text-center text-xs text-muted"
          data-testid="glyph-loading-more"
        >
          {{ t('library.glyphs.loadingMore') }}
        </div>
        <p
          v-else-if="!hasNextPage && glyphItems.length > 0"
          class="py-4 text-center text-xs text-muted"
          data-testid="glyph-all-loaded"
        >
          {{ t('library.glyphs.allLoaded', { total: glyphTotal ?? glyphItems.length }) }}
        </p>
      </template>
    </div>
  </div>
</template>
