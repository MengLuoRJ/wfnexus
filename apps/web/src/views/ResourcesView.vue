<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchResourceDetail, fetchResources } from '@/api/database'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import DatabaseTabs from '@/components/DatabaseTabs.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.resourcesTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedType = computed(() => normalizeOptionalQuery(route.query.type))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.resource))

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

function setType(value: string | null) {
  updateQuery({ type: value ?? undefined, page: undefined, resource: undefined })
}

function onTypeChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  setType(value || null)
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined, resource: undefined })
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
      updateQuery({ q: next || undefined, page: undefined, resource: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [
    'database',
    'resources',
    'global',
    apiLang.value,
    queryText.value,
    selectedType.value,
    page.value,
  ]),
  queryFn: () =>
    fetchResources(apiLang.value, {
      q: queryText.value || undefined,
      type: selectedType.value ?? undefined,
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
  queryKey: computed(() => [
    'database',
    'resource-detail',
    'global',
    apiLang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchResourceDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailData.value?.resource ?? null)
const detailNotFound = computed(() => getHttpStatus(detailError.value) === 404)

const detailPanel = ref<HTMLElement | null>(null)

function openResource(id: string) {
  updateQuery({ resource: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeResource() {
  updateQuery({ resource: undefined })
}

const typeOptions = computed(() => data.value?.types ?? [])
</script>

<template>
  <div class="space-y-6" data-testid="resources-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('database.resources.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('database.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">
        {{ t('database.resources.subtitle') }}
      </p>
    </div>

    <DatabaseTabs />

    <UCard>
      <div class="space-y-4">
        <div class="w-full sm:max-w-md">
          <label for="resource-search" class="mb-1 block text-xs font-medium text-muted">
            {{ t('database.resources.searchLabel') }}
          </label>
          <UInput
            id="resource-search"
            v-model="searchInput"
            type="search"
            size="md"
            class="w-full"
            maxlength="100"
            :placeholder="t('database.resources.searchPlaceholder')"
            :aria-label="t('database.resources.searchLabel')"
            data-testid="resources-search"
          />
          <p class="mt-1 text-xs text-muted">{{ t('database.resources.searchHint') }}</p>
        </div>

        <div class="w-full sm:max-w-xs">
          <label for="resource-type-filter" class="mb-1 block text-xs font-medium text-muted">
            {{ t('database.resources.filterType') }}
          </label>
          <select
            id="resource-type-filter"
            :value="selectedType ?? ''"
            class="w-full rounded-md border border-default bg-default px-2.5 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            :aria-label="t('database.resources.filterType')"
            data-testid="resource-type-filter"
            @change="onTypeChange"
          >
            <option value="">{{ t('database.resources.allTypes') }}</option>
            <option v-for="option in typeOptions" :key="option.key" :value="option.key">
              {{ option.name }} ({{ option.count }})
            </option>
          </select>
        </div>
      </div>
    </UCard>

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="resource-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <CatalogImage
                v-if="detail"
                :src="detail.imageUrl"
                :alt="detail.name"
                class="size-14 shrink-0"
                icon="i-lucide-gem"
              />
              <div v-if="detail" class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ detail.typeName }}
                  </UBadge>
                </div>
                <p v-if="detail.nameEn && detail.nameEn !== detail.name" class="text-xs text-muted">
                  {{ detail.nameEn }}
                </p>
              </div>
              <div v-else class="text-sm font-medium text-muted">
                {{ t('database.resources.detailTitle') }}
              </div>
            </div>
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-lucide-x"
              :aria-label="t('database.entity.close')"
              data-testid="resource-detail-close"
              @click="closeResource()"
            >
              {{ t('database.entity.close') }}
            </UButton>
          </div>
        </template>

        <div v-if="detailPending && !detail" class="space-y-3" data-testid="resource-detail-loading">
          <p class="text-sm text-muted">{{ t('database.resources.detailLoading') }}</p>
          <div class="h-24 animate-pulse rounded-xl bg-elevated" />
          <div class="h-40 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="detailIsError && !detail" class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="
              detailNotFound
                ? t('database.resources.detailNotFound')
                : t('database.resources.detailLoadFailed')
            "
            :description="
              detailNotFound ? '' : t('database.resources.detailLoadFailedDescription')
            "
            data-testid="resource-detail-error"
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

          <section>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h3>
            <p
              v-if="detail.description"
              class="mt-2 whitespace-pre-line text-sm leading-6 text-toned"
            >
              {{ detail.description }}
            </p>
            <p v-else class="mt-2 text-sm text-muted">
              {{ t('database.resources.noDescription') }}
            </p>
          </section>

          <EntityDrops :drops="detail.drops" />

          <EntityCommunityPanel
            target-kind="resource"
            :target-id="detail.id"
            :target-name="detail.name"
          />
        </div>
      </UCard>
    </div>

    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="resources-loading">
        <p class="text-sm text-muted">{{ t('database.resources.loading') }}</p>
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
          :title="t('database.resources.loadFailedTitle')"
          :description="t('database.resources.loadFailedDescription')"
          data-testid="resources-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UCard>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="font-medium text-highlighted" data-testid="resources-total">
            {{ t('database.resources.total', { total: data.total }) }}
          </span>
        </div>

        <div
          v-if="data.items.length === 0"
          class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
          data-testid="resources-empty"
        >
          <p class="font-medium text-highlighted">{{ t('database.resources.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('database.resources.emptyDescription') }}</p>
        </div>

        <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="resource in data.items"
            :key="resource.id"
            type="button"
            class="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors"
            :class="
              selectedId === resource.id
                ? 'border-primary bg-primary/5'
                : 'border-default hover:border-primary/50'
            "
            :aria-pressed="selectedId === resource.id"
            :data-testid="`resource-card-${resource.id}`"
            @click="openResource(resource.id)"
          >
            <CatalogImage
              :src="resource.imageUrl"
              :alt="resource.name"
              class="size-16 shrink-0"
              icon="i-lucide-gem"
            />
            <span class="min-w-0 flex-1 space-y-1.5">
              <span class="break-words text-sm font-medium leading-5 text-highlighted">
                {{ resource.name }}
              </span>
              <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ resource.typeName }}
                </UBadge>
                <span v-if="resource.dropCount > 0">
                  {{ t('database.resources.cardDrops', { count: resource.dropCount }) }}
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
