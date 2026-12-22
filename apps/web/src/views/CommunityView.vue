<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  adminReportAction,
  communityKeys,
  deleteCommunityBuild,
  deleteCommunityGuide,
  fetchAdminReports,
  fetchCommunityBuilds,
  fetchCommunityGuides,
  fetchMyCommunityBuilds,
  fetchMyCommunityGuides,
  type CommunityBuildDto,
  type CommunityGuideDto,
  type CommunityRealm,
  type CommunityReportDto,
} from '@/api/community'
import { fetchMe } from '@/api/me'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { communityErrorMessage, formatCommunityDate } from '@/lib/community'
import { normalizeOptionalQuery, parsePageQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type CommunityTab = 'builds' | 'guides' | 'mine' | 'reports'

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm: CommunityRealm = 'global'

useHead({ title: computed(() => t('meta.communityTitle')) })

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const { data: meData } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
  enabled: computed(() => Boolean(user.value)),
  retry: 1,
})
const isAdmin = computed(() => meData.value?.user.role === 'admin')

function normalizeTab(value: unknown): CommunityTab | null {
  if (typeof value === 'string' && ['builds', 'guides', 'mine', 'reports'].includes(value)) {
    return value as CommunityTab
  }
  return null
}

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedCategory = computed(() => normalizeOptionalQuery(route.query.category))
const page = computed(() => parsePageQuery(route.query.page, 1))
const mineType = computed<'builds' | 'guides'>(() =>
  normalizeOptionalQuery(route.query.mineType) === 'guides' ? 'guides' : 'builds',
)
const reportStatus = computed(() => {
  const value = normalizeOptionalQuery(route.query.reportStatus)
  return value && ['open', 'resolved', 'dismissed', 'all'].includes(value) ? value : 'open'
})

const activeTab = computed<CommunityTab>(() => {
  const tab = normalizeTab(route.query.tab) ?? 'builds'
  if (tab === 'reports' && meData.value && !isAdmin.value) return 'builds'
  return tab
})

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

watch(
  () => [route.query.tab, isAdmin.value, Boolean(meData.value)],
  () => {
    if (normalizeTab(route.query.tab) === 'reports' && meData.value && !isAdmin.value) {
      updateQuery({ tab: undefined, page: undefined })
    }
  },
)

function setTab(tab: CommunityTab) {
  if (tab === activeTab.value) return
  searchInput.value = ''
  updateQuery({
    tab: tab === 'builds' ? undefined : tab,
    q: undefined,
    page: undefined,
    category: undefined,
    mineType: undefined,
    reportStatus: undefined,
  })
}

function setCategory(category: string) {
  updateQuery({ category: category === 'all' ? undefined : category, page: undefined })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined })
}

function setMineType(type: 'builds' | 'guides') {
  if (type === mineType.value) return
  updateQuery({ mineType: type === 'builds' ? undefined : type, page: undefined })
}

function setReportStatus(status: string) {
  if (status === reportStatus.value) return
  updateQuery({ reportStatus: status === 'open' ? undefined : status, page: undefined })
}

function onReportStatusChange(event: Event) {
  setReportStatus((event.target as HTMLSelectElement).value)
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

const tabs = computed(() => {
  const list: { key: CommunityTab; label: string }[] = [
    { key: 'builds', label: t('community.tabs.builds') },
    { key: 'guides', label: t('community.tabs.guides') },
    { key: 'mine', label: t('community.tabs.mine') },
  ]
  if (isAdmin.value) list.push({ key: 'reports', label: t('community.tabs.reports') })
  return list
})

const categories = computed(() => [
  { value: 'all', label: t('community.filterAll') },
  { value: 'warframes', label: t('community.categories.warframes') },
  { value: 'primary', label: t('community.categories.primary') },
  { value: 'secondary', label: t('community.categories.secondary') },
  { value: 'melee', label: t('community.categories.melee') },
])

const reportStatuses = computed(() => [
  { value: 'open', label: t('community.status.open') },
  { value: 'resolved', label: t('community.status.resolved') },
  { value: 'dismissed', label: t('community.status.dismissed') },
  { value: 'all', label: t('community.admin.statusAll') },
])

function statusColor(status: string): 'neutral' | 'success' | 'warning' | 'error' {
  if (status === 'published') return 'success'
  if (status === 'draft' || status === 'open') return 'warning'
  if (status === 'hidden') return 'error'
  return 'neutral'
}

function statusLabel(status: string): string {
  return t(`community.status.${status}`)
}

const buildsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.builds(realm, apiLang.value, {
      q: queryText.value || undefined,
      category: selectedCategory.value,
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityBuilds({
      realm,
      lang: apiLang.value,
      q: queryText.value || undefined,
      category: selectedCategory.value,
      page: page.value,
    }),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'builds'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const guidesQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.guides(realm, apiLang.value, {
      q: queryText.value || undefined,
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityGuides({
      realm,
      lang: apiLang.value,
      q: queryText.value || undefined,
      page: page.value,
    }),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'guides'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const myBuildsQuery = useQuery({
  queryKey: computed(() => communityKeys.myBuilds(realm, apiLang.value, page.value)),
  queryFn: () =>
    fetchMyCommunityBuilds({ realm, lang: apiLang.value, page: page.value }),
  enabled: computed(
    () => Boolean(user.value) && activeTab.value === 'mine' && mineType.value === 'builds',
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})

const myGuidesQuery = useQuery({
  queryKey: computed(() => communityKeys.myGuides(realm, apiLang.value, page.value)),
  queryFn: () =>
    fetchMyCommunityGuides({ realm, lang: apiLang.value, page: page.value }),
  enabled: computed(
    () => Boolean(user.value) && activeTab.value === 'mine' && mineType.value === 'guides',
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})

const reportsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.adminReports(realm, apiLang.value, reportStatus.value, page.value),
  ),
  queryFn: () =>
    fetchAdminReports({
      realm,
      lang: apiLang.value,
      status: reportStatus.value,
      page: page.value,
    }),
  enabled: computed(
    () => Boolean(user.value) && isAdmin.value && activeTab.value === 'reports',
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})

const builds = computed(() => buildsQuery.data.value?.items ?? [])
const guides = computed(() => guidesQuery.data.value?.items ?? [])
const myBuilds = computed(() => myBuildsQuery.data.value?.items ?? [])
const myGuides = computed(() => myGuidesQuery.data.value?.items ?? [])
const reports = computed(() => reportsQuery.data.value?.items ?? [])

const mineData = computed(() =>
  mineType.value === 'builds' ? myBuildsQuery.data.value : myGuidesQuery.data.value,
)
const minePending = computed(() =>
  mineType.value === 'builds' ? myBuildsQuery.isPending.value : myGuidesQuery.isPending.value,
)
const mineError = computed(() =>
  mineType.value === 'builds' ? myBuildsQuery.isError.value : myGuidesQuery.isError.value,
)

function refetchMine() {
  if (mineType.value === 'builds') {
    void myBuildsQuery.refetch()
  } else {
    void myGuidesQuery.refetch()
  }
}

watch(
  () => buildsQuery.data.value,
  (value) => {
    if (activeTab.value === 'builds' && value && page.value > value.totalPages) {
      setPage(value.totalPages)
    }
  },
)

watch(
  () => guidesQuery.data.value,
  (value) => {
    if (activeTab.value === 'guides' && value && page.value > value.totalPages) {
      setPage(value.totalPages)
    }
  },
)

watch(mineData, (value) => {
  if (activeTab.value === 'mine' && value && page.value > value.totalPages) {
    setPage(value.totalPages)
  }
})

watch(
  () => reportsQuery.data.value,
  (value) => {
    if (activeTab.value === 'reports' && value && page.value > value.totalPages) {
      setPage(value.totalPages)
    }
  },
)

const deletingKey = ref<string | null>(null)

async function removeMyBuild(build: CommunityBuildDto) {
  if (deletingKey.value) return
  deletingKey.value = `build:${build.id}`
  try {
    await deleteCommunityBuild(build.id)
    toast.add({ title: t('community.editor.toast.buildDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({
      title: communityErrorMessage(error, (key) => t(key)),
      color: 'error',
    })
  } finally {
    deletingKey.value = null
  }
}

async function removeMyGuide(guide: CommunityGuideDto) {
  if (deletingKey.value) return
  deletingKey.value = `guide:${guide.id}`
  try {
    await deleteCommunityGuide(guide.id)
    toast.add({ title: t('community.editor.toast.guideDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({
      title: communityErrorMessage(error, (key) => t(key)),
      color: 'error',
    })
  } finally {
    deletingKey.value = null
  }
}

const actingReportId = ref<string | null>(null)

async function handleReportAction(
  report: CommunityReportDto,
  action: 'dismiss' | 'hide' | 'delete',
) {
  if (actingReportId.value) return
  actingReportId.value = report.id
  try {
    await adminReportAction(report.id, action, { lang: apiLang.value })
    toast.add({
      title: t(`community.admin.actionSuccess.${action}`),
      color: 'success',
    })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({
      title: communityErrorMessage(error, (key) => t(key)),
      color: 'error',
    })
  } finally {
    actingReportId.value = null
  }
}
</script>

<template>
  <div class="space-y-8" data-testid="community-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('community.title') }}
        </h1>
        <p class="mt-1 text-sm text-muted">{{ t('community.subtitle') }}</p>
      </div>
      <div v-if="user" class="flex flex-wrap items-center gap-2">
        <UButton
          :to="{ name: 'community-build-new' }"
          size="sm"
          icon="i-lucide-plus"
          data-testid="community-new-build"
        >
          {{ t('community.newBuild') }}
        </UButton>
        <UButton
          :to="{ name: 'community-guide-new' }"
          size="sm"
          variant="outline"
          color="neutral"
          icon="i-lucide-pen-line"
          data-testid="community-new-guide"
        >
          {{ t('community.newGuide') }}
        </UButton>
      </div>
    </div>

    <div v-if="sessionPending" class="space-y-4" data-testid="community-loading">
      <div class="h-9 w-64 animate-pulse rounded-lg bg-elevated/60" />
      <div class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="space-y-4 rounded-2xl border border-info/30 bg-info/5 p-6 text-center sm:p-8"
      data-testid="community-guest-gate"
    >
      <span class="mx-auto flex size-12 items-center justify-center rounded-2xl bg-info/15 text-info">
        <UIcon name="i-lucide-users" class="size-6" />
      </span>
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('community.guestTitle') }}</h2>
        <p class="mx-auto mt-1 max-w-xl text-sm text-muted">
          {{ t('community.guestDescription') }}
        </p>
      </div>
      <div class="flex flex-wrap justify-center gap-2">
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          icon="i-lucide-log-in"
          data-testid="community-login-link"
        >
          {{ t('community.login') }}
        </UButton>
        <UButton
          :to="{ name: 'register', query: { redirect: route.fullPath } }"
          variant="outline"
          color="neutral"
          data-testid="community-register-link"
        >
          {{ t('community.register') }}
        </UButton>
      </div>
    </div>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
        <div class="flex flex-wrap items-center gap-1" role="tablist">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeTab === tab.key"
            class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
            :class="
              activeTab === tab.key
                ? 'bg-primary/15 text-primary'
                : 'text-muted hover:bg-elevated hover:text-highlighted'
            "
            :data-testid="`community-tab-${tab.key}`"
            @click="setTab(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <div v-if="activeTab === 'builds'" class="space-y-4" data-testid="community-builds-tab">
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <UInput
            v-model="searchInput"
            icon="i-lucide-search"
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

        <div
          v-if="buildsQuery.isPending.value"
          class="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          data-testid="community-builds-loading"
        >
          <div v-for="n in 3" :key="n" class="h-48 animate-pulse rounded-2xl bg-elevated/60" />
        </div>
        <div
          v-else-if="buildsQuery.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
          data-testid="community-builds-error"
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
        <div
          v-else
          class="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          data-testid="community-builds-list"
        >
          <RouterLink
            v-for="build in builds"
            :key="build.id"
            :to="{ name: 'community-build-detail', params: { id: build.id } }"
            class="group flex flex-col rounded-2xl border border-default bg-elevated/20 p-4 transition hover:border-primary/50"
            :data-testid="`community-build-card-${build.id}`"
          >
            <div class="flex items-start gap-3">
              <CatalogImage
                :src="build.targetImageUrl"
                :alt="build.targetName"
                class="size-14 shrink-0"
                icon="i-lucide-shield"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted">
                  {{ build.targetCategoryName }} · {{ build.targetName }}
                </p>
                <h3 class="line-clamp-2 font-semibold text-highlighted group-hover:text-primary">
                  {{ build.title }}
                </h3>
              </div>
            </div>
            <p
              v-if="build.description"
              class="mt-3 line-clamp-2 whitespace-pre-line text-sm text-toned"
            >
              {{ build.description }}
            </p>
            <p class="mt-2 text-xs text-muted">
              {{ t('community.card.by', { name: build.author.name }) }} ·
              {{ formatCommunityDate(build.updatedAt, locale) }}
            </p>
            <div class="mt-auto flex flex-wrap gap-1.5 pt-3 text-[11px] text-muted">
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.mods', { count: build.summary.modCount }) }}
              </span>
              <span
                v-if="build.summary.arcaneCount > 0"
                class="rounded-md bg-elevated px-1.5 py-0.5"
              >
                {{ t('community.card.arcanes', { count: build.summary.arcaneCount }) }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{
                  t('community.card.capacity', {
                    used: build.summary.capacityUsed,
                    max: build.summary.capacityMax,
                  })
                }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.forma', { count: build.summary.formaCount }) }}
              </span>
            </div>
          </RouterLink>
        </div>

        <DatabasePagination
          v-if="buildsQuery.data.value"
          :page="buildsQuery.data.value.page"
          :total-pages="buildsQuery.data.value.totalPages"
          @update:page="setPage"
        />
      </div>

      <div v-else-if="activeTab === 'guides'" class="space-y-4" data-testid="community-guides-tab">
        <UInput
          v-model="searchInput"
          icon="i-lucide-search"
          :placeholder="t('community.guideSearchPlaceholder')"
          class="w-full lg:max-w-sm"
          autocomplete="off"
          data-testid="community-search"
        />

        <div v-if="guidesQuery.isPending.value" class="space-y-3" data-testid="community-guides-loading">
          <div v-for="n in 3" :key="n" class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
        </div>
        <div
          v-else-if="guidesQuery.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
          data-testid="community-guides-error"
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
          <RouterLink
            v-for="guide in guides"
            :key="guide.id"
            :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
            class="group block rounded-2xl border border-default bg-elevated/20 p-4 transition hover:border-primary/50"
            :data-testid="`community-guide-card-${guide.id}`"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t(`community.targetKinds.${guide.target.kind}`) }}
              </span>
              <span>{{ guide.target.name }}</span>
            </div>
            <h3 class="mt-1.5 font-semibold text-highlighted group-hover:text-primary">
              {{ guide.title }}
            </h3>
            <p class="mt-2 line-clamp-3 whitespace-pre-line text-sm text-toned">
              {{ guide.body }}
            </p>
            <p class="mt-2 text-xs text-muted">
              {{ t('community.card.by', { name: guide.author.name }) }} ·
              {{ formatCommunityDate(guide.updatedAt, locale) }}
            </p>
          </RouterLink>
        </div>

        <DatabasePagination
          v-if="guidesQuery.data.value"
          :page="guidesQuery.data.value.page"
          :total-pages="guidesQuery.data.value.totalPages"
          @update:page="setPage"
        />
      </div>

      <div v-else-if="activeTab === 'mine'" class="space-y-4" data-testid="community-mine-tab">
        <div class="flex flex-wrap items-center gap-1.5" role="group">
          <UButton
            size="sm"
            :variant="mineType === 'builds' ? 'solid' : 'outline'"
            :color="mineType === 'builds' ? 'primary' : 'neutral'"
            :aria-pressed="mineType === 'builds'"
            data-testid="community-mine-builds"
            @click="setMineType('builds')"
          >
            {{ t('community.mine.builds') }}
          </UButton>
          <UButton
            size="sm"
            :variant="mineType === 'guides' ? 'solid' : 'outline'"
            :color="mineType === 'guides' ? 'primary' : 'neutral'"
            :aria-pressed="mineType === 'guides'"
            data-testid="community-mine-guides"
            @click="setMineType('guides')"
          >
            {{ t('community.mine.guides') }}
          </UButton>
        </div>

        <div v-if="minePending" class="space-y-3" data-testid="community-mine-loading">
          <div v-for="n in 2" :key="n" class="h-24 animate-pulse rounded-2xl bg-elevated/60" />
        </div>
        <div
          v-else-if="mineError"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
          data-testid="community-mine-error"
        >
          <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
          <UButton size="xs" variant="outline" color="neutral" @click="refetchMine()">
            {{ t('common.retry') }}
          </UButton>
        </div>
        <template v-else-if="mineType === 'builds'">
          <p
            v-if="myBuilds.length === 0"
            class="rounded-2xl border border-dashed border-default p-6 text-center text-sm text-muted"
            data-testid="community-mine-empty"
          >
            {{ t('community.empty.myBuilds') }}
          </p>
          <div v-else class="space-y-3" data-testid="community-mine-builds-list">
            <div
              v-for="build in myBuilds"
              :key="build.id"
              class="rounded-2xl border border-default bg-elevated/20 p-4"
              :data-testid="`my-build-card-${build.id}`"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      :color="statusColor(build.status)"
                      variant="soft"
                      size="sm"
                      :data-testid="`my-build-status-${build.id}`"
                    >
                      {{ statusLabel(build.status) }}
                    </UBadge>
                    <span class="text-xs text-muted">
                      {{ build.targetCategoryName }} · {{ build.targetName }}
                    </span>
                  </div>
                  <RouterLink
                    :to="{ name: 'community-build-detail', params: { id: build.id } }"
                    class="mt-1 block font-semibold text-highlighted hover:text-primary"
                  >
                    {{ build.title }}
                  </RouterLink>
                  <p class="mt-1 text-xs text-muted">
                    {{ formatCommunityDate(build.updatedAt, locale) }} ·
                    {{ t('community.card.mods', { count: build.summary.modCount }) }} ·
                    {{
                      t('community.card.capacity', {
                        used: build.summary.capacityUsed,
                        max: build.summary.capacityMax,
                      })
                    }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    v-if="build.status !== 'hidden'"
                    :to="{ name: 'community-build-edit', params: { id: build.id } }"
                    size="xs"
                    variant="outline"
                    color="neutral"
                    icon="i-lucide-pencil"
                    :data-testid="`my-build-edit-${build.id}`"
                  >
                    {{ t('community.card.edit') }}
                  </UButton>
                  <UButton
                    v-else
                    size="xs"
                    variant="outline"
                    color="neutral"
                    icon="i-lucide-pencil"
                    disabled
                    :data-testid="`my-build-edit-${build.id}`"
                  >
                    {{ t('community.card.edit') }}
                  </UButton>
                  <UButton
                    size="xs"
                    variant="outline"
                    color="error"
                    icon="i-lucide-trash-2"
                    :loading="deletingKey === `build:${build.id}`"
                    :data-testid="`my-build-delete-${build.id}`"
                    @click="removeMyBuild(build)"
                  >
                    {{ t('community.card.delete') }}
                  </UButton>
                  <UButton
                    :to="{ name: 'community-build-detail', params: { id: build.id } }"
                    size="xs"
                    variant="soft"
                    :data-testid="`my-build-view-${build.id}`"
                  >
                    {{ t('community.card.view') }}
                  </UButton>
                </div>
              </div>
              <p v-if="build.status === 'hidden'" class="mt-2 text-xs text-warning">
                {{ t('community.mine.hiddenNote') }}
              </p>
            </div>
          </div>
        </template>
        <template v-else>
          <p
            v-if="myGuides.length === 0"
            class="rounded-2xl border border-dashed border-default p-6 text-center text-sm text-muted"
            data-testid="community-mine-empty"
          >
            {{ t('community.empty.myGuides') }}
          </p>
          <div v-else class="space-y-3" data-testid="community-mine-guides-list">
            <div
              v-for="guide in myGuides"
              :key="guide.id"
              class="rounded-2xl border border-default bg-elevated/20 p-4"
              :data-testid="`my-guide-card-${guide.id}`"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      :color="statusColor(guide.status)"
                      variant="soft"
                      size="sm"
                      :data-testid="`my-guide-status-${guide.id}`"
                    >
                      {{ statusLabel(guide.status) }}
                    </UBadge>
                    <span class="text-xs text-muted">
                      {{ t(`community.targetKinds.${guide.target.kind}`) }} · {{ guide.target.name }}
                    </span>
                  </div>
                  <RouterLink
                    :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
                    class="mt-1 block font-semibold text-highlighted hover:text-primary"
                  >
                    {{ guide.title }}
                  </RouterLink>
                  <p class="mt-1 text-xs text-muted">
                    {{ formatCommunityDate(guide.updatedAt, locale) }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    v-if="guide.status !== 'hidden'"
                    :to="{ name: 'community-guide-edit', params: { id: guide.id } }"
                    size="xs"
                    variant="outline"
                    color="neutral"
                    icon="i-lucide-pencil"
                    :data-testid="`my-guide-edit-${guide.id}`"
                  >
                    {{ t('community.card.edit') }}
                  </UButton>
                  <UButton
                    v-else
                    size="xs"
                    variant="outline"
                    color="neutral"
                    icon="i-lucide-pencil"
                    disabled
                    :data-testid="`my-guide-edit-${guide.id}`"
                  >
                    {{ t('community.card.edit') }}
                  </UButton>
                  <UButton
                    size="xs"
                    variant="outline"
                    color="error"
                    icon="i-lucide-trash-2"
                    :loading="deletingKey === `guide:${guide.id}`"
                    :data-testid="`my-guide-delete-${guide.id}`"
                    @click="removeMyGuide(guide)"
                  >
                    {{ t('community.card.delete') }}
                  </UButton>
                  <UButton
                    :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
                    size="xs"
                    variant="soft"
                    :data-testid="`my-guide-view-${guide.id}`"
                  >
                    {{ t('community.card.view') }}
                  </UButton>
                </div>
              </div>
              <p v-if="guide.status === 'hidden'" class="mt-2 text-xs text-warning">
                {{ t('community.mine.hiddenNote') }}
              </p>
            </div>
          </div>
        </template>

        <DatabasePagination
          v-if="mineData"
          :page="mineData.page"
          :total-pages="mineData.totalPages"
          @update:page="setPage"
        />
      </div>

      <div v-else class="space-y-4" data-testid="community-reports-tab">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-highlighted">{{ t('community.admin.title') }}</h2>
            <p class="mt-0.5 text-sm text-muted">{{ t('community.admin.subtitle') }}</p>
          </div>
          <div class="flex items-center gap-2">
            <label for="community-report-status" class="text-xs text-muted">
              {{ t('community.admin.filterLabel') }}
            </label>
            <select
              id="community-report-status"
              :value="reportStatus"
              class="rounded-lg border border-default bg-default px-2.5 py-1.5 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              data-testid="community-report-status-filter"
              @change="onReportStatusChange"
            >
              <option v-for="option in reportStatuses" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
        </div>

        <div v-if="reportsQuery.isPending.value" class="space-y-3" data-testid="community-reports-loading">
          <div v-for="n in 2" :key="n" class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
        </div>
        <div
          v-else-if="reportsQuery.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error/5 p-4"
          data-testid="community-reports-error"
        >
          <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
          <UButton size="xs" variant="outline" color="neutral" @click="reportsQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>
        <p
          v-else-if="reports.length === 0"
          class="rounded-2xl border border-dashed border-default p-6 text-center text-sm text-muted"
          data-testid="community-reports-empty"
        >
          {{ t('community.empty.reports') }}
        </p>
        <div v-else class="space-y-3" data-testid="community-reports-list">
          <div
            v-for="report in reports"
            :key="report.id"
            class="space-y-3 rounded-2xl border border-default bg-elevated/20 p-4"
            :data-testid="`admin-report-card-${report.id}`"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 text-sm">
                <UBadge
                  :color="statusColor(report.status)"
                  variant="soft"
                  size="sm"
                  :data-testid="`admin-report-status-${report.id}`"
                >
                  {{ statusLabel(report.status) }}
                </UBadge>
                <span class="text-muted">
                  {{ t('community.admin.reporter') }}:
                  <span class="font-medium text-highlighted">{{ report.reporter.name }}</span>
                </span>
              </div>
              <span class="text-xs text-muted">
                {{ t('community.admin.reportedAt') }}:
                {{ formatCommunityDate(report.createdAt, locale) }}
              </span>
            </div>

            <div class="grid gap-3 md:grid-cols-2">
              <div class="space-y-1 rounded-xl border border-default bg-default/60 p-3">
                <p class="text-xs text-muted">
                  {{ t('community.admin.target') }} ·
                  {{ t(`community.admin.targetKinds.${report.targetType}`) }}
                </p>
                <template v-if="report.target">
                  <RouterLink
                    v-if="report.targetType === 'build'"
                    :to="{ name: 'community-build-detail', params: { id: report.target.id } }"
                    class="block font-medium text-highlighted hover:text-primary"
                    :data-testid="`admin-report-target-${report.id}`"
                  >
                    {{ report.target.title }}
                  </RouterLink>
                  <RouterLink
                    v-else-if="report.targetType === 'guide'"
                    :to="{ name: 'community-guide-detail', params: { id: report.target.id } }"
                    class="block font-medium text-highlighted hover:text-primary"
                    :data-testid="`admin-report-target-${report.id}`"
                  >
                    {{ report.target.title }}
                  </RouterLink>
                  <p
                    v-else
                    class="font-medium text-highlighted"
                    :data-testid="`admin-report-target-${report.id}`"
                  >
                    {{ report.target.title }}
                  </p>
                  <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span v-if="report.target.authorName">
                      {{ t('community.admin.targetAuthor', { name: report.target.authorName }) }}
                    </span>
                    <span v-if="report.target.targetLabel">
                      {{ t('community.admin.targetLabel', { name: report.target.targetLabel }) }}
                    </span>
                    <span>{{ statusLabel(report.target.status) }}</span>
                  </div>
                  <p
                    v-if="report.target.body"
                    class="line-clamp-3 whitespace-pre-line pt-1 text-sm text-toned"
                  >
                    {{ report.target.body }}
                  </p>
                </template>
                <p
                  v-else
                  class="text-sm text-muted"
                  :data-testid="`admin-report-target-${report.id}`"
                >
                  {{ t('community.admin.targetDeleted') }}
                </p>
              </div>

              <div class="space-y-1 rounded-xl border border-default bg-default/60 p-3">
                <p class="text-xs text-muted">{{ t('community.admin.reason') }}</p>
                <p class="text-sm font-medium text-highlighted">
                  {{ t(`community.report.reasons.${report.reason}`) }}
                </p>
                <p class="pt-2 text-xs text-muted">{{ t('community.admin.details') }}</p>
                <p class="whitespace-pre-line text-sm text-toned">
                  {{ report.details || t('community.admin.noDetails') }}
                </p>
              </div>
            </div>

            <div v-if="report.status === 'open'" class="flex flex-wrap items-center gap-2">
              <UButton
                size="xs"
                variant="outline"
                color="neutral"
                icon="i-lucide-x"
                :loading="actingReportId === report.id"
                :data-testid="`admin-report-dismiss-${report.id}`"
                @click="handleReportAction(report, 'dismiss')"
              >
                {{ t('community.admin.actions.dismiss') }}
              </UButton>
              <UButton
                size="xs"
                variant="outline"
                color="warning"
                icon="i-lucide-eye-off"
                :loading="actingReportId === report.id"
                :data-testid="`admin-report-hide-${report.id}`"
                @click="handleReportAction(report, 'hide')"
              >
                {{ t('community.admin.actions.hide') }}
              </UButton>
              <UButton
                size="xs"
                variant="outline"
                color="error"
                icon="i-lucide-trash-2"
                :loading="actingReportId === report.id"
                :data-testid="`admin-report-delete-${report.id}`"
                @click="handleReportAction(report, 'delete')"
              >
                {{ t('community.admin.actions.delete') }}
              </UButton>
            </div>
            <p v-else-if="report.resolvedAt" class="text-xs text-muted">
              {{ t('community.admin.resolvedAt') }}:
              {{ formatCommunityDate(report.resolvedAt, locale) }}
            </p>
          </div>
        </div>

        <DatabasePagination
          v-if="reportsQuery.data.value"
          :page="reportsQuery.data.value.page"
          :total-pages="reportsQuery.data.value.totalPages"
          @update:page="setPage"
        />
      </div>
    </template>
  </div>
</template>
