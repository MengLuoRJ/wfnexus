<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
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
  type WikiAdminRevisionListItemDto,
  type WikiAdminPageListItemDto,
  type WikiLlmVerdict,
  type WikiRevisionDetailDto,
  type WikiRevisionStatus,
} from '@/api/wiki'
import WikiHistoryDialog from '@/components/WikiHistoryDialog.vue'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()

const tab = ref<'pending' | 'pages'>('pending')
const status = ref<WikiRevisionStatus | 'all'>('pending')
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

const statusOptions = computed(() => [
  { value: 'pending', label: t('adminWiki.statusPending') },
  { value: 'approved', label: t('adminWiki.statusApproved') },
  { value: 'rejected', label: t('adminWiki.statusRejected') },
  { value: 'all', label: t('adminWiki.statusAll') },
])

const revisionsQuery = useQuery({
  queryKey: computed(() => wikiKeys.adminRevisions(status.value, revisionPage.value)),
  queryFn: () =>
    fetchAdminWikiRevisions({
      status: status.value,
      page: revisionPage.value,
    }),
  enabled: computed(() => tab.value === 'pending'),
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
  retry: 1,
})

const revisionsData = computed(() => revisionsQuery.data.value ?? null)
const revisions = computed(() => revisionsData.value?.items ?? [])
const pagesData = computed(() => pagesQuery.data.value ?? null)
const pages = computed(() => pagesData.value?.items ?? [])

watch(status, () => {
  revisionPage.value = 1
})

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

function entityLabel(item: WikiAdminRevisionListItemDto) {
  if (item.entity) {
    return `${item.entity.title}（${item.revision.pageId ? item.page.entityKind : item.page.entityKind} · ${item.page.entityId}）`
  }
  return `${item.page.entityKind} · ${item.page.entityId}`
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

async function runAiReview(item: WikiAdminRevisionListItemDto) {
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

async function approve(item: WikiAdminRevisionListItemDto) {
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

async function confirmReject(item: WikiAdminRevisionListItemDto) {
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
  <div class="space-y-5" data-testid="admin-wiki-panel">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('adminWiki.title') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('adminWiki.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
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
        <template v-if="tab === 'pending'">
          <select
            v-model="status"
            class="rounded-lg border border-default bg-default px-2 py-1.5 text-xs text-highlighted"
            :aria-label="t('adminWiki.statusLabel')"
            data-testid="admin-wiki-status-filter"
          >
            <option v-for="option in statusOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </template>
        <template v-else>
          <UInput
            v-model="pageSearch"
            :placeholder="t('adminWiki.pages.searchPlaceholder')"
            icon="i-tabler-search"
            size="sm"
            class="w-52"
            data-testid="admin-wiki-page-search"
            @keyup.enter="applyPageSearch"
          />
          <UButton size="xs" variant="outline" color="neutral" @click="applyPageSearch">
            {{ t('adminWiki.preview') }}
          </UButton>
        </template>
      </div>
    </div>

    <template v-if="tab === 'pending'">
      <p v-if="revisionsQuery.isPending.value" class="text-sm text-muted">{{ t('adminWiki.loading') }}</p>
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
      <div v-else class="space-y-3" data-testid="admin-wiki-revision-list">
        <article
          v-for="item in revisions"
          :key="item.revision.id"
          class="space-y-3 rounded-xl border border-default p-4"
          data-testid="admin-wiki-revision-card"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-highlighted">
                  {{ entityLabel(item) }}
                </span>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ localeLabel(item.page.locale) }}
                </UBadge>
                <UBadge
                  :color="
                    item.revision.status === 'pending'
                      ? 'warning'
                      : item.revision.status === 'approved'
                        ? 'success'
                        : 'error'
                  "
                  variant="soft"
                  size="sm"
                >
                  {{
                    item.revision.status === 'pending'
                      ? t('adminWiki.statusPending')
                      : item.revision.status === 'approved'
                        ? t('adminWiki.statusApproved')
                        : t('adminWiki.statusRejected')
                  }}
                </UBadge>
                <span class="text-xs text-muted">
                  {{ t('wiki.history.version', { n: item.revision.revisionNo }) }}
                </span>
              </div>
              <p class="text-xs text-muted">
                {{ t('adminWiki.authorLabel') }}：{{ item.revision.author.name }} ·
                {{ t('adminWiki.submittedAt') }}：{{ formatDate(item.revision.createdAt) }}
              </p>
              <p class="text-sm text-toned">
                <span class="text-xs text-muted">{{ t('adminWiki.editSummary') }}：</span>
                {{ item.revision.editSummary || t('adminWiki.noSummary') }}
              </p>
            </div>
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
                {{ aiReviewingId === item.revision.id ? t('adminWiki.aiReviewing') : t('adminWiki.aiReview') }}
              </UButton>
            </div>
          </div>

          <div
            v-if="item.revision.llmReview"
            class="rounded-lg border border-default bg-elevated/30 p-3 text-xs"
            data-testid="admin-wiki-llm-review"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-medium text-muted">{{ t('adminWiki.aiVerdict') }}：</span>
              <UBadge
                :color="verdictColor(item.revision.llmReview.verdict)"
                variant="soft"
                size="sm"
              >
                {{ verdictLabel(item.revision.llmReview.verdict) }}
              </UBadge>
              <span class="text-muted">{{ item.revision.llmReview.model }}</span>
              <span class="text-muted">{{ formatDate(item.revision.llmReview.reviewedAt) }}</span>
            </div>
            <p class="mt-1.5 text-toned">
              <span class="text-muted">{{ t('adminWiki.aiReason') }}：</span>
              {{ item.revision.llmReview.reason }}
            </p>
          </div>

          <div v-if="rejectNoteId === item.revision.id" class="flex flex-wrap items-center gap-2">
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
          <div v-else-if="item.revision.status === 'pending'" class="flex flex-wrap items-center gap-2">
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
          </div>
        </article>
      </div>

      <div v-if="revisionsData && revisionsData.totalPages > 1" class="flex items-center justify-between text-xs text-muted">
        <span>{{ t('adminCenter.common.pageOf', { page: revisionsData.page, total: revisionsData.totalPages }) }}</span>
        <div class="flex gap-2">
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            :disabled="revisionPage <= 1"
            @click="goRevisionPage(revisionPage - 1)"
          >
            {{ t('adminCenter.common.prevPage') }}
          </UButton>
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            :disabled="revisionPage >= revisionsData.totalPages"
            @click="goRevisionPage(revisionPage + 1)"
          >
            {{ t('adminCenter.common.nextPage') }}
          </UButton>
        </div>
      </div>
    </template>

    <template v-else>
      <p v-if="pagesQuery.isPending.value" class="text-sm text-muted">{{ t('adminWiki.loading') }}</p>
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
      <div v-else class="space-y-3" data-testid="admin-wiki-pages-list">
        <article
          v-for="item in pages"
          :key="item.id"
          class="space-y-3 rounded-xl border border-default p-4"
          data-testid="admin-wiki-page-card"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-highlighted">{{ item.entity.title }}</span>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ localeLabel(item.locale) }}
                </UBadge>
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
              <p class="text-xs text-muted">
                {{ item.entityKind }} · {{ item.entityId }} ·
                {{ t('adminWiki.pages.revisions', { count: item.revisionsCount }) }} ·
                {{ t('adminWiki.pages.lastUpdated', { date: formatDate(item.updatedAt) }) }}
              </p>
            </div>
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
                {{ t('adminWiki.entityLabel') }}
              </UButton>
            </div>
          </div>
        </article>
      </div>

      <div v-if="pagesData && pagesData.totalPages > 1" class="flex items-center justify-between text-xs text-muted">
        <span>{{ t('adminCenter.common.pageOf', { page: pagesData.page, total: pagesData.totalPages }) }}</span>
        <div class="flex gap-2">
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            :disabled="pagesPage <= 1"
            @click="goPagesPage(pagesPage - 1)"
          >
            {{ t('adminCenter.common.prevPage') }}
          </UButton>
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            :disabled="pagesPage >= pagesData.totalPages"
            @click="goPagesPage(pagesPage + 1)"
          >
            {{ t('adminCenter.common.nextPage') }}
          </UButton>
        </div>
      </div>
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
