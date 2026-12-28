<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  aiReviewWikiRevision,
  approveWikiRevision,
  fetchAdminWikiPages,
  fetchAdminWikiRevisions,
  fetchWikiRevision,
  getWikiErrorInfo,
  rejectWikiRevision,
  updateAdminWikiPage,
  wikiKeys,
  type WikiAdminPageListItemDto,
  type AdminWikiRevisionListItemDto,
  type WikiAdminRevisionStatsDto,
  type WikiLlmVerdict,
  type WikiRevisionDetailDto,
  type WikiRevisionStatus,
} from '@/api/wiki'
import AdminStatCard from '@/components/admin/AdminStatCard.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import WikiHistoryDialog from '@/components/WikiHistoryDialog.vue'
import AdminSubmissionMeta from '@/components/admin/AdminSubmissionMeta.vue'

type WikiTab = 'pending' | 'pages'
type WikiStatusFilter = WikiRevisionStatus | 'all'

const props = withDefaults(
  defineProps<{
    stats?: WikiAdminRevisionStatsDto | null
  }>(),
  { stats: null },
)

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()

const tab = ref<WikiTab>('pending')
const status = ref<WikiStatusFilter>('pending')
const revisionPage = ref(1)
const pageSearch = ref('')
const pageQueryText = ref('')
const pagesPage = ref(1)

const previewOpen = ref(false)
const previewLoading = ref(false)
const previewDetail = ref<WikiRevisionDetailDto | null>(null)
const previewTitle = ref('')

const aiReviewingId = ref<string | null>(null)
const actingId = ref<string | null>(null)
const rejectNoteId = ref<string | null>(null)
const rejectNote = ref('')
const flaggingId = ref<string | null>(null)
const historyOpen = ref(false)
const historyPageId = ref<string | null>(null)
const historyLabel = ref('')

const statusCards = computed(() => [
  {
    value: 'pending' as const,
    label: t('adminCenter.reviewCenter.cards.pendingRevisions'),
    count: props.stats?.pending,
  },
  {
    value: 'approved' as const,
    label: t('adminCenter.reviewCenter.cards.approvedRevisions'),
    count: props.stats?.approved,
  },
  {
    value: 'rejected' as const,
    label: t('adminCenter.reviewCenter.cards.rejectedRevisions'),
    count: props.stats?.rejected,
  },
  {
    value: 'all' as const,
    label: t('adminCenter.reviewCenter.cards.allRevisions'),
    count: props.stats?.total,
  },
])

const revisionsQuery = useQuery({
  queryKey: computed(() => wikiKeys.adminRevisions(status.value, revisionPage.value)),
  queryFn: () =>
    fetchAdminWikiRevisions({
      status: status.value,
      page: revisionPage.value,
    }),
  enabled: computed(() => tab.value === 'pending'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const pagesQuery = useQuery({
  queryKey: computed(() => wikiKeys.adminPages(pageQueryText.value, pagesPage.value)),
  queryFn: () =>
    fetchAdminWikiPages({
      q: pageQueryText.value.trim() || undefined,
      page: pagesPage.value,
    }),
  enabled: computed(() => tab.value === 'pages'),
  placeholderData: keepPreviousData,
  retry: 1,
})

const revisionsData = computed(() => revisionsQuery.data.value ?? null)
const revisions = computed(() => revisionsData.value?.items ?? [])
const pagesData = computed(() => pagesQuery.data.value ?? null)
const pages = computed(() => pagesData.value?.items ?? [])

watch(status, () => {
  revisionPage.value = 1
})

function selectStatus(next: WikiStatusFilter) {
  status.value = next
  revisionPage.value = 1
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function localeLabel(value: string) {
  if (value === 'zh-Hans') return '国服中文'
  if (value === 'zh-CN') return '国际服中文'
  if (value === 'en-US') return 'English'
  return value
}

function entityLabel(item: AdminWikiRevisionListItemDto) {
  if (item.entity) {
    return `${item.entity.title}（${item.page.entityKind} · ${item.page.entityId}）`
  }
  return `${item.page.entityKind} · ${item.page.entityId}`
}

function revisionStatusLabel(value: WikiRevisionStatus) {
  if (value === 'pending') return t('adminWiki.statusPending')
  if (value === 'approved') return t('adminWiki.statusApproved')
  return t('adminWiki.statusRejected')
}

function revisionStatusColor(value: WikiRevisionStatus): 'warning' | 'success' | 'error' {
  if (value === 'approved') return 'success'
  if (value === 'rejected') return 'error'
  return 'warning'
}

function verdictLabel(verdict: WikiLlmVerdict) {
  return t(`adminWiki.verdicts.${verdict}`)
}

function verdictColor(verdict: WikiLlmVerdict): 'success' | 'warning' | 'error' {
  if (verdict === 'approve') return 'success'
  if (verdict === 'reject') return 'error'
  return 'warning'
}

async function openPreview(revisionId: string, title: string) {
  previewTitle.value = title
  previewOpen.value = true
  previewLoading.value = true
  previewDetail.value = null
  try {
    previewDetail.value = await fetchWikiRevision(revisionId)
  } catch (error) {
    toast.add({
      title: getWikiErrorInfo(error).message || t('adminWiki.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    previewOpen.value = false
  } finally {
    previewLoading.value = false
  }
}

async function runAiReview(item: AdminWikiRevisionListItemDto) {
  if (aiReviewingId.value) return
  aiReviewingId.value = item.revision.id
  try {
    await aiReviewWikiRevision(item.revision.id)
    toast.add({
      title: t('adminWiki.aiSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['wiki', 'admin'] })
  } catch (error) {
    const info = getWikiErrorInfo(error)
    toast.add({
      title:
        info.code === 'WIKI_LLM_UNAVAILABLE'
          ? t('adminWiki.aiNotConfigured')
          : t('adminWiki.aiFailed', { message: info.message || t('adminWiki.loadFailed') }),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    aiReviewingId.value = null
  }
}

async function approve(item: AdminWikiRevisionListItemDto) {
  if (actingId.value) return
  actingId.value = item.revision.id
  try {
    await approveWikiRevision(item.revision.id)
    toast.add({
      title: t('adminWiki.approveSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['wiki'] })
  } catch (error) {
    toast.add({
      title: getWikiErrorInfo(error).message || t('adminWiki.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    actingId.value = null
  }
}

function beginReject(revisionId: string) {
  rejectNoteId.value = revisionId
  rejectNote.value = ''
}

async function confirmReject(item: AdminWikiRevisionListItemDto) {
  if (actingId.value) return
  actingId.value = item.revision.id
  try {
    await rejectWikiRevision(item.revision.id, rejectNote.value.trim() || undefined)
    toast.add({
      title: t('adminWiki.rejectSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    rejectNoteId.value = null
    rejectNote.value = ''
    await queryClient.invalidateQueries({ queryKey: ['wiki'] })
  } catch (error) {
    toast.add({
      title: getWikiErrorInfo(error).message || t('adminWiki.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    actingId.value = null
  }
}

async function togglePageFlag(
  page: WikiAdminPageListItemDto,
  patch: { isHidden?: boolean; isProtected?: boolean },
) {
  if (flaggingId.value) return
  flaggingId.value = page.id
  try {
    await updateAdminWikiPage(page.id, patch)
    toast.add({
      title: t('adminWiki.pages.flagUpdated'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['wiki'] })
  } catch (error) {
    toast.add({
      title: getWikiErrorInfo(error).message || t('adminWiki.pages.flagFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    flaggingId.value = null
  }
}

function openHistory(page: WikiAdminPageListItemDto) {
  historyPageId.value = page.id
  historyLabel.value = `${page.entity.title} · ${localeLabel(page.locale)}`
  historyOpen.value = true
}

function applyPageSearch() {
  pageQueryText.value = pageSearch.value
  pagesPage.value = 1
}

function refreshActive() {
  if (tab.value === 'pending') {
    void revisionsQuery.refetch()
  } else {
    void pagesQuery.refetch()
  }
}

function goRevisionPage(next: number) {
  if (next < 1 || (revisionsData.value && next > revisionsData.value.totalPages)) return
  revisionPage.value = next
}

function goPagesPage(next: number) {
  if (next < 1 || (pagesData.value && next > pagesData.value.totalPages)) return
  pagesPage.value = next
}
</script>

<template>
  <div class="space-y-4" data-testid="admin-wiki-panel">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex rounded-lg border border-default p-0.5">
        <button
          type="button"
          class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
          :class="tab === 'pending' ? 'bg-primary/10 text-primary' : 'text-muted hover:text-highlighted'"
          data-testid="admin-wiki-tab-pending"
          @click="tab = 'pending'"
        >
          {{ t('adminWiki.pendingTab') }}
        </button>
        <button
          type="button"
          class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
          :class="tab === 'pages' ? 'bg-primary/10 text-primary' : 'text-muted hover:text-highlighted'"
          data-testid="admin-wiki-tab-pages"
          @click="tab = 'pages'"
        >
          {{ t('adminWiki.pagesTab') }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <template v-if="tab === 'pages'">
          <UInput
            v-model="pageSearch"
            :placeholder="t('adminWiki.pages.searchPlaceholder')"
            icon="i-tabler-search"
            size="sm"
            class="w-56"
            data-testid="admin-wiki-page-search"
            @keyup.enter="applyPageSearch"
          />
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            icon="i-tabler-search"
            :aria-label="t('adminWiki.pages.search')"
            @click="applyPageSearch"
          >
            {{ t('adminWiki.pages.search') }}
          </UButton>
        </template>
        <span
          v-if="tab === 'pending' && revisionsData"
          class="text-xs text-muted"
        >
          {{ t('adminCenter.common.total', { total: revisionsData.total }) }}
        </span>
        <UButton
          icon="i-tabler-refresh"
          variant="outline"
          color="neutral"
          size="sm"
          :loading="tab === 'pending' ? revisionsQuery.isFetching.value : pagesQuery.isFetching.value"
          :aria-label="t('adminCenter.reviewCenter.actions.refresh')"
          @click="refreshActive"
        />
      </div>
    </div>

    <template v-if="tab === 'pending'">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="admin-wiki-status-cards">
        <AdminStatCard
          v-for="card in statusCards"
          :key="card.value"
          :label="card.label"
          :value="card.count ?? '—'"
          :active="status === card.value"
          :data-testid="`admin-wiki-status-${card.value}`"
          @select="selectStatus(card.value)"
        />
      </div>

      <p v-if="revisionsQuery.isPending.value" class="rounded-xl border border-default p-6 text-center text-sm text-muted">
        {{ t('adminWiki.loading') }}
      </p>
      <UAlert
        v-else-if="revisionsQuery.isError.value"
        color="error"
        variant="subtle"
        :description="t('adminWiki.loadFailed')"
      />
      <p
        v-else-if="revisions.length === 0"
        class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
        data-testid="admin-wiki-empty"
      >
        {{ t('adminWiki.emptyPending') }}
      </p>
      <template v-else>
        <div class="overflow-x-auto rounded-xl border border-default" data-testid="admin-wiki-revision-list">
          <table class="w-full min-w-[1180px] text-sm" data-testid="admin-wiki-revision-table">
            <thead class="bg-elevated/30">
              <tr class="border-b border-default text-left text-xs text-muted">
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.entity') }}</th>
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.editSummary') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedBy') }}</th>
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.aiReview') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.status') }}</th>
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="item in revisions" :key="item.revision.id">
                <tr class="border-b border-default/60 align-top last:border-0" data-testid="admin-wiki-revision-row">
                  <td class="min-w-[220px] px-3 py-3">
                    <p class="font-medium break-words text-highlighted">
                      {{ item.entity?.title ?? `${item.page.entityKind} · ${item.page.entityId}` }}
                    </p>
                    <p class="mt-0.5 text-[11px] break-all text-muted">
                      {{ item.page.entityKind }} · {{ item.page.entityId }}
                    </p>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <UBadge color="neutral" variant="soft" size="sm">
                        {{ localeLabel(item.page.locale) }}
                      </UBadge>
                      <span class="text-[11px] text-muted">
                        {{ t('wiki.history.version', { n: item.revision.revisionNo }) }}
                      </span>
                    </div>
                  </td>
                  <td class="max-w-[260px] min-w-[180px] px-3 py-3">
                    <p
                      class="line-clamp-3 text-xs break-words text-toned"
                      :title="item.revision.editSummary"
                    >
                      {{ item.revision.editSummary || t('adminWiki.noSummary') }}
                    </p>
                  </td>
                  <td class="px-3 py-3 whitespace-nowrap">
                    <p class="text-xs text-toned">{{ item.revision.author.name }}</p>
                    <p class="mt-0.5 text-[11px] text-muted">
                      {{ formatDate(item.revision.createdAt) }}
                    </p>
                    <AdminSubmissionMeta :audit="item.submissionAudit" />
                  </td>
                  <td class="max-w-[240px] min-w-[180px] px-3 py-3">
                    <div v-if="item.revision.llmReview" data-testid="admin-wiki-llm-review">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <UBadge
                          :color="verdictColor(item.revision.llmReview.verdict)"
                          variant="soft"
                          size="sm"
                        >
                          {{ verdictLabel(item.revision.llmReview.verdict) }}
                        </UBadge>
                        <span class="text-[11px] text-muted">
                          {{ item.revision.llmReview.model }}
                        </span>
                      </div>
                      <p
                        class="mt-1 line-clamp-2 text-[11px] break-words text-toned"
                        :title="item.revision.llmReview.reason"
                      >
                        {{ item.revision.llmReview.reason }}
                      </p>
                    </div>
                    <span v-else class="text-xs text-muted">—</span>
                  </td>
                  <td class="px-3 py-3 whitespace-nowrap">
                    <UBadge
                      :color="revisionStatusColor(item.revision.status)"
                      variant="soft"
                      size="sm"
                    >
                      {{ revisionStatusLabel(item.revision.status) }}
                    </UBadge>
                  </td>
                  <td class="min-w-[250px] px-3 py-3">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <UButton
                        size="xs"
                        variant="outline"
                        color="neutral"
                        icon="i-tabler-file-text"
                        data-testid="admin-wiki-preview"
                        @click="openPreview(item.revision.id, entityLabel(item))"
                      >
                        {{ t('adminWiki.preview') }}
                      </UButton>
                      <UButton
                        v-if="item.revision.status === 'pending'"
                        size="xs"
                        variant="outline"
                        color="info"
                        icon="i-tabler-sparkles"
                        :loading="aiReviewingId === item.revision.id"
                        data-testid="admin-wiki-ai-review"
                        @click="runAiReview(item)"
                      >
                        {{
                          aiReviewingId === item.revision.id
                            ? t('adminWiki.aiReviewing')
                            : t('adminWiki.aiReview')
                        }}
                      </UButton>
                      <template
                        v-if="
                          item.revision.status === 'pending' &&
                          rejectNoteId !== item.revision.id
                        "
                      >
                        <UButton
                          size="xs"
                          color="success"
                          icon="i-tabler-circle-check"
                          :loading="actingId === item.revision.id"
                          data-testid="admin-wiki-approve"
                          @click="approve(item)"
                        >
                          {{ t('adminWiki.approve') }}
                        </UButton>
                        <UButton
                          size="xs"
                          color="error"
                          variant="outline"
                          icon="i-tabler-x"
                          :disabled="Boolean(actingId)"
                          data-testid="admin-wiki-reject"
                          @click="beginReject(item.revision.id)"
                        >
                          {{ t('adminWiki.reject') }}
                        </UButton>
                      </template>
                    </div>
                  </td>
                </tr>
                <tr
                  v-if="rejectNoteId === item.revision.id"
                  class="border-b border-default/60 last:border-0"
                >
                  <td colspan="6" class="bg-elevated/20 px-3 py-3">
                    <div class="flex flex-wrap items-center gap-2">
                      <UInput
                        v-model="rejectNote"
                        :placeholder="t('adminWiki.rejectingNote')"
                        size="sm"
                        class="min-w-56 flex-1"
                        data-testid="admin-wiki-reject-note"
                      />
                      <UButton
                        size="xs"
                        color="error"
                        :loading="actingId === item.revision.id"
                        data-testid="admin-wiki-reject-confirm"
                        @click="confirmReject(item)"
                      >
                        {{ t('adminWiki.reject') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="outline"
                        color="neutral"
                        @click="rejectNoteId = null"
                      >
                        {{ t('wiki.editor.cancel') }}
                      </UButton>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <DatabasePagination
          v-if="revisionsData"
          :page="revisionsData.page"
          :total-pages="revisionsData.totalPages"
          @update:page="goRevisionPage"
        />
      </template>
    </template>

    <template v-else>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div
          class="flex flex-col gap-1 rounded-xl border border-default bg-elevated/20 px-4 py-3"
          data-testid="admin-wiki-pages-total-card"
        >
          <span class="truncate text-xs text-muted">
            {{ t('adminCenter.reviewCenter.cards.totalPages') }}
          </span>
          <span class="text-2xl leading-none font-semibold text-highlighted tabular-nums">
            {{ pagesData?.total ?? '—' }}
          </span>
        </div>
      </div>

      <p v-if="pagesQuery.isPending.value" class="rounded-xl border border-default p-6 text-center text-sm text-muted">
        {{ t('adminWiki.loading') }}
      </p>
      <UAlert
        v-else-if="pagesQuery.isError.value"
        color="error"
        variant="subtle"
        :description="t('adminWiki.loadFailed')"
      />
      <p
        v-else-if="pages.length === 0"
        class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
        data-testid="admin-wiki-pages-empty"
      >
        {{ t('adminWiki.emptyPages') }}
      </p>
      <template v-else>
        <div class="overflow-x-auto rounded-xl border border-default" data-testid="admin-wiki-pages-list">
          <table class="w-full min-w-[1040px] text-sm" data-testid="admin-wiki-pages-table">
            <thead class="bg-elevated/30">
              <tr class="border-b border-default text-left text-xs text-muted">
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.pages') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.locale') }}</th>
                <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.pageFlags') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.revisionsCount') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.updatedAt') }}</th>
                <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in pages"
                :key="item.id"
                class="border-b border-default/60 align-top last:border-0"
                data-testid="admin-wiki-page-row"
              >
                <td class="min-w-[200px] px-3 py-3">
                  <p class="font-medium break-words text-highlighted">{{ item.entity.title }}</p>
                  <p class="mt-0.5 text-[11px] break-all text-muted">
                    {{ item.entityKind }} · {{ item.entityId }}
                  </p>
                </td>
                <td class="px-3 py-3 whitespace-nowrap">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ localeLabel(item.locale) }}
                  </UBadge>
                </td>
                <td class="px-3 py-3">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge :color="item.isHidden ? 'neutral' : 'success'" variant="soft" size="sm">
                      {{ item.isHidden ? t('adminWiki.pages.hidden') : t('adminWiki.pages.visible') }}
                    </UBadge>
                    <UBadge :color="item.isProtected ? 'warning' : 'neutral'" variant="soft" size="sm">
                      {{ item.isProtected ? t('adminWiki.pages.protected') : t('adminWiki.pages.editable') }}
                    </UBadge>
                    <UBadge v-if="item.pendingRevisionCount > 0" color="warning" variant="soft" size="sm">
                      {{ t('adminWiki.pages.pendingCount', { count: item.pendingRevisionCount }) }}
                    </UBadge>
                  </div>
                </td>
                <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
                  {{ t('adminWiki.pages.revisions', { count: item.revisionsCount }) }}
                </td>
                <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
                  {{ formatDate(item.updatedAt) }}
                </td>
                <td class="px-3 py-3">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UButton
                      size="xs"
                      variant="outline"
                      color="neutral"
                      icon="i-tabler-history"
                      data-testid="admin-wiki-page-history"
                      @click="openHistory(item)"
                    >
                      {{ t('adminWiki.pages.viewHistory') }}
                    </UButton>
                    <UButton
                      size="xs"
                      variant="outline"
                      :color="item.isHidden ? 'neutral' : 'warning'"
                      :icon="item.isHidden ? 'i-tabler-eye' : 'i-tabler-eye-off'"
                      :loading="flaggingId === item.id"
                      data-testid="admin-wiki-page-hide"
                      @click="togglePageFlag(item, { isHidden: !item.isHidden })"
                    >
                      {{ item.isHidden ? t('adminWiki.pages.show') : t('adminWiki.pages.hide') }}
                    </UButton>
                    <UButton
                      size="xs"
                      variant="outline"
                      :color="item.isProtected ? 'neutral' : 'warning'"
                      :icon="item.isProtected ? 'i-tabler-lock-open' : 'i-tabler-lock'"
                      :loading="flaggingId === item.id"
                      data-testid="admin-wiki-page-protect"
                      @click="togglePageFlag(item, { isProtected: !item.isProtected })"
                    >
                      {{ item.isProtected ? t('adminWiki.pages.unprotect') : t('adminWiki.pages.protect') }}
                    </UButton>
                    <UButton
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      icon="i-tabler-external-link"
                      :to="{ path: item.entity.path }"
                    >
                      {{ t('adminCenter.reviewCenter.actions.viewEntity') }}
                    </UButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <DatabasePagination
          v-if="pagesData"
          :page="pagesData.page"
          :total-pages="pagesData.totalPages"
          @update:page="goPagesPage"
        />
      </template>
    </template>

    <UModal
      v-model:open="previewOpen"
      :title="t('adminWiki.viewContent')"
      :description="previewTitle"
      :ui="{ content: 'sm:max-w-4xl' }"
    >
      <template #body>
        <div class="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div v-if="previewLoading" class="py-8 text-center text-sm text-muted">
            {{ t('adminWiki.loading') }}
          </div>
          <template v-else-if="previewDetail">
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('wiki.history.version', { n: previewDetail.revisionNo }) }}
              </UBadge>
              <span>{{ t('wiki.history.author', { name: previewDetail.author.name }) }}</span>
              <span>{{ formatDate(previewDetail.createdAt) }}</span>
            </div>
            <div class="rounded-xl border border-default bg-default/40 p-4">
              <div class="wiki-content" v-html="previewDetail.html" />
            </div>
            <div class="flex justify-end">
              <UButton variant="outline" color="neutral" size="sm" @click="previewOpen = false">
                {{ t('adminWiki.close') }}
              </UButton>
            </div>
          </template>
        </div>
      </template>
    </UModal>

    <WikiHistoryDialog
      v-model:open="historyOpen"
      :page-id="historyPageId"
      :is-admin="true"
      :context-label="historyLabel"
      @reverted="queryClient.invalidateQueries({ queryKey: ['wiki'] })"
    />
  </div>
</template>
