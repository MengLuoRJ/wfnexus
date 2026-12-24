<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  fetchWikiRevision,
  fetchWikiRevisions,
  getWikiErrorInfo,
  revertWikiPageRevision,
  type WikiRevisionDetailDto,
  type WikiRevisionSummaryDto,
} from '@/api/wiki'
import { diffWikiLines } from '@/lib/wiki'

const props = defineProps<{
  pageId: string | null
  isAdmin?: boolean
  contextLabel?: string
}>()

const emit = defineEmits<{
  reverted: []
}>()

const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const toast = useToast()

const revisions = ref<WikiRevisionSummaryDto[]>([])
const loading = ref(false)
const error = ref('')
const mode = ref<'list' | 'view' | 'diff'>('list')
const baseId = ref('')
const targetId = ref('')
const viewDetail = ref<WikiRevisionDetailDto | null>(null)
const baseDetail = ref<WikiRevisionDetailDto | null>(null)
const targetDetail = ref<WikiRevisionDetailDto | null>(null)
const detailLoading = ref(false)
const revertingId = ref<string | null>(null)

const diff = computed(() =>
  baseDetail.value && targetDetail.value
    ? diffWikiLines(baseDetail.value.contentMd, targetDetail.value.contentMd)
    : [],
)

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function revisionLabel(revision: WikiRevisionSummaryDto) {
  return `${t('wiki.history.version', { n: revision.revisionNo })} · ${revision.author.name} · ${formatDate(revision.createdAt)}`
}

async function loadRevisions() {
  if (!props.pageId) {
    revisions.value = []
    return
  }
  loading.value = true
  error.value = ''
  try {
    const result = await fetchWikiRevisions(props.pageId)
    revisions.value = result.revisions
    const approved = result.revisions.filter((entry) => entry.status === 'approved')
    if (approved.length > 0) {
      targetId.value = approved[0]!.id
      baseId.value = approved[1]?.id ?? approved[0]!.id
    } else {
      targetId.value = result.revisions[0]?.id ?? ''
      baseId.value = result.revisions[0]?.id ?? ''
    }
    mode.value = 'list'
    viewDetail.value = null
  } catch (err) {
    error.value = getWikiErrorInfo(err).message || t('wiki.history.loadFailed')
  } finally {
    loading.value = false
  }
}

watch(
  () => open.value,
  (isOpen) => {
    if (isOpen) void loadRevisions()
  },
)

async function viewRevision(revision: WikiRevisionSummaryDto) {
  detailLoading.value = true
  try {
    viewDetail.value = await fetchWikiRevision(revision.id)
    mode.value = 'view'
  } catch (err) {
    toast.add({
      title: getWikiErrorInfo(err).message || t('wiki.history.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    detailLoading.value = false
  }
}

async function openDiff() {
  if (!baseId.value || !targetId.value) return
  detailLoading.value = true
  try {
    const [base, target] = await Promise.all([
      fetchWikiRevision(baseId.value),
      fetchWikiRevision(targetId.value),
    ])
    baseDetail.value = base
    targetDetail.value = target
    mode.value = 'diff'
  } catch (err) {
    toast.add({
      title: getWikiErrorInfo(err).message || t('wiki.history.loadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    detailLoading.value = false
  }
}

async function revert(revision: WikiRevisionSummaryDto) {
  if (!props.pageId || revertingId.value) return
  if (!window.confirm(t('wiki.history.revertConfirm'))) return
  revertingId.value = revision.id
  try {
    await revertWikiPageRevision(props.pageId, revision.id)
    toast.add({
      title: t('wiki.history.reverted'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    emit('reverted')
    await loadRevisions()
  } catch (err) {
    toast.add({
      title: getWikiErrorInfo(err).message || t('wiki.history.revertFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    revertingId.value = null
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('wiki.history.title')"
    :description="contextLabel || t('wiki.history.subtitle')"
    :ui="{ content: 'sm:max-w-5xl' }"
  >
    <template #body>
      <div class="max-h-[75vh] space-y-4 overflow-y-auto pr-1" data-testid="wiki-history-dialog">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <UButton
              v-if="mode !== 'list'"
              icon="i-tabler-arrow-left"
              variant="outline"
              color="neutral"
              size="sm"
              @click="mode = 'list'"
            >
              {{ t('wiki.history.backToList') }}
            </UButton>
            <span class="text-sm font-medium text-highlighted">
              {{
                mode === 'list'
                  ? t('wiki.history.title')
                  : mode === 'view'
                    ? t('wiki.history.view')
                    : t('wiki.history.compare')
              }}
            </span>
          </div>
          <UButton variant="outline" color="neutral" size="sm" @click="open = false">
            {{ t('wiki.history.close') }}
          </UButton>
        </div>

        <div v-if="loading" class="py-8 text-center text-sm text-muted">
          {{ t('wiki.history.loading') }}
        </div>
        <UAlert
          v-else-if="error"
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :description="error"
        />
        <template v-else-if="mode === 'list'">
          <p v-if="revisions.length === 0" class="py-8 text-center text-sm text-muted">
            {{ t('wiki.history.empty') }}
          </p>
          <template v-else>
            <div class="grid gap-2 rounded-xl border border-default bg-elevated/20 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label class="mb-1 block text-xs text-muted" for="wiki-diff-base">{{ t('wiki.history.base') }}</label>
                <select
                  id="wiki-diff-base"
                  v-model="baseId"
                  class="w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-highlighted"
                  data-testid="wiki-diff-base"
                >
                  <option v-for="rev in revisions" :key="rev.id" :value="rev.id">
                    {{ revisionLabel(rev) }}
                  </option>
                </select>
              </div>
              <div>
                <label class="mb-1 block text-xs text-muted" for="wiki-diff-target">{{ t('wiki.history.target') }}</label>
                <select
                  id="wiki-diff-target"
                  v-model="targetId"
                  class="w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-highlighted"
                  data-testid="wiki-diff-target"
                >
                  <option v-for="rev in revisions" :key="rev.id" :value="rev.id">
                    {{ revisionLabel(rev) }}
                  </option>
                </select>
              </div>
              <UButton
                icon="i-tabler-file-text"
                size="sm"
                :loading="detailLoading"
                :disabled="!baseId || !targetId"
                data-testid="wiki-diff-open"
                @click="openDiff"
              >
                {{ t('wiki.history.compare') }}
              </UButton>
            </div>

            <div class="space-y-2">
              <article
                v-for="rev in revisions"
                :key="rev.id"
                class="rounded-xl border border-default p-3"
                data-testid="wiki-history-item"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-sm font-medium text-highlighted">
                      {{ t('wiki.history.version', { n: rev.revisionNo }) }}
                    </span>
                    <UBadge v-if="rev.status === 'pending'" color="warning" variant="soft" size="sm">
                      {{ t('wiki.history.pending') }}
                    </UBadge>
                    <UBadge v-else-if="rev.status === 'rejected'" color="error" variant="soft" size="sm">
                      {{ t('wiki.history.rejected') }}
                    </UBadge>
                    <span class="text-xs text-muted">{{ t('wiki.history.author', { name: rev.author.name }) }}</span>
                    <span class="text-xs text-muted">{{ formatDate(rev.createdAt) }}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UButton
                      size="xs"
                      variant="outline"
                      color="neutral"
                      icon="i-tabler-file-text"
                      :loading="detailLoading && viewDetail?.id === rev.id"
                      data-testid="wiki-history-view"
                      @click="viewRevision(rev)"
                    >
                      {{ t('wiki.history.view') }}
                    </UButton>
                    <UButton
                      v-if="isAdmin && rev.status === 'approved'"
                      size="xs"
                      variant="outline"
                      color="warning"
                      icon="i-tabler-history"
                      :loading="revertingId === rev.id"
                      data-testid="wiki-history-revert"
                      @click="revert(rev)"
                    >
                      {{ t('wiki.history.revert') }}
                    </UButton>
                  </div>
                </div>
                <p class="mt-2 text-sm text-toned">
                  <span class="text-xs text-muted">{{ t('wiki.history.summary') }}：</span>
                  {{ rev.editSummary || t('wiki.history.noSummary') }}
                </p>
                <p v-if="rev.reviewNote" class="mt-1 text-xs text-muted">
                  {{ rev.reviewNote }}
                </p>
              </article>
            </div>
          </template>
        </template>

        <template v-else-if="mode === 'view'">
          <div v-if="detailLoading && !viewDetail" class="py-8 text-center text-sm text-muted">
            {{ t('common.loading') }}
          </div>
          <div v-else-if="viewDetail" class="space-y-3">
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('wiki.history.version', { n: viewDetail.revisionNo }) }}
              </UBadge>
              <span>{{ t('wiki.history.author', { name: viewDetail.author.name }) }}</span>
              <span>{{ formatDate(viewDetail.createdAt) }}</span>
            </div>
            <div class="rounded-xl border border-default bg-default/40 p-4">
              <div class="wiki-content" v-html="viewDetail.html" />
            </div>
          </div>
        </template>

        <template v-else-if="mode === 'diff'">
          <div v-if="detailLoading" class="py-8 text-center text-sm text-muted">
            {{ t('common.loading') }}
          </div>
          <div v-else class="overflow-x-auto rounded-xl border border-default font-mono text-xs leading-5">
            <div v-if="diff.every((line) => line.type === 'same')" class="p-4 text-center font-sans text-sm text-muted">
              {{ t('wiki.history.noChanges') }}
            </div>
            <template v-else>
              <div
                v-for="(line, index) in diff"
                :key="`${index}-${line.type}`"
                class="grid grid-cols-[3rem_3rem_1.5rem_minmax(0,1fr)] border-b border-default/50 last:border-b-0"
                :class="{
                  'bg-success/10 text-success': line.type === 'add',
                  'bg-error/10 text-error': line.type === 'remove',
                }"
                data-testid="wiki-diff-line"
              >
                <span class="select-none border-r border-default/50 px-1 text-right text-muted">{{ line.oldLine ?? '' }}</span>
                <span class="select-none border-r border-default/50 px-1 text-right text-muted">{{ line.newLine ?? '' }}</span>
                <span class="select-none text-center">{{ line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ' }}</span>
                <span class="whitespace-pre-wrap break-words px-2">{{ line.text || ' ' }}</span>
              </div>
            </template>
          </div>
        </template>
      </div>
    </template>
  </UModal>
</template>
