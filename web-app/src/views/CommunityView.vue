<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  deleteCommunityBuild,
  deleteCommunityGuide,
  fetchCommunityBuilds,
  fetchCommunityGuides,
  fetchMyCommunityBuilds,
  fetchMyCommunityGuides,
  type CommunityFeedSort,
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildPreviewModal from '@/components/CommunityBuildPreviewModal.vue'
import CommunityLikeButton from '@/components/CommunityLikeButton.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { communityErrorMessage, formatCommunityDate } from '@/lib/community'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type BoardTab = 'builds' | 'guides'

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

useHead({ title: computed(() => t('meta.communityTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const activeTab = computed<BoardTab>(() =>
  normalizeOptionalQuery(route.query.tab) === 'guides' ? 'guides' : 'builds',
)
const sort = computed<CommunityFeedSort>(() =>
  normalizeOptionalQuery(route.query.sort) === 'new' ? 'new' : 'hot',
)
const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedCategory = computed(() => normalizeOptionalQuery(route.query.category))
const page = computed(() => parsePageQuery(route.query.page, 1))
const previewId = ref<string | null>(null)
const mineOpen = ref(false)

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

function setTab(tab: BoardTab) {
  if (tab === activeTab.value) return
  searchInput.value = ''
  updateQuery({ tab: tab === 'builds' ? undefined : tab, q: undefined, category: undefined, page: undefined })
}

function setSort(next: CommunityFeedSort) {
  if (next === sort.value) return
  updateQuery({ sort: next === 'hot' ? undefined : next, page: undefined })
}

function setCategory(category: string) {
  updateQuery({ category: category === 'all' ? undefined : category, page: undefined })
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
    if (next !== queryText.value) updateQuery({ q: next || undefined, page: undefined })
  }, 250)
})
onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const categories = computed(() => [
  { value: 'all', label: t('community.filterAll') },
  { value: 'warframes', label: t('community.categories.warframes') },
  { value: 'primary', label: t('community.categories.primary') },
  { value: 'secondary', label: t('community.categories.secondary') },
  { value: 'melee', label: t('community.categories.melee') },
  { value: 'companions', label: t('community.categories.companions') },
])

const buildsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.builds(realm.value, apiLang.value, {
      q: queryText.value || undefined,
      category: selectedCategory.value,
      sort: sort.value,
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityBuilds({
      realm: realm.value,
      lang: apiLang.value,
      q: queryText.value || undefined,
      category: selectedCategory.value,
      sort: sort.value,
      page: page.value,
    }),
  enabled: computed(() => activeTab.value === 'builds'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const guidesQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.guides(realm.value, apiLang.value, {
      q: queryText.value || undefined,
      sort: sort.value,
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityGuides({
      realm: realm.value,
      lang: apiLang.value,
      q: queryText.value || undefined,
      sort: sort.value,
      page: page.value,
    }),
  enabled: computed(() => activeTab.value === 'guides'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const builds = computed(() => buildsQuery.data.value?.items ?? [])
const guides = computed(() => guidesQuery.data.value?.items ?? [])

watch(
  () => buildsQuery.data.value,
  (value) => {
    if (activeTab.value === 'builds' && value && page.value > value.totalPages) setPage(value.totalPages)
  },
)
watch(
  () => guidesQuery.data.value,
  (value) => {
    if (activeTab.value === 'guides' && value && page.value > value.totalPages) setPage(value.totalPages)
  },
)

const newBuildLink = computed(() =>
  user.value
    ? { name: 'community-build-new' }
    : { name: 'login', query: { redirect: '/community/builds/new' } },
)
const newGuideLink = computed(() =>
  user.value
    ? { name: 'community-guide-new' }
    : { name: 'login', query: { redirect: '/community/guides/new' } },
)

const myPage = ref(1)
const myTab = ref<BoardTab>('builds')
const myBuildsQuery = useQuery({
  queryKey: computed(() => communityKeys.myBuilds(realm.value, apiLang.value, myPage.value)),
  queryFn: () =>
    fetchMyCommunityBuilds({ realm: realm.value, lang: apiLang.value, page: myPage.value }),
  enabled: computed(() => Boolean(user.value) && mineOpen.value && myTab.value === 'builds'),
  placeholderData: keepPreviousData,
  retry: 1,
})
const myGuidesQuery = useQuery({
  queryKey: computed(() => communityKeys.myGuides(realm.value, apiLang.value, myPage.value)),
  queryFn: () =>
    fetchMyCommunityGuides({ realm: realm.value, lang: apiLang.value, page: myPage.value }),
  enabled: computed(() => Boolean(user.value) && mineOpen.value && myTab.value === 'guides'),
  placeholderData: keepPreviousData,
  retry: 1,
})
const myBuilds = computed(() => myBuildsQuery.data.value?.items ?? [])
const myGuides = computed(() => myGuidesQuery.data.value?.items ?? [])

function setMyTab(tab: BoardTab) {
  myTab.value = tab
  myPage.value = 1
}

const deletingKey = ref<string | null>(null)
async function removeBuild(id: string) {
  if (deletingKey.value) return
  deletingKey.value = `build:${id}`
  try {
    await deleteCommunityBuild(id)
    toast.add({ title: t('community.editor.toast.buildDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({ title: communityErrorMessage(error, (key) => t(key)), color: 'error' })
  } finally {
    deletingKey.value = null
  }
}
async function removeGuide(id: string) {
  if (deletingKey.value) return
  deletingKey.value = `guide:${id}`
  try {
    await deleteCommunityGuide(id)
    toast.add({ title: t('community.editor.toast.guideDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({ title: communityErrorMessage(error, (key) => t(key)), color: 'error' })
  } finally {
    deletingKey.value = null
  }
}

function statusColor(status: string): 'neutral' | 'success' | 'warning' | 'error' {
  if (status === 'approved' || status === 'published') return 'success'
  if (status === 'pending' || status === 'draft') return 'warning'
  if (status === 'rejected' || status === 'hidden') return 'error'
  return 'neutral'
}
</script>

<template>
  <div class="space-y-8" data-testid="community-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('community.feed.title') }}
        </h1>
        <p class="mt-1 text-sm text-muted">{{ t('community.feed.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          v-if="user"
          size="sm"
          variant="outline"
          color="neutral"
          icon="i-tabler-user"
          data-testid="community-my-content"
          @click="mineOpen = true"
        >
          {{ t('community.feed.myContent') }}
        </UButton>
        <UButton
          :to="newBuildLink"
          size="sm"
          icon="i-tabler-plus"
          data-testid="community-new-build"
        >
          {{ t('community.newBuild') }}
        </UButton>
        <UButton
          :to="newGuideLink"
          size="sm"
          variant="outline"
          color="neutral"
          icon="i-tabler-pencil"
          data-testid="community-new-guide"
        >
          {{ t('community.newGuide') }}
        </UButton>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
      <div class="flex flex-wrap items-center gap-1" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'builds'"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="activeTab === 'builds' ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-elevated hover:text-highlighted'"
          data-testid="community-tab-builds"
          @click="setTab('builds')"
        >
          {{ t('community.feed.tabBuilds') }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'guides'"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="activeTab === 'guides' ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-elevated hover:text-highlighted'"
          data-testid="community-tab-guides"
          @click="setTab('guides')"
        >
          {{ t('community.feed.tabGuides') }}
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('community.feed.sortLabel')">
        <UButton
          size="sm"
          :variant="sort === 'hot' ? 'solid' : 'outline'"
          :color="sort === 'hot' ? 'primary' : 'neutral'"
          icon="i-tabler-flame"
          :aria-pressed="sort === 'hot'"
          data-testid="community-sort-hot"
          @click="setSort('hot')"
        >
          {{ t('community.feed.sortHot') }}
        </UButton>
        <UButton
          size="sm"
          :variant="sort === 'new' ? 'solid' : 'outline'"
          :color="sort === 'new' ? 'primary' : 'neutral'"
          icon="i-tabler-clock"
          :aria-pressed="sort === 'new'"
          data-testid="community-sort-new"
          @click="setSort('new')"
        >
          {{ t('community.feed.sortNew') }}
        </UButton>
      </div>
    </div>

    <div v-if="activeTab === 'builds'" class="space-y-4" data-testid="community-builds-tab">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <UInput
          v-model="searchInput"
          icon="i-tabler-search"
          :placeholder="t('community.searchPlaceholder')"
          class="w-full lg:max-w-sm"
          autocomplete="off"
          data-testid="community-search"
        />
        <div class="flex flex-wrap items-center gap-1.5" role="group">
          <UButton
            v-for="option in categories"
            :key="option.value"
            size="sm"
            :variant="(selectedCategory ?? 'all') === option.value ? 'solid' : 'outline'"
            :color="(selectedCategory ?? 'all') === option.value ? 'primary' : 'neutral'"
            :aria-pressed="(selectedCategory ?? 'all') === option.value"
            :data-testid="`community-category-${option.value}`"
            @click="setCategory(option.value)"
          >
            {{ option.label }}
          </UButton>
        </div>
      </div>

      <div v-if="buildsQuery.isPending.value" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div v-for="n in 3" :key="n" class="h-48 animate-pulse rounded-2xl bg-elevated/60" />
      </div>
      <div
        v-else-if="buildsQuery.isError.value"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
      >
        <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
        <UButton size="xs" variant="outline" color="neutral" @click="buildsQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
      <p
        v-else-if="builds.length === 0"
        class="rounded-2xl border border-dashed border-default p-6 text-center text-sm text-muted"
        data-testid="community-builds-empty"
      >
        {{ t('community.empty.builds') }}
      </p>
      <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="community-builds-list">
        <div
          v-for="build in builds"
          :key="build.id"
          role="button"
          tabindex="0"
          class="group flex cursor-pointer flex-col rounded-2xl border border-default bg-elevated/20 p-4 transition hover:border-primary/50"
          :data-testid="`community-build-card-${build.id}`"
          @click="previewId = build.id"
          @keydown.enter="previewId = build.id"
        >
          <div class="flex items-start gap-3">
            <CatalogImage
              :src="build.targetImageUrl"
              :alt="build.targetName"
              class="size-14 shrink-0"
              icon="i-tabler-shield"
            />
            <div class="min-w-0 flex-1">
              <p class="text-xs text-muted">{{ build.targetCategoryName }} · {{ build.targetName }}</p>
              <h3 class="line-clamp-2 font-semibold text-highlighted group-hover:text-primary">
                {{ build.title }}
              </h3>
            </div>
            <CommunityLikeButton
              target-type="build"
              :target-id="build.id"
              :like-count="build.likeCount"
              :liked-by-me="build.likedByMe"
              :is-own="build.isOwn"
              size="xs"
            />
          </div>
          <p v-if="build.description" class="mt-3 line-clamp-2 whitespace-pre-line text-sm text-toned">
            {{ build.description }}
          </p>
          <p class="mt-2 text-xs text-muted">
            {{ t('community.card.by', { name: build.author.name }) }} ·
            {{ formatCommunityDate(build.publishedAt ?? build.updatedAt, locale) }}
          </p>
          <div class="mt-auto flex flex-wrap gap-1.5 pt-3 text-[11px] text-muted">
            <span class="rounded-md bg-elevated px-1.5 py-0.5">
              {{ t('community.card.mods', { count: build.summary.modCount }) }}
            </span>
            <span v-if="build.summary.arcaneCount > 0" class="rounded-md bg-elevated px-1.5 py-0.5">
              {{ t('community.card.arcanes', { count: build.summary.arcaneCount }) }}
            </span>
            <span class="rounded-md bg-elevated px-1.5 py-0.5">
              {{ t('community.card.capacity', { used: build.summary.capacityUsed, max: build.summary.capacityMax }) }}
            </span>
            <span class="rounded-md bg-elevated px-1.5 py-0.5">
              {{ t('community.card.forma', { count: build.summary.formaCount }) }}
            </span>
          </div>
        </div>
      </div>
      <DatabasePagination
        v-if="buildsQuery.data.value"
        :page="buildsQuery.data.value.page"
        :total-pages="buildsQuery.data.value.totalPages"
        @update:page="setPage"
      />
    </div>

    <div v-else class="space-y-4" data-testid="community-guides-tab">
      <UInput
        v-model="searchInput"
        icon="i-tabler-search"
        :placeholder="t('community.guideSearchPlaceholder')"
        class="w-full lg:max-w-sm"
        autocomplete="off"
        data-testid="community-search"
      />
      <div v-if="guidesQuery.isPending.value" class="space-y-3">
        <div v-for="n in 3" :key="n" class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
      </div>
      <div
        v-else-if="guidesQuery.isError.value"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
      >
        <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
        <UButton size="xs" variant="outline" color="neutral" @click="guidesQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
      <p
        v-else-if="guides.length === 0"
        class="rounded-2xl border border-dashed border-default p-6 text-center text-sm text-muted"
        data-testid="community-guides-empty"
      >
        {{ t('community.empty.guides') }}
      </p>
      <div v-else class="space-y-3" data-testid="community-guides-list">
        <article
          v-for="guide in guides"
          :key="guide.id"
          class="rounded-2xl border border-default bg-elevated/20 p-4 transition hover:border-primary/50"
          :data-testid="`community-guide-card-${guide.id}`"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="rounded-md bg-elevated px-1.5 py-0.5">
                  {{ t(`community.targetKinds.${guide.target.kind}`) }}
                </span>
                <span>{{ guide.target.name }}</span>
              </div>
              <RouterLink
                :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
                class="mt-1.5 block font-semibold text-highlighted hover:text-primary"
              >
                {{ guide.title }}
              </RouterLink>
            </div>
            <CommunityLikeButton
              target-type="guide"
              :target-id="guide.id"
              :like-count="guide.likeCount"
              :liked-by-me="guide.likedByMe"
              :is-own="guide.isOwn"
              size="xs"
            />
          </div>
          <p class="mt-2 line-clamp-3 whitespace-pre-line text-sm text-toned">{{ guide.summary }}</p>
          <p class="mt-2 text-xs text-muted">
            {{ t('community.guides.authorLabel') }}：{{ guide.authorName }} ·
            {{ t(`community.guides.declaration${guide.declaration === 'creator' ? 'Creator' : 'Recommender'}`) }} ·
            {{ t('community.card.by', { name: guide.author.name }) }} ·
            {{ formatCommunityDate(guide.publishedAt ?? guide.updatedAt, locale) }}
          </p>
        </article>
      </div>
      <DatabasePagination
        v-if="guidesQuery.data.value"
        :page="guidesQuery.data.value.page"
        :total-pages="guidesQuery.data.value.totalPages"
        @update:page="setPage"
      />
    </div>

    <CommunityBuildPreviewModal :build-id="previewId" @close="previewId = null" />

    <Teleport to="body">
      <div
        v-if="mineOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        data-testid="community-mine-modal"
        @click.self="mineOpen = false"
      >
        <div
          class="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-default bg-default shadow-xl"
          role="dialog"
          aria-modal="true"
        >
          <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-3">
            <div>
              <h2 class="text-base font-semibold text-highlighted">{{ t('community.feed.myContent') }}</h2>
              <p class="text-xs text-muted">{{ t('community.feed.myContentHint') }}</p>
            </div>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-tabler-x"
              :aria-label="t('common.cancel')"
              @click="mineOpen = false"
            />
          </div>
          <div class="flex items-center gap-1 border-b border-default px-4 py-2">
            <UButton
              size="xs"
              :variant="myTab === 'builds' ? 'solid' : 'outline'"
              :color="myTab === 'builds' ? 'primary' : 'neutral'"
              @click="setMyTab('builds')"
            >
              {{ t('community.mine.builds') }}
            </UButton>
            <UButton
              size="xs"
              :variant="myTab === 'guides' ? 'solid' : 'outline'"
              :color="myTab === 'guides' ? 'primary' : 'neutral'"
              @click="setMyTab('guides')"
            >
              {{ t('community.mine.guides') }}
            </UButton>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto p-4">
            <template v-if="myTab === 'builds'">
              <p v-if="myBuildsQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
              <p v-else-if="myBuilds.length === 0" class="text-sm text-muted">{{ t('community.empty.myBuilds') }}</p>
              <div v-else class="space-y-3">
                <div
                  v-for="build in myBuilds"
                  :key="build.id"
                  class="rounded-xl border border-default bg-elevated/20 p-3"
                >
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <UBadge :color="statusColor(build.status)" variant="soft" size="sm">
                          {{ t(`community.status.${build.status}`) }}
                        </UBadge>
                        <span class="text-xs text-muted">{{ build.targetName }}</span>
                      </div>
                      <p class="mt-1 font-medium text-highlighted">{{ build.title }}</p>
                      <p v-if="build.reviewNote" class="mt-1 text-xs text-muted">
                        {{ t('community.builds.reviewNote') }}：{{ build.reviewNote }}
                      </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <UButton
                        v-if="build.status !== 'hidden'"
                        :to="{ name: 'community-build-edit', params: { id: build.id } }"
                        size="xs"
                        variant="outline"
                        color="neutral"
                        @click="mineOpen = false"
                      >
                        {{ t('community.card.edit') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="outline"
                        color="error"
                        :loading="deletingKey === `build:${build.id}`"
                        @click="removeBuild(build.id)"
                      >
                        {{ t('community.card.delete') }}
                      </UButton>
                      <UButton
                        :to="{ name: 'community-build-detail', params: { id: build.id } }"
                        size="xs"
                        variant="soft"
                        @click="mineOpen = false"
                      >
                        {{ t('community.card.view') }}
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
              <DatabasePagination
                v-if="myBuildsQuery.data.value"
                class="mt-3"
                :page="myBuildsQuery.data.value.page"
                :total-pages="myBuildsQuery.data.value.totalPages"
                @update:page="myPage = $event"
              />
            </template>
            <template v-else>
              <p v-if="myGuidesQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
              <p v-else-if="myGuides.length === 0" class="text-sm text-muted">{{ t('community.empty.myGuides') }}</p>
              <div v-else class="space-y-3">
                <div
                  v-for="guide in myGuides"
                  :key="guide.id"
                  class="rounded-xl border border-default bg-elevated/20 p-3"
                >
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <UBadge :color="statusColor(guide.status)" variant="soft" size="sm">
                          {{ t(`community.status.${guide.status}`) }}
                        </UBadge>
                        <span class="text-xs text-muted">{{ guide.target.name }}</span>
                      </div>
                      <p class="mt-1 font-medium text-highlighted">{{ guide.title }}</p>
                      <p v-if="guide.reviewNote" class="mt-1 text-xs text-muted">
                        {{ t('community.shortReviews.reviewNote') }}：{{ guide.reviewNote }}
                      </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <UButton
                        v-if="guide.status !== 'hidden'"
                        :to="{ name: 'community-guide-edit', params: { id: guide.id } }"
                        size="xs"
                        variant="outline"
                        color="neutral"
                        @click="mineOpen = false"
                      >
                        {{ t('community.card.edit') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="outline"
                        color="error"
                        :loading="deletingKey === `guide:${guide.id}`"
                        @click="removeGuide(guide.id)"
                      >
                        {{ t('community.card.delete') }}
                      </UButton>
                      <UButton
                        :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
                        size="xs"
                        variant="soft"
                        @click="mineOpen = false"
                      >
                        {{ t('community.card.view') }}
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
              <DatabasePagination
                v-if="myGuidesQuery.data.value"
                class="mt-3"
                :page="myGuidesQuery.data.value.page"
                :total-pages="myGuidesQuery.data.value.totalPages"
                @update:page="myPage = $event"
              />
            </template>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
