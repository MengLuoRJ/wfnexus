<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  codexProgressQueryKey,
  fetchCodexCategories,
  fetchCodexEntries,
  fetchCodexEntryDetail,
  fetchCodexProgress,
  type CodexCategory,
  type CodexProgress,
} from '@/api/codex'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CodexDrops from '@/components/CodexDrops.vue'
import CodexPillFilter from '@/components/CodexPillFilter.vue'
import DamageTypeIcon from '@/components/DamageTypeIcon.vue'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import CodexProgressPanel from '@/components/CodexProgressPanel.vue'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import CodexTabs from '@/components/CodexTabs.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import {
  CODEX_CATEGORY_ICONS,
  codexCategorySection,
  formatResistanceModifier,
} from '@/lib/codex'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  category: CodexCategory
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({
  title: computed(() => t(`meta.codexTitles.${props.category}`)),
})

const categoryIcon = computed(() => CODEX_CATEGORY_ICONS[props.category])
const activeSection = computed(() => codexCategorySection(props.category))

const { data: session } = useQuery(sessionQueryOptions)
const userId = computed(() => session.value?.user.id ?? null)

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedFaction = computed(() => normalizeOptionalQuery(route.query.faction))
const selectedGroup = computed(() => normalizeOptionalQuery(route.query.group))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.entry))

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

function setFilter(field: 'faction' | 'group', value: string | null) {
  updateQuery({
    [field]: value ?? undefined,
    page: undefined,
    entry: undefined,
  })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined, entry: undefined })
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
      updateQuery({ q: next || undefined, page: undefined, entry: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [
    'codex',
    'list',
    preferences.realm,
    apiLang.value,
    props.category,
    queryText.value,
    selectedFaction.value,
    selectedGroup.value,
    page.value,
  ]),
  queryFn: () =>
    fetchCodexEntries(apiLang.value, {
      category: props.category,
      q: queryText.value || undefined,
      faction: selectedFaction.value ?? undefined,
      group: selectedGroup.value ?? undefined,
      page: page.value,
    }),
  enabled: computed(() => !selectedId.value),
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
  queryKey: computed(() => [
    'codex',
    'detail',
    preferences.realm,
    apiLang.value,
    props.category,
    selectedId.value,
  ]),
  queryFn: () => fetchCodexEntryDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailData.value?.entry ?? null)
const detailNotFound = computed(() => getHttpStatus(detailError.value) === 404)

const { data: progressData } = useQuery({
  queryKey: computed(() =>
    codexProgressQueryKey(preferences.realm, userId.value ?? 'guest'),
  ),
  queryFn: () => fetchCodexProgress(preferences.realm),
  enabled: computed(() => Boolean(userId.value)),
  staleTime: 30_000,
  retry: false,
})

const progressMap = computed(() => {
  const map = new Map<string, CodexProgress>()
  for (const item of progressData.value?.items ?? []) {
    map.set(item.entryId, item)
  }
  return map
})

const activeProgress = computed(() =>
  selectedId.value ? (progressMap.value.get(selectedId.value) ?? null) : null,
)

function cardProgress(entryId: string): CodexProgress | null {
  return progressMap.value.get(entryId) ?? null
}

const detailPanel = ref<HTMLElement | null>(null)

function openEntry(id: string) {
  updateQuery({ entry: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeEntry() {
  updateQuery({ entry: undefined })
}

const { data: categoriesData } = useQuery({
  queryKey: computed(() => ['codex', 'categories', apiLang.value]),
  queryFn: () => fetchCodexCategories(apiLang.value),
  staleTime: 5 * 60_000,
  retry: 1,
})

const categoryCounts = computed<Partial<Record<CodexCategory, number>>>(() => {
  const counts: Partial<Record<CodexCategory, number>> = {}
  for (const entry of categoriesData.value?.categories ?? []) {
    counts[entry.key as CodexCategory] = entry.count
  }
  return counts
})

const factionOptions = computed(() => data.value?.facets.factions ?? [])
const groupOptions = computed(() => data.value?.facets.groups ?? [])
const factionPillOptions = computed(() =>
  factionOptions.value.map((option) => ({
    key: option.key,
    label: option.name,
    count: option.count,
  })),
)
const groupPillOptions = computed(() =>
  groupOptions.value.map((option) => ({
    key: option.key,
    label: option.name,
    count: option.count,
  })),
)

function progressLabel(progress: CodexProgress, scansRequired: number | null): string {
  if (progress.unlocked) return t('codex.progress.unlockedBadge')
  if (scansRequired && scansRequired > 0) {
    return t('codex.progress.cardScansOfRequired', {
      current: progress.scannedCount,
      required: scansRequired,
    })
  }
  return t('codex.progress.cardScans', { count: progress.scannedCount })
}
</script>

<template>
  <div class="space-y-6" data-testid="codex-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t(`codex.categoryPages.${category}.title`) }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ realmLabel }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">
        {{ t(`codex.categoryPages.${category}.subtitle`) }}
      </p>
    </div>

    <CodexSectionTabs :active="activeSection" />

    <UCard>
      <div class="space-y-3">
        <div
          v-if="category !== 'quests'"
          class="flex flex-col gap-1.5 sm:flex-row sm:items-center"
        >
          <span class="w-20 shrink-0 text-xs font-medium text-muted">
            {{ t('codex.categoryLabel') }}
          </span>
          <CodexTabs :active="category" :counts="categoryCounts" />
        </div>

        <div
          v-if="factionPillOptions.length > 0"
          class="flex flex-col gap-1.5 sm:flex-row sm:items-start"
        >
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
            {{ t('codex.filterFaction') }}
          </span>
          <CodexPillFilter
            :model-value="selectedFaction"
            :options="factionPillOptions"
            :all-label="t('codex.allFactions')"
            :label="t('codex.filterFaction')"
            test-id-prefix="codex-faction-filter"
            @update:model-value="(value) => setFilter('faction', value)"
          />
        </div>

        <div
          v-if="groupPillOptions.length > 0"
          class="flex flex-col gap-1.5 sm:flex-row sm:items-start"
        >
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-muted">
            {{ t('codex.filterGroup') }}
          </span>
          <CodexPillFilter
            :model-value="selectedGroup"
            :options="groupPillOptions"
            :all-label="t('codex.allGroups')"
            :label="t('codex.filterGroup')"
            test-id-prefix="codex-group-filter"
            @update:model-value="(value) => setFilter('group', value)"
          />
        </div>

        <div class="space-y-2 border-t border-default/60 pt-3">
          <div class="w-full sm:max-w-md">
            <label for="codex-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('codex.searchLabel') }}
            </label>
            <UInput
              id="codex-search"
              v-model="searchInput"
              type="search"
              size="md"
              class="w-full"
              maxlength="100"
              :placeholder="t(`codex.categoryPages.${category}.searchPlaceholder`)"
              :aria-label="t('codex.searchLabel')"
              data-testid="codex-search"
            />
          </div>
          <p class="text-xs text-muted">{{ t('codex.searchHint') }}</p>
        </div>
      </div>
    </UCard>

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20 space-y-5" data-testid="codex-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <CatalogImage
                v-if="detail"
                :src="detail.imageUrl"
                :alt="detail.name"
                class="size-14 shrink-0"
                :icon="categoryIcon"
              />
              <div v-if="detail" class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ detail.categoryName }}
                  </UBadge>
                  <UBadge
                    v-if="detail.factionName"
                    color="neutral"
                    variant="soft"
                    size="sm"
                  >
                    {{ detail.factionName }}
                  </UBadge>
                  <UBadge
                    v-if="detail.groupName && detail.groupName !== detail.categoryName"
                    color="neutral"
                    variant="soft"
                    size="sm"
                  >
                    {{ detail.groupName }}
                  </UBadge>
                  <UBadge v-if="detail.secret" color="warning" variant="soft" size="sm">
                    {{ t('codex.detail.secretBadge') }}
                  </UBadge>
                  <UBadge
                    v-if="detail.tradable"
                    color="success"
                    variant="soft"
                    size="sm"
                  >
                    {{ t('database.entity.tradable') }}
                  </UBadge>
                </div>
                <p v-if="detail.nameEn && detail.nameEn !== detail.name" class="text-xs text-muted">
                  {{ detail.nameEn }}
                </p>
              </div>
              <div v-else class="text-sm font-medium text-muted">
                {{ t('codex.detail.title') }}
              </div>
            </div>
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-tabler-x"
              :aria-label="t('database.entity.close')"
              data-testid="codex-detail-close"
              @click="closeEntry()"
            >
              {{ t('database.entity.close') }}
            </UButton>
          </div>
        </template>

        <div v-if="detailPending && !detail" class="space-y-3" data-testid="codex-detail-loading">
          <p class="text-sm text-muted">{{ t('codex.detail.loading') }}</p>
          <div class="h-24 animate-pulse rounded-xl bg-elevated" />
          <div class="h-40 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="detailIsError && !detail" class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="
              detailNotFound ? t('codex.detail.notFound') : t('codex.detail.loadFailed')
            "
            :description="
              detailNotFound ? '' : t('codex.detail.loadFailedDescription')
            "
            data-testid="codex-detail-error"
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
          <div v-if="detail.scansRequired && detail.scansRequired > 0" class="flex flex-wrap gap-1.5">
            <UBadge color="primary" variant="soft" size="sm">
              {{ t('codex.detail.scansRequired', { count: detail.scansRequired }) }}
            </UBadge>
          </div>

          <section>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h3>
            <p
              v-if="detail.description || detail.overview"
              class="mt-2 whitespace-pre-line text-sm leading-6 text-toned"
              data-testid="codex-detail-description"
            >
              {{ detail.description || detail.overview }}
            </p>
            <p v-else class="mt-2 text-sm text-muted">
              {{ t('codex.detail.noDescription') }}
            </p>
          </section>

          <section v-if="detail.transmission">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('codex.detail.transmissionTitle') }}
            </h3>
            <p
              class="mt-2 whitespace-pre-line rounded-xl border border-default bg-elevated/40 px-3 py-2.5 text-sm leading-6 text-toned"
              data-testid="codex-detail-transmission"
            >
              {{ detail.transmission }}
            </p>
          </section>

          <CodexProgressPanel
            :entry-id="detail.id"
            :scans-required="detail.scansRequired"
            :progress="activeProgress"
            :user-id="userId"
          />

          <section v-if="detail.stats.length > 0">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.statsTitle') }}
            </h3>
            <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              <div
                v-for="stat in detail.stats"
                :key="stat.key"
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ stat.label }}</dt>
                <dd class="text-right font-medium tabular-nums text-highlighted">
                  {{ stat.value }}
                </dd>
              </div>
            </dl>
          </section>

          <section v-if="detail.resistances.length > 0">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('codex.detail.resistancesTitle') }}
            </h3>
            <ul class="mt-2 space-y-2" data-testid="codex-resistances">
              <li
                v-for="resistance in detail.resistances"
                :key="resistance.typeKey"
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-default px-3 py-2 text-sm"
              >
                <span class="flex flex-wrap items-center gap-2">
                  <span class="font-medium text-highlighted">{{ resistance.typeName }}</span>
                  <span
                    v-if="resistance.amount !== null"
                    class="text-xs tabular-nums text-muted"
                  >
                    {{ t('codex.detail.resistanceAmount', { amount: resistance.amount }) }}
                  </span>
                </span>
                <span class="flex flex-wrap items-center gap-1.5">
                  <UBadge
                    v-for="affector in resistance.affectors"
                    :key="affector.elementKey"
                    color="neutral"
                    variant="soft"
                    size="sm"
                    class="gap-1"
                  >
                    <DamageTypeIcon :damage-key="affector.elementKey" />
                    {{ affector.elementName }} {{ formatResistanceModifier(affector.modifier) }}
                  </UBadge>
                  <span v-if="resistance.affectors.length === 0" class="text-xs text-muted">
                    {{ t('database.entity.none') }}
                  </span>
                </span>
              </li>
            </ul>
          </section>

          <CodexDrops :drops="detail.drops" />
        </div>
      </UCard>

      <template v-if="detail">
        <EntityWikiCard
          :entity-kind="detail.category === 'quests' ? 'quest' : 'codex'"
          :entity-id="detail.id"
        />

        <EntityCommunityPanel
          target-kind="codex"
          :target-id="detail.id"
          :target-name="detail.name"
        />
      </template>
    </div>

    <template v-if="!selectedId">
    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="codex-loading">
        <p class="text-sm text-muted">{{ t('codex.loading') }}</p>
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
          icon="i-tabler-alert-circle"
          :title="t('codex.loadFailedTitle')"
          :description="t('codex.loadFailedDescription')"
          data-testid="codex-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UCard>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="font-medium text-highlighted" data-testid="codex-total">
            {{ t('codex.total', { total: data.total }) }}
          </span>
        </div>

        <div
          v-if="data.items.length === 0"
          class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
          data-testid="codex-empty"
        >
          <p class="font-medium text-highlighted">
            {{ t(`codex.categoryPages.${category}.emptyTitle`) }}
          </p>
          <p class="mt-1 text-sm text-muted">
            {{ t(`codex.categoryPages.${category}.emptyDescription`) }}
          </p>
        </div>

        <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="entry in data.items"
            :key="entry.id"
            type="button"
            class="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors"
            :class="
              selectedId === entry.id
                ? 'border-primary bg-primary/5'
                : 'border-default hover:border-primary/50'
            "
            :aria-pressed="selectedId === entry.id"
            :data-testid="`codex-card-${entry.id}`"
            @click="openEntry(entry.id)"
          >
            <CatalogImage
              :src="entry.imageUrl"
              :alt="entry.name"
              class="size-16 shrink-0"
              :icon="categoryIcon"
            />
            <span class="min-w-0 flex-1 space-y-1.5">
              <span class="flex flex-wrap items-center gap-1.5">
                <span class="break-words text-sm font-medium leading-5 text-highlighted">
                  {{ entry.name }}
                </span>
                <UBadge v-if="entry.secret" color="warning" variant="soft" size="sm">
                  {{ t('codex.detail.secretBadge') }}
                </UBadge>
                <UBadge
                  v-if="cardProgress(entry.id)?.unlocked"
                  color="success"
                  variant="soft"
                  size="sm"
                  :title="progressLabel(cardProgress(entry.id)!, entry.scansRequired)"
                  data-testid="codex-card-unlocked"
                >
                  <UIcon name="i-tabler-bookmark-check" class="size-3.5" />
                </UBadge>
              </span>
              <span
                v-if="entry.nameEn && entry.nameEn !== entry.name"
                class="block break-words text-xs text-muted"
              >
                {{ entry.nameEn }}
              </span>
              <span
                v-if="entry.overview"
                class="line-clamp-2 block text-xs leading-5 text-muted"
              >
                {{ entry.overview }}
              </span>
              <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                <UBadge v-if="entry.factionName" color="neutral" variant="soft" size="sm">
                  {{ entry.factionName }}
                </UBadge>
                <UBadge
                  v-if="entry.groupName && entry.groupName !== entry.categoryName"
                  color="neutral"
                  variant="soft"
                  size="sm"
                >
                  {{ entry.groupName }}
                </UBadge>
                <span v-if="entry.dropCount > 0">
                  {{ t('codex.cardDrops', { count: entry.dropCount }) }}
                </span>
                <span v-if="cardProgress(entry.id) && !cardProgress(entry.id)?.unlocked">
                  {{ progressLabel(cardProgress(entry.id)!, entry.scansRequired) }}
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
    </template>
  </div>
</template>
