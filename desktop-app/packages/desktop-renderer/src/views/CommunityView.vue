<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createCommunityComment,
  deleteCommunityBuild,
  deleteCommunityComment,
  deleteCommunityGuide,
  fetchCommunityBuild,
  fetchCommunityBuilds,
  fetchCommunityComments,
  fetchCommunityGuide,
  fetchCommunityGuides,
  fetchMyCommunityBuilds,
  fetchMyCommunityGuides,
  getCommunityErrorInfo,
  likeCommunityTarget,
  type CommunityBuildDto,
  type CommunityBuildStatus,
  type CommunityCommentDto,
  type CommunityGuideDto,
  type CommunityReviewStatus,
} from '@/api/community'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import CommunityBuildEditor from './community/CommunityBuildEditor.vue'
import CommunityGuideEditor from './community/CommunityGuideEditor.vue'

type CommunityTab = 'builds' | 'guides' | 'mine'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()

const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const realm = computed(() => preferences.realm)

const tab = computed<CommunityTab>(() => {
  const value = route.query.tab
  return value === 'guides' || value === 'mine' ? value : 'builds'
})
function setTab(next: CommunityTab) {
  void router.replace({ path: '/community', query: next === 'builds' ? {} : { tab: next } })
}

const q = ref('')
const appliedQ = ref('')
const sort = ref<'hot' | 'new'>('hot')
const page = ref(1)
const mineType = ref<'builds' | 'guides'>('builds')
let searchTimer: number | undefined
function onSearchInput() {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = q.value.trim()
    page.value = 1
  }, 350)
}

const buildsQuery = useQuery({
  queryKey: computed(() => [
    'community-builds',
    realm.value,
    lang.value,
    appliedQ.value,
    sort.value,
    page.value,
  ]),
  queryFn: () =>
    fetchCommunityBuilds({
      realm: realm.value,
      lang: lang.value,
      q: appliedQ.value || undefined,
      sort: sort.value,
      page: page.value,
    }),
  enabled: computed(() => tab.value === 'builds'),
})
const guidesQuery = useQuery({
  queryKey: computed(() => [
    'community-guides',
    realm.value,
    lang.value,
    appliedQ.value,
    sort.value,
    page.value,
  ]),
  queryFn: () =>
    fetchCommunityGuides({
      realm: realm.value,
      lang: lang.value,
      q: appliedQ.value || undefined,
      sort: sort.value,
      page: page.value,
    }),
  enabled: computed(() => tab.value === 'guides'),
})
const myBuildsQuery = useQuery({
  queryKey: computed(() => [
    'community-my-builds',
    realm.value,
    lang.value,
    page.value,
    session.user?.id,
  ]),
  queryFn: () => fetchMyCommunityBuilds({ realm: realm.value, lang: lang.value, page: page.value }),
  enabled: computed(() => tab.value === 'mine' && session.signedIn),
})
const myGuidesQuery = useQuery({
  queryKey: computed(() => [
    'community-my-guides',
    realm.value,
    lang.value,
    page.value,
    session.user?.id,
  ]),
  queryFn: () => fetchMyCommunityGuides({ realm: realm.value, lang: lang.value, page: page.value }),
  enabled: computed(() => tab.value === 'mine' && session.signedIn),
})

const listLoading = computed(() =>
  tab.value === 'builds'
    ? buildsQuery.isPending.value
    : tab.value === 'guides'
      ? guidesQuery.isPending.value
      : mineType.value === 'builds'
        ? myBuildsQuery.isPending.value
        : myGuidesQuery.isPending.value,
)
const listError = computed(() => {
  if (tab.value === 'builds' && buildsQuery.isError.value)
    return getCommunityErrorInfo(buildsQuery.error.value).message
  if (tab.value === 'guides' && guidesQuery.isError.value)
    return getCommunityErrorInfo(guidesQuery.error.value).message
  if (tab.value === 'mine' && mineType.value === 'builds' && myBuildsQuery.isError.value)
    return getCommunityErrorInfo(myBuildsQuery.error.value).message
  if (tab.value === 'mine' && mineType.value === 'guides' && myGuidesQuery.isError.value)
    return getCommunityErrorInfo(myGuidesQuery.error.value).message
  return ''
})

const builds = computed<CommunityBuildDto[]>(() =>
  tab.value === 'builds'
    ? (buildsQuery.data.value?.items ?? [])
    : tab.value === 'mine' && mineType.value === 'builds'
      ? (myBuildsQuery.data.value?.items ?? [])
      : [],
)
const guides = computed<CommunityGuideDto[]>(() =>
  tab.value === 'guides'
    ? (guidesQuery.data.value?.items ?? [])
    : tab.value === 'mine' && mineType.value === 'guides'
      ? (myGuidesQuery.data.value?.items ?? [])
      : [],
)
const totalPages = computed(() =>
  tab.value === 'builds'
    ? (buildsQuery.data.value?.totalPages ?? 1)
    : tab.value === 'guides'
      ? (guidesQuery.data.value?.totalPages ?? 1)
      : mineType.value === 'builds'
        ? (myBuildsQuery.data.value?.totalPages ?? 1)
        : (myGuidesQuery.data.value?.totalPages ?? 1),
)
const total = computed(() =>
  tab.value === 'builds'
    ? (buildsQuery.data.value?.total ?? 0)
    : tab.value === 'guides'
      ? (guidesQuery.data.value?.total ?? 0)
      : mineType.value === 'builds'
        ? (myBuildsQuery.data.value?.total ?? 0)
        : (myGuidesQuery.data.value?.total ?? 0),
)

function refreshCurrent() {
  if (tab.value === 'builds') void buildsQuery.refetch()
  else if (tab.value === 'guides') void guidesQuery.refetch()
  else if (mineType.value === 'builds') void myBuildsQuery.refetch()
  else void myGuidesQuery.refetch()
}

// ---------- Editors ----------
const buildEditorOpen = ref(false)
const guideEditorOpen = ref(false)
const editingBuild = ref<CommunityBuildDto | null>(null)
const editingGuide = ref<CommunityGuideDto | null>(null)

function openCreateBuild() {
  if (!session.signedIn) {
    toast.add({ color: 'warning', title: t('community.loginHint') })
    return
  }
  editingBuild.value = null
  buildEditorOpen.value = true
}
function openCreateGuide() {
  if (!session.signedIn) {
    toast.add({ color: 'warning', title: t('community.loginHint') })
    return
  }
  editingGuide.value = null
  guideEditorOpen.value = true
}

function onBuildSaved(build: CommunityBuildDto) {
  toast.add({ color: 'success', title: t('community.saved') })
  void queryClient.invalidateQueries({ queryKey: ['community-builds'] })
  void queryClient.invalidateQueries({ queryKey: ['community-my-builds'] })
  openDetail('build', build.id)
}
function onGuideSaved(guide: CommunityGuideDto) {
  toast.add({ color: 'success', title: t('community.saved') })
  void queryClient.invalidateQueries({ queryKey: ['community-guides'] })
  void queryClient.invalidateQueries({ queryKey: ['community-my-guides'] })
  openDetail('guide', guide.id)
}

// ---------- Detail ----------
const detailKind = ref<'build' | 'guide' | null>(null)
const detailId = ref<string | null>(null)
const detailOpen = computed({
  get: () => Boolean(detailKind.value && detailId.value),
  set: (open) => {
    if (!open) {
      detailKind.value = null
      detailId.value = null
    }
  },
})

function openDetail(kind: 'build' | 'guide', id: string) {
  detailKind.value = kind
  detailId.value = id
  commentBody.value = ''
  commentError.value = ''
}

const buildDetailQuery = useQuery({
  queryKey: computed(() => [
    'community-build-detail',
    realm.value,
    lang.value,
    detailId.value,
    session.user?.id,
  ]),
  queryFn: () => fetchCommunityBuild(detailId.value!, { realm: realm.value, lang: lang.value }),
  enabled: computed(() => detailKind.value === 'build' && Boolean(detailId.value)),
})
const guideDetailQuery = useQuery({
  queryKey: computed(() => [
    'community-guide-detail',
    realm.value,
    lang.value,
    detailId.value,
    session.user?.id,
  ]),
  queryFn: () => fetchCommunityGuide(detailId.value!, { realm: realm.value, lang: lang.value }),
  enabled: computed(() => detailKind.value === 'guide' && Boolean(detailId.value)),
})
const buildDetail = computed(() => buildDetailQuery.data.value ?? null)
const guideDetail = computed(() => guideDetailQuery.data.value ?? null)
const detailLoading = computed(() =>
  detailKind.value === 'build'
    ? buildDetailQuery.isPending.value
    : guideDetailQuery.isPending.value,
)
const detailError = computed(() => {
  if (detailKind.value === 'build' && buildDetailQuery.isError.value)
    return getCommunityErrorInfo(buildDetailQuery.error.value).message
  if (detailKind.value === 'guide' && guideDetailQuery.isError.value)
    return getCommunityErrorInfo(guideDetailQuery.error.value).message
  return ''
})

const commentsQuery = useQuery({
  queryKey: computed(() => [
    'community-comments',
    realm.value,
    lang.value,
    detailKind.value,
    detailId.value,
    session.user?.id,
  ]),
  queryFn: () =>
    fetchCommunityComments({
      realm: realm.value,
      lang: lang.value,
      targetKind: detailKind.value!,
      targetId: detailId.value!,
      page: 1,
    }),
  enabled: computed(() => Boolean(detailKind.value && detailId.value)),
})
const comments = computed<CommunityCommentDto[]>(() => commentsQuery.data.value?.items ?? [])
const commentBody = ref('')
const commentError = ref('')
const commentSending = ref(false)

function statusLabel(status: CommunityBuildStatus | CommunityReviewStatus): string {
  if (status === 'draft') return t('community.draft')
  if (status === 'approved') return t('community.published')
  if (status === 'pending') return t('community.pending')
  if (status === 'rejected') return t('community.rejected')
  return t('community.hidden')
}
function statusColor(
  status: CommunityBuildStatus | CommunityReviewStatus,
): 'success' | 'warning' | 'error' | 'neutral' {
  if (status === 'approved') return 'success'
  if (status === 'pending') return 'warning'
  if (status === 'rejected') return 'error'
  return 'neutral'
}

async function toggleLike() {
  if (!session.signedIn) {
    toast.add({ color: 'warning', title: t('community.likeLogin') })
    return
  }
  const target =
    detailKind.value === 'build'
      ? buildDetail.value
      : detailKind.value === 'guide'
        ? guideDetail.value
        : null
  if (!target) return
  try {
    await likeCommunityTarget(
      {
        realm: realm.value,
        targetType: detailKind.value!,
        targetId: target.id,
        liked: !target.likedByMe,
      },
      { lang: lang.value },
    )
    await queryClient.invalidateQueries({ queryKey: ['community-build-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['community-guide-detail'] })
    await queryClient.invalidateQueries({ queryKey: ['community-builds'] })
    await queryClient.invalidateQueries({ queryKey: ['community-guides'] })
  } catch (error) {
    toast.add({ color: 'error', title: getCommunityErrorInfo(error).message })
  }
}

async function removeDetail() {
  if (detailKind.value === 'build' && detailId.value) {
    if (!window.confirm(t('community.deleteConfirm'))) return
    try {
      await deleteCommunityBuild(detailId.value)
      detailOpen.value = false
      toast.add({ color: 'success', title: t('community.deleted') })
      await queryClient.invalidateQueries({ queryKey: ['community-builds'] })
      await queryClient.invalidateQueries({ queryKey: ['community-my-builds'] })
    } catch (error) {
      toast.add({ color: 'error', title: getCommunityErrorInfo(error).message })
    }
  } else if (detailKind.value === 'guide' && detailId.value) {
    if (!window.confirm(t('community.deleteConfirm'))) return
    try {
      await deleteCommunityGuide(detailId.value)
      detailOpen.value = false
      toast.add({ color: 'success', title: t('community.deleted') })
      await queryClient.invalidateQueries({ queryKey: ['community-guides'] })
      await queryClient.invalidateQueries({ queryKey: ['community-my-guides'] })
    } catch (error) {
      toast.add({ color: 'error', title: getCommunityErrorInfo(error).message })
    }
  }
}

function editDetail() {
  if (detailKind.value === 'build' && buildDetail.value) {
    editingBuild.value = buildDetail.value
    buildEditorOpen.value = true
    detailOpen.value = false
  } else if (detailKind.value === 'guide' && guideDetail.value) {
    editingGuide.value = guideDetail.value
    guideEditorOpen.value = true
    detailOpen.value = false
  }
}

async function sendComment() {
  if (!session.signedIn) {
    toast.add({ color: 'warning', title: t('common.goLogin') })
    return
  }
  if (!commentBody.value.trim() || !detailKind.value || !detailId.value) return
  commentSending.value = true
  commentError.value = ''
  try {
    await createCommunityComment(
      {
        realm: realm.value,
        targetKind: detailKind.value,
        targetId: detailId.value,
        body: commentBody.value.trim(),
      },
      { lang: lang.value },
    )
    commentBody.value = ''
    await queryClient.invalidateQueries({ queryKey: ['community-comments'] })
    toast.add({ color: 'success', title: t('community.commentSent') })
  } catch (error) {
    commentError.value = getCommunityErrorInfo(error).message
  } finally {
    commentSending.value = false
  }
}

async function removeComment(comment: CommunityCommentDto) {
  try {
    await deleteCommunityComment(comment.id)
    await queryClient.invalidateQueries({ queryKey: ['community-comments'] })
  } catch (error) {
    toast.add({ color: 'error', title: getCommunityErrorInfo(error).message })
  }
}

function openLink(url: string) {
  if (/^https?:\/\//i.test(url)) void window.wfnexus?.app.openExternal(url)
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('community.title')" :subtitle="t('community.subtitle')">
      <UButton size="sm" icon="i-tabler-plus" @click="openCreateBuild">
        {{ t('community.createBuild') }}
      </UButton>
      <UButton
        size="sm"
        color="neutral"
        variant="subtle"
        icon="i-tabler-plus"
        @click="openCreateGuide">
        {{ t('community.createGuide') }}
      </UButton>
    </PageHeader>

    <div class="mb-3 flex shrink-0 items-center gap-1 border-b border-default pb-2">
      <button
        v-for="item in [
          { key: 'builds', label: 'community.tabBuilds', icon: 'i-tabler-hammer' },
          { key: 'guides', label: 'community.tabGuides', icon: 'i-tabler-book' },
          { key: 'mine', label: 'community.tabMine', icon: 'i-tabler-user' },
        ]"
        :key="item.key"
        type="button"
        class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
        :class="
          tab === item.key
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        @click="
          setTab(item.key as CommunityTab);
          page = 1
        ">
        <UIcon :name="item.icon" class="size-4" />
        {{ t(item.label) }}
      </button>
    </div>

    <div v-if="tab !== 'mine'" class="mb-2 flex shrink-0 items-center gap-2">
      <UInput
        v-model="q"
        icon="i-tabler-search"
        size="sm"
        class="w-72"
        :placeholder="tab === 'builds' ? t('community.searchBuilds') : t('community.searchGuides')"
        @input="onSearchInput" />
      <div class="flex items-center gap-1">
        <button
          v-for="option in [
            { value: 'hot', label: 'community.sortHot' },
            { value: 'new', label: 'community.sortNew' },
          ]"
          :key="option.value"
          type="button"
          class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
          :class="
            sort === option.value
              ? 'bg-primary/15 text-primary'
              : 'bg-elevated/50 text-muted hover:text-default'
          "
          @click="
            sort = option.value as 'hot' | 'new';
            page = 1
          ">
          {{ t(option.label) }}
        </button>
      </div>
      <span class="ml-auto text-[11px] text-muted">{{ t('common.total', { total }) }}</span>
    </div>
    <div v-else class="mb-2 flex shrink-0 items-center gap-2">
      <div class="flex items-center gap-1">
        <button
          v-for="option in [
            { value: 'builds', label: 'community.tabBuilds' },
            { value: 'guides', label: 'community.tabGuides' },
          ]"
          :key="option.value"
          type="button"
          class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
          :class="
            mineType === option.value
              ? 'bg-primary/15 text-primary'
              : 'bg-elevated/50 text-muted hover:text-default'
          "
          @click="
            mineType = option.value as 'builds' | 'guides';
            page = 1
          ">
          {{ t(option.label) }}
        </button>
      </div>
      <span class="ml-auto text-[11px] text-muted">{{ t('common.total', { total }) }}</span>
    </div>

    <div v-if="tab === 'mine' && !session.signedIn" class="flex flex-1 items-center justify-center">
      <EmptyState icon="i-tabler-users-group" :title="t('community.loginHint')">
        <UButton size="sm" to="/login">{{ t('common.goLogin') }}</UButton>
      </EmptyState>
    </div>
    <LoadingBlock v-else-if="listLoading" :label="t('common.loading')" />
    <ErrorBlock v-else-if="listError" :message="listError" @retry="refreshCurrent" />
    <EmptyState
      v-else-if="
        (tab === 'mine'
          ? mineType === 'builds'
            ? builds.length
            : guides.length
          : tab === 'builds'
            ? builds.length
            : guides.length) === 0
      "
      icon="i-tabler-users-group"
      :title="tab === 'mine' ? t('community.mineEmpty') : t('community.empty')" />
    <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
      <div
        v-if="tab === 'builds' || (tab === 'mine' && mineType === 'builds')"
        class="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <button
          v-for="build in builds"
          :key="build.id"
          type="button"
          class="flex flex-col gap-2 rounded-xl border border-default bg-elevated/35 p-3 text-left transition-colors hover:border-primary/35 hover:bg-elevated/70"
          @click="openDetail('build', build.id)">
          <div class="flex items-start gap-2.5">
            <div
              class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-default/60">
              <img
                v-if="build.targetImageUrl"
                :src="build.targetImageUrl"
                alt=""
                class="size-full object-contain"
                loading="lazy" />
              <UIcon v-else name="i-tabler-hammer" class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-semibold text-default">{{ build.title }}</div>
              <div class="mt-0.5 truncate text-[11px] text-muted">
                {{ build.targetName }} · {{ build.targetCategoryName }}
              </div>
              <div class="mt-1 flex items-center gap-1.5 text-[10px] text-muted">
                <span>{{ build.author.name }}</span>
                <UBadge
                  v-if="build.isOwn"
                  size="sm"
                  :color="statusColor(build.status)"
                  variant="subtle">
                  {{ statusLabel(build.status) }}
                </UBadge>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap gap-1 text-[10px] text-muted">
            <span class="rounded bg-default/60 px-1.5 py-0.5">
              {{ build.summary.modCount }} mods
            </span>
            <span class="rounded bg-default/60 px-1.5 py-0.5">
              {{ build.summary.arcaneCount }} arcane
            </span>
            <span class="rounded bg-default/60 px-1.5 py-0.5">
              {{ t('community.capacity') }} {{ build.summary.capacityUsed }}/{{
                build.summary.capacityMax
              }}
            </span>
            <span class="rounded bg-default/60 px-1.5 py-0.5">
              {{ t('community.forma') }} {{ build.summary.formaCount }}
            </span>
          </div>
          <p v-if="build.description" class="line-clamp-2 text-[11px] leading-relaxed text-muted">
            {{ build.description }}
          </p>
          <div class="mt-auto flex items-center gap-3 pt-1 text-[11px] text-muted">
            <span class="flex items-center gap-1">
              <UIcon name="i-tabler-heart" class="size-3.5" />
              {{ build.likeCount }}
            </span>
          </div>
        </button>
      </div>

      <div v-else class="grid grid-cols-2 gap-3">
        <button
          v-for="guide in guides"
          :key="guide.id"
          type="button"
          class="flex flex-col gap-2 rounded-xl border border-default bg-elevated/35 p-3 text-left transition-colors hover:border-primary/35 hover:bg-elevated/70"
          @click="openDetail('guide', guide.id)">
          <div class="flex items-center gap-2">
            <UBadge size="sm" color="primary" variant="subtle">{{ guide.target.name }}</UBadge>
            <UBadge
              v-if="guide.isOwn"
              size="sm"
              :color="statusColor(guide.status)"
              variant="subtle">
              {{ statusLabel(guide.status) }}
            </UBadge>
            <span class="ml-auto text-[10px] text-muted">{{ guide.authorName }}</span>
          </div>
          <div class="text-[13px] font-semibold text-default">{{ guide.title }}</div>
          <p class="line-clamp-3 text-[11px] leading-relaxed text-muted">{{ guide.summary }}</p>
          <div class="mt-auto flex items-center gap-3 pt-1 text-[11px] text-muted">
            <span class="flex items-center gap-1">
              <UIcon name="i-tabler-heart" class="size-3.5" />
              {{ guide.likeCount }}
            </span>
          </div>
        </button>
      </div>
      <PaginationBar
        :page="page"
        :total-pages="totalPages"
        :total="total"
        @update:page="page = $event" />
    </div>

    <CommunityBuildEditor
      v-model:open="buildEditorOpen"
      :edit-build="editingBuild"
      @saved="onBuildSaved" />
    <CommunityGuideEditor
      v-model:open="guideEditorOpen"
      :edit-guide="editingGuide"
      @saved="onGuideSaved" />

    <UModal
      v-model:open="detailOpen"
      :title="
        detailKind === 'build'
          ? (buildDetail?.title ?? t('common.detail'))
          : (guideDetail?.title ?? t('common.detail'))
      "
      :ui="{ content: 'max-w-4xl' }">
      <template #body>
        <LoadingBlock v-if="detailLoading" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="detailError"
          compact
          :message="detailError"
          @retry="
            detailKind === 'build' ? buildDetailQuery.refetch() : guideDetailQuery.refetch()
          " />
        <div v-else class="flex flex-col gap-4">
          <template v-if="detailKind === 'build' && buildDetail">
            <div class="flex items-start gap-3">
              <div
                class="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-default/60">
                <img
                  v-if="buildDetail.targetImageUrl"
                  :src="buildDetail.targetImageUrl"
                  alt=""
                  class="size-full object-contain" />
                <UIcon v-else name="i-tabler-hammer" class="size-6 text-muted" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-base font-semibold text-default">{{ buildDetail.title }}</div>
                <div class="mt-0.5 text-[11px] text-muted">
                  {{ buildDetail.targetName }} · {{ buildDetail.targetCategoryName }} ·
                  {{ buildDetail.author.name }}
                </div>
                <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <UBadge
                    v-if="buildDetail.isOwn"
                    size="sm"
                    :color="statusColor(buildDetail.status)"
                    variant="subtle">
                    {{ statusLabel(buildDetail.status) }}
                  </UBadge>
                  <UBadge size="sm" color="neutral" variant="subtle">
                    {{ t('community.capacity') }} {{ buildDetail.summary.capacityUsed }}/{{
                      buildDetail.summary.capacityMax
                    }}
                  </UBadge>
                  <UBadge size="sm" color="neutral" variant="subtle">
                    {{ t('community.forma') }} {{ buildDetail.summary.formaCount }}
                  </UBadge>
                  <UBadge
                    size="sm"
                    :color="buildDetail.validation.valid ? 'success' : 'warning'"
                    variant="subtle">
                    {{
                      buildDetail.validation.valid
                        ? 'OK'
                        : `${buildDetail.validation.errors.length} issues`
                    }}
                  </UBadge>
                </div>
              </div>
            </div>
            <p
              v-if="buildDetail.description"
              class="whitespace-pre-line text-xs leading-relaxed text-muted">
              {{ buildDetail.description }}
            </p>
            <div class="rounded-lg border border-default bg-elevated/35 p-3">
              <div class="mb-2 text-xs font-semibold text-default">
                {{ t('community.buildSlots') }}
              </div>
              <div class="grid grid-cols-2 gap-1.5 text-[11px]">
                <div
                  v-for="slot in buildDetail.loadout.slots"
                  :key="slot.slotKey"
                  class="flex items-center justify-between gap-2 rounded bg-default/50 px-2 py-1">
                  <span class="truncate font-mono text-muted">{{ slot.slotKey }}</span>
                  <span class="truncate" :class="slot.modId ? 'text-default' : 'text-muted/50'">
                    {{ slot.modId || '—' }}
                    <template v-if="slot.modId">· R{{ slot.rank }} · {{ slot.polarity }}</template>
                  </span>
                </div>
              </div>
              <ul
                v-if="buildDetail.validation.errors.length"
                class="mt-2 list-disc pl-4 text-[11px] text-amber-300">
                <li v-for="(issue, index) in buildDetail.validation.errors" :key="index">
                  {{ issue.message }}
                </li>
              </ul>
              <p
                v-if="buildDetail.reviewNote"
                class="mt-2 rounded bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-300">
                {{ buildDetail.reviewNote }}
              </p>
            </div>
          </template>

          <template v-else-if="detailKind === 'guide' && guideDetail">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge size="sm" color="primary" variant="subtle">
                {{ guideDetail.target.name }}
              </UBadge>
              <span class="text-[11px] text-muted">
                {{ guideDetail.authorName }} · {{ guideDetail.author.name }}
              </span>
              <UBadge
                v-if="guideDetail.isOwn"
                size="sm"
                :color="statusColor(guideDetail.status)"
                variant="subtle">
                {{ statusLabel(guideDetail.status) }}
              </UBadge>
            </div>
            <p class="whitespace-pre-line text-sm leading-relaxed text-default">
              {{ guideDetail.summary }}
            </p>
            <div
              v-if="guideDetail.reviewNote"
              class="rounded bg-amber-500/10 px-2.5 py-2 text-xs text-amber-300">
              {{ guideDetail.reviewNote }}
            </div>
            <UButton
              size="sm"
              icon="i-tabler-external-link"
              class="w-fit"
              @click="openLink(guideDetail.url)">
              {{ t('common.openWeb') }}
            </UButton>
          </template>

          <div class="flex flex-wrap items-center gap-2 border-t border-default pt-3">
            <UButton
              size="sm"
              :color="
                (detailKind === 'build' ? buildDetail?.likedByMe : guideDetail?.likedByMe)
                  ? 'error'
                  : 'neutral'
              "
              variant="subtle"
              icon="i-tabler-heart"
              @click="toggleLike">
              {{ t('community.likes') }}
              {{ detailKind === 'build' ? buildDetail?.likeCount : guideDetail?.likeCount }}
            </UButton>
            <template
              v-if="
                (detailKind === 'build' && buildDetail?.isOwn) ||
                (detailKind === 'guide' && guideDetail?.isOwn)
              ">
              <UButton
                v-if="
                  (detailKind === 'build' ? buildDetail?.status : guideDetail?.status) !== 'hidden'
                "
                size="sm"
                color="neutral"
                variant="subtle"
                icon="i-tabler-edit"
                @click="editDetail">
                {{ t('common.edit') }}
              </UButton>
              <UButton
                size="sm"
                color="error"
                variant="subtle"
                icon="i-tabler-trash"
                @click="removeDetail">
                {{ t('common.delete') }}
              </UButton>
            </template>
          </div>

          <div class="border-t border-default pt-3">
            <div class="mb-2 text-xs font-semibold text-default">
              {{ t('community.commentsTitle') }} ({{ comments.length }})
            </div>
            <div
              v-if="comments.length"
              class="mb-2 flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
              <div
                v-for="comment in comments"
                :key="comment.id"
                class="rounded-md bg-default/50 px-2.5 py-1.5 text-xs">
                <div class="flex items-center gap-2 text-[10px] text-muted">
                  <span class="font-medium text-default">{{ comment.author.name }}</span>
                  <span>{{ new Date(comment.createdAt).toLocaleString() }}</span>
                  <button
                    v-if="comment.isOwn"
                    type="button"
                    class="ml-auto text-error hover:underline"
                    @click="removeComment(comment)">
                    {{ t('common.delete') }}
                  </button>
                </div>
                <p class="mt-1 whitespace-pre-line leading-relaxed text-default">
                  {{ comment.body }}
                </p>
              </div>
            </div>
            <p v-else class="mb-2 text-[11px] text-muted">{{ t('community.noComments') }}</p>
            <div class="flex items-center gap-2">
              <UInput
                v-model="commentBody"
                size="sm"
                class="flex-1"
                :placeholder="
                  session.signedIn ? t('community.commentPlaceholder') : t('common.goLogin')
                "
                :disabled="!session.signedIn"
                @keyup.enter="sendComment" />
              <UButton
                size="sm"
                :loading="commentSending"
                :disabled="!session.signedIn || !commentBody.trim()"
                @click="sendComment">
                {{ t('community.sendComment') }}
              </UButton>
            </div>
            <p v-if="commentError" class="mt-1 text-[11px] text-error">{{ commentError }}</p>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
