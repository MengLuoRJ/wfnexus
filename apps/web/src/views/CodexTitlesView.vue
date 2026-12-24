<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { getHttpStatus } from '@/api/http'
import {
  fetchLibraryTitleDetail,
  fetchLibraryTitles,
  type LibraryTitlePrice,
  type LibraryTitleSummary,
} from '@/api/library'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CodexPillFilter from '@/components/CodexPillFilter.vue'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import LibraryOwnedToggle from '@/components/LibraryOwnedToggle.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { splitTitleTemplate } from '@/lib/library'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)
const playerPlaceholder = computed(() => t('library.titles.playerPlaceholder'))
const isEnglishUi = computed(() => preferences.locale === 'en-US')

useHead({ title: computed(() => t('meta.codexTitlesTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedTag = computed(() => normalizeOptionalQuery(route.query.tag))
const selectedAffix = computed(() => normalizeOptionalQuery(route.query.affix))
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

const listQuery = useQuery({
  queryKey: computed(() => [
    'library',
    'titles',
    preferences.realm,
    apiLang.value,
    queryText.value,
    selectedTag.value ?? '',
    selectedAffix.value ?? '',
    page.value,
  ]),
  queryFn: () =>
    fetchLibraryTitles(apiLang.value, {
      q: queryText.value || undefined,
      tag: selectedTag.value ?? undefined,
      affix: selectedAffix.value ?? undefined,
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
    'titles',
    'detail',
    preferences.realm,
    apiLang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchLibraryTitleDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailQuery.data.value?.title ?? null)
const detailNotFound = computed(() => getHttpStatus(detailQuery.error.value) === 404)
const detailPanel = ref<HTMLElement | null>(null)

const affixOptions = computed(() =>
  (listQuery.data.value?.facets.affixes ?? []).map((affix) => ({
    key: affix.key,
    label: affix.name,
    count: affix.count,
  })),
)
const tagOptions = computed(() =>
  (listQuery.data.value?.facets.tags ?? []).map((tag) => ({
    key: tag.key,
    label: tag.name,
    count: tag.count,
  })),
)
const affixTotal = computed(() =>
  (listQuery.data.value?.facets.affixes ?? []).reduce((sum, affix) => sum + affix.count, 0),
)

const { userId, ownedIds, pendingIds, toggle } = useLibraryCollection('title')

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

function setTag(value: string | null) {
  updateQuery({ tag: value ?? undefined, page: undefined })
}

function setAffix(value: string | null) {
  updateQuery({ affix: value ?? undefined, page: undefined })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function cardOwned(item: LibraryTitleSummary): boolean {
  return ownedIds.value.has(item.id)
}

function titleParts(template: string) {
  return splitTitleTemplate(template)
}

function formatPrice(item: LibraryTitlePrice): string {
  if (item.amount !== null && Number.isFinite(item.amount)) {
    try {
      return new Intl.NumberFormat(locale.value).format(item.amount)
    } catch {
      return String(item.amount)
    }
  }
  return item.amountText
}
</script>

<template>
  <div class="space-y-6" data-testid="library-titles-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('library.titles.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">{{ realmLabel }}</UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('library.titles.subtitle') }}
      </p>
    </div>

    <CodexSectionTabs active="titles" />

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="title-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-tabler-arrow-left"
              data-testid="title-detail-back"
              @click="closeEntry"
            >
              {{ t('library.titles.backToList') }}
            </UButton>
            <LibraryOwnedToggle
              v-if="userId && detail"
              :owned="ownedIds.has(detail.id)"
              :pending="pendingIds.has(detail.id)"
              size="md"
              :test-id="`title-detail-owned-${detail.id}`"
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
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
                <UBadge color="primary" variant="soft" size="sm">{{ detail.affixName }}</UBadge>
                <UBadge v-if="ownedIds.has(detail.id)" color="primary" variant="solid" size="sm">
                  {{ t('library.collection.owned') }}
                </UBadge>
              </div>
              <p class="text-sm text-muted">{{ detail.nameEn }}</p>
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge v-for="tag in detail.tags" :key="tag.key" color="neutral" variant="soft" size="sm">
                  {{ tag.name }}
                </UBadge>
                <UBadge v-if="detail.excludedFromCodex" color="neutral" variant="outline" size="sm">
                  {{ t('library.titles.excludedBadge') }}
                </UBadge>
              </div>
            </div>
          </div>

          <div class="rounded-2xl border border-default bg-elevated/20 p-5" data-testid="title-preview">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('library.titles.previewLabel') }}
            </p>
            <p class="mt-3 text-2xl font-semibold leading-snug text-highlighted">
              <template v-for="(part, index) in [titleParts(detail.titleTemplate)]" :key="index">
                <span>{{ part.before }}</span>
                <span v-if="part.placeholder" class="mx-1 rounded-md bg-primary/10 px-1.5 text-primary">
                  {{ playerPlaceholder }}
                </span>
                <span>{{ part.after }}</span>
              </template>
            </p>
            <dl class="mt-4 space-y-1.5 text-sm">
              <div class="flex flex-wrap items-baseline gap-2">
                <dt class="w-24 shrink-0 text-xs text-muted">{{ t('library.titles.chineseTemplate') }}</dt>
                <dd class="min-w-0 text-toned">
                  <template v-if="detail.titleTemplateZh">
                    {{ detail.titleTemplateZh }}
                  </template>
                  <span v-else class="text-muted">{{ t('library.titles.noChineseTemplate') }}</span>
                </dd>
              </div>
              <div class="flex flex-wrap items-baseline gap-2">
                <dt class="w-24 shrink-0 text-xs text-muted">{{ t('library.titles.englishTemplate') }}</dt>
                <dd class="min-w-0 font-medium text-toned">{{ detail.titleTemplateEn }}</dd>
              </div>
            </dl>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <section class="rounded-xl border border-default/70 p-4">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ t('library.titles.requirementsTitle') }}
              </h3>
              <p
                v-if="detail.requirements"
                class="mt-2 text-sm leading-6 text-toned"
                data-testid="title-requirements"
              >
                {{ detail.requirements }}
              </p>
              <p v-else class="mt-2 text-sm text-muted">{{ t('library.titles.requirementsEmpty') }}</p>
              <p
                v-if="
                  detail.requirementsEn &&
                  detail.requirements &&
                  detail.requirements !== detail.requirementsEn &&
                  !detail.requirementsAuto
                "
                class="mt-2 text-xs leading-5 text-muted"
                data-testid="title-requirements-original"
              >
                {{ t('library.titles.requirementsOriginal') }}：{{ detail.requirementsEn }}
              </p>
              <p
                v-if="
                  detail.requirements &&
                  detail.requirements === detail.requirementsEn &&
                  !isEnglishUi
                "
                class="mt-2 text-xs text-muted"
                data-testid="title-requirements-note"
              >
                {{ t('library.titles.requirementsNote') }}
              </p>
            </section>

            <section class="rounded-xl border border-default/70 p-4">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ t('library.titles.priceTitle') }}
              </h3>
              <p v-if="detail.price.length === 0" class="mt-2 text-sm text-muted">
                {{ t('library.titles.priceEmpty') }}
              </p>
              <ul v-else class="mt-2 space-y-1.5 text-sm text-toned">
                <li
                  v-for="(item, index) in detail.price"
                  :key="`${item.currency}-${index}`"
                  class="flex items-center justify-between gap-2"
                  :data-testid="`title-price-${item.currency}`"
                >
                  <span class="flex min-w-0 items-center gap-2">
                    <CatalogImage
                      v-if="item.iconUrl"
                      :src="item.iconUrl"
                      :alt="item.currencyName"
                      class="size-6 shrink-0 rounded-md"
                      icon="i-tabler-coin"
                      :data-testid="`title-price-icon-${item.currency}`"
                    />
                    <UIcon v-else name="i-tabler-coin" class="size-4 shrink-0 text-muted" />
                    <span class="tabular-nums">{{ formatPrice(item) }}</span>
                  </span>
                  <span class="truncate text-right text-muted">{{ item.currencyName }}</span>
                </li>
              </ul>
            </section>
          </div>

          <EntityWikiCard entity-kind="title" :entity-id="detail.id" />

          <div class="flex flex-wrap items-center gap-3 border-t border-default/60 pt-4 text-sm">
            <span class="text-xs text-muted">{{ t('library.titles.sourceLabel') }}</span>
            <span class="text-toned">{{ detail.uniqueName }}</span>
            <UButton
              v-if="detail.wikiaUrl"
              :to="detail.wikiaUrl"
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              color="neutral"
              size="xs"
              trailing-icon="i-tabler-external-link"
              data-testid="title-wiki-link"
            >
              {{ t('library.titles.wikiaLink') }}
            </UButton>
          </div>
        </div>
      </UCard>
    </div>

    <UCard>
      <div class="space-y-3">
        <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
            {{ t('library.titles.filterAffix') }}
          </span>
          <CodexPillFilter
            :model-value="selectedAffix"
            :options="affixOptions"
            :all-label="t('library.titles.allAffixes')"
            :all-count="affixTotal || undefined"
            :label="t('library.titles.filterAffix')"
            test-id-prefix="title-affix-filter"
            @update:model-value="setAffix"
          />
        </div>

        <div class="flex flex-col gap-1.5 sm:flex-row sm:items-start">
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
            {{ t('library.titles.filterTag') }}
          </span>
          <CodexPillFilter
            :model-value="selectedTag"
            :options="tagOptions"
            :all-label="t('library.titles.allTags')"
            :label="t('library.titles.filterTag')"
            test-id-prefix="title-tag-filter"
            @update:model-value="setTag"
          />
        </div>

        <div class="space-y-2 border-t border-default/60 pt-3">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div class="w-full sm:max-w-md">
              <label for="title-search" class="mb-1 block text-xs font-medium text-muted">
                {{ t('library.titles.searchLabel') }}
              </label>
              <UInput
                id="title-search"
                v-model="searchInput"
                type="search"
                size="md"
                class="w-full"
                maxlength="100"
                :placeholder="t('library.titles.searchPlaceholder')"
                :aria-label="t('library.titles.searchLabel')"
                data-testid="title-search"
              />
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span v-if="listQuery.data.value" class="tabular-nums">
                {{ t('library.titles.total', { total: listQuery.data.value.total }) }}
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
          <p class="text-xs text-muted">{{ t('library.titles.searchHint') }}</p>
        </div>
      </div>
    </UCard>

    <div v-if="!selectedId">
      <div v-if="listQuery.isPending.value" class="py-10 text-center text-sm text-muted" data-testid="title-loading">
        {{ t('library.titles.loading') }}
      </div>
      <UCard v-else-if="listQuery.isError.value" data-testid="title-load-error">
        <div class="py-8 text-center">
          <p class="font-medium text-highlighted">{{ t('library.titles.loadFailedTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.titles.loadFailedDescription') }}</p>
        </div>
      </UCard>
      <template v-else-if="listQuery.data.value">
        <div
          v-if="listQuery.data.value.items.length === 0"
          class="rounded-xl border border-default bg-default/40 px-4 py-10 text-center"
          data-testid="title-empty"
        >
          <p class="font-medium text-highlighted">{{ t('library.titles.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('library.titles.emptyDescription') }}</p>
        </div>
        <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="title-grid">
          <div
            v-for="item in listQuery.data.value.items"
            :key="item.id"
            class="group flex flex-col rounded-2xl border border-default bg-default/40 p-4 transition hover:border-primary/50 hover:bg-elevated/30"
            :data-testid="`title-card-${item.id}`"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 flex-col text-left"
              :aria-label="item.name"
              @click="openEntry(item.id)"
            >
              <span class="flex items-center gap-2">
                <UBadge color="primary" variant="soft" size="xs">{{ item.affixName }}</UBadge>
                <span class="truncate text-sm font-medium text-highlighted group-hover:text-primary">
                  {{ item.name }}
                </span>
              </span>
              <span class="mt-3 block min-h-8 text-lg font-semibold leading-snug text-highlighted">
                <template v-for="(part, index) in [titleParts(item.titleTemplate)]" :key="index">
                  <span>{{ part.before }}</span>
                  <span v-if="part.placeholder" class="mx-0.5 rounded bg-primary/10 px-1 text-primary">
                    {{ playerPlaceholder }}
                  </span>
                  <span>{{ part.after }}</span>
                </template>
              </span>
              <span v-if="item.tags.length" class="mt-3 flex flex-wrap items-center gap-1">
                <UBadge
                  v-for="tag in item.tags.slice(0, 2)"
                  :key="tag.key"
                  color="neutral"
                  variant="soft"
                  size="xs"
                >
                  {{ tag.name }}
                </UBadge>
                <span v-if="item.tags.length > 2" class="text-xs text-muted">
                  +{{ item.tags.length - 2 }}
                </span>
              </span>
            </button>
            <div class="mt-2 flex items-center justify-between gap-1">
              <UBadge v-if="item.priceCount > 0" color="neutral" variant="outline" size="xs">
                {{ t('library.titles.hasPrice', { count: item.priceCount }) }}
              </UBadge>
              <span v-else />
              <div class="flex items-center gap-1">
                <UBadge v-if="cardOwned(item)" color="primary" variant="soft" size="xs">
                  {{ t('library.collection.owned') }}
                </UBadge>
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
                  :data-testid="`title-card-owned-${item.id}`"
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
        </div>

        <div class="mt-6">
          <DatabasePagination
            :page="listQuery.data.value.page"
            :total-pages="listQuery.data.value.totalPages"
            @update:page="setPage"
          />
        </div>
      </template>
    </div>
  </div>
</template>
