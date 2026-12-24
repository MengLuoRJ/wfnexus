<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  getWikiErrorInfo,
  previewWikiMarkdown,
  submitWikiEdit,
  type WikiEntityKind,
  type WikiLocale,
  type WikiSubmitResultDto,
} from '@/api/wiki'

const props = defineProps<{
  entityKind: WikiEntityKind
  entityId: string
  locale: WikiLocale
  initialContentMd: string
  baseRevisionId: string | null
}>()

const emit = defineEmits<{
  saved: [result: WikiSubmitResultDto]
}>()

const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const toast = useToast()

const contentMd = ref('')
const editSummary = ref('')
const previewHtml = ref('')
const previewErrors = ref<string[]>([])
const previewPending = ref(false)
const saving = ref(false)
const saveError = ref('')
const conflict = ref(false)
const textarea = ref<{ $el?: HTMLElement } | null>(null)
let previewTimer: number | undefined
let previewSeq = 0

const charCount = computed(() => contentMd.value.length)
const maxChars = 30000

function resetFromProps() {
  contentMd.value = props.initialContentMd ?? ''
  editSummary.value = ''
  saveError.value = ''
  conflict.value = false
  previewErrors.value = []
  previewHtml.value = ''
  void refreshPreview()
}

watch(
  () => open.value,
  (isOpen) => {
    if (isOpen) resetFromProps()
  },
)

watch(
  contentMd,
  () => {
    if (previewTimer !== undefined) window.clearTimeout(previewTimer)
    previewTimer = window.setTimeout(() => void refreshPreview(), 450)
  },
)

async function refreshPreview() {
  const seq = ++previewSeq
  const value = contentMd.value
  if (!value.trim()) {
    previewHtml.value = ''
    previewErrors.value = []
    previewPending.value = false
    return
  }
  previewPending.value = true
  try {
    const result = await previewWikiMarkdown({
      entityKind: props.entityKind,
      entityId: props.entityId,
      locale: props.locale,
      contentMd: value,
    })
    if (seq !== previewSeq) return
    previewHtml.value = result.html
    previewErrors.value = result.errors
  } catch (error) {
    if (seq !== previewSeq) return
    previewErrors.value = [getWikiErrorInfo(error).message || t('wiki.editor.saveFailed')]
  } finally {
    if (seq === previewSeq) previewPending.value = false
  }
}

function textareaElement(): HTMLTextAreaElement | null {
  const el = textarea.value?.$el
  if (!el) return null
  if (el instanceof HTMLTextAreaElement) return el
  return el.querySelector('textarea')
}

function insertSnippet(before: string, after = '', placeholder = '') {
  const el = textareaElement()
  const current = contentMd.value
  const start = el?.selectionStart ?? current.length
  const end = el?.selectionEnd ?? current.length
  const selected = current.slice(start, end) || placeholder
  const next = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`
  contentMd.value = next
  const cursor = start + before.length + selected.length
  void nextTick(() => {
    const target = textareaElement()
    target?.focus()
    target?.setSelectionRange(cursor, cursor)
  })
}

function insertBlock(block: string) {
  const el = textareaElement()
  const current = contentMd.value
  const start = el?.selectionStart ?? current.length
  const prefix = current && !current.slice(0, start).endsWith('\n\n') ? '\n\n' : ''
  const suffix = current.slice(start).startsWith('\n') ? '' : '\n'
  contentMd.value = `${current.slice(0, start)}${prefix}${block}${suffix}${current.slice(start)}`
  void nextTick(() => {
    const target = textareaElement()
    target?.focus()
    const pos = start + prefix.length + block.length
    target?.setSelectionRange(pos, pos)
  })
}

const toolbar = computed(() => [
  { key: 'heading', icon: 'i-tabler-heading', action: () => insertBlock('## 小标题\n') },
  { key: 'bold', icon: 'i-tabler-bold', action: () => insertSnippet('**', '**', '加粗文本') },
  { key: 'italic', icon: 'i-tabler-italic', action: () => insertSnippet('*', '*', '斜体文本') },
  { key: 'list', icon: 'i-tabler-list', action: () => insertBlock('- 列表项\n- 列表项\n') },
  { key: 'quote', icon: 'i-tabler-quote', action: () => insertBlock('> 引用内容\n') },
  {
    key: 'table',
    icon: 'i-tabler-table',
    action: () =>
      insertBlock('| 名称 | 数值 |\n| --- | --- |\n| 内容 | 数值 |\n'),
  },
  { key: 'code', icon: 'i-tabler-code', action: () => insertBlock('```\n代码或数据\n```\n') },
  {
    key: 'link',
    icon: 'i-tabler-link',
    action: () => insertSnippet('[[item.', ']]', 'item-id'),
  },
  {
    key: 'note',
    icon: 'i-tabler-info-circle',
    action: () => insertBlock(':::note 提示\n在这里填写提示内容。\n:::\n'),
  },
  {
    key: 'details',
    icon: 'i-tabler-chevron-down',
    action: () => insertBlock(':::details 展开查看\n- 折叠内容\n:::\n'),
  },
  {
    key: 'spoiler',
    icon: 'i-tabler-eye-off',
    action: () => insertBlock(':::spoiler 剧透内容\n在这里填写剧透内容。\n:::\n'),
  },
  {
    key: 'reference',
    icon: 'i-tabler-book-2',
    action: () => insertBlock('[^1]: 参考来源说明。\n'),
  },
])

async function handleSave() {
  if (saving.value) return
  if (!contentMd.value.trim()) {
    saveError.value = t('wiki.editor.errorsTitle')
    previewErrors.value = [t('wiki.editor.contentPlaceholder')]
    return
  }
  saving.value = true
  saveError.value = ''
  conflict.value = false
  try {
    const result = await submitWikiEdit({
      entityKind: props.entityKind,
      entityId: props.entityId,
      locale: props.locale,
      contentMd: contentMd.value,
      editSummary: editSummary.value,
      baseRevisionId: props.baseRevisionId,
    })
    toast.add({
      title: result.published ? t('wiki.editor.savedPublished') : t('wiki.editor.savedPending'),
      color: result.published ? 'success' : 'info',
      icon: result.published ? 'i-tabler-circle-check' : 'i-tabler-clock',
    })
    emit('saved', result)
    open.value = false
  } catch (error) {
    const info = getWikiErrorInfo(error)
    if (info.code === 'WIKI_EDIT_CONFLICT' || info.status === 409) {
      conflict.value = true
      return
    }
    saveError.value = info.message || t('wiki.editor.saveFailed')
    previewErrors.value = info.errors?.length ? info.errors : []
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('wiki.editor.title')"
    :description="t('wiki.editor.subtitle')"
    :ui="{ content: 'sm:max-w-6xl' }"
  >
    <template #body>
      <div class="space-y-4" data-testid="wiki-editor-dialog">
        <UAlert
          v-if="conflict"
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="t('wiki.editor.conflictTitle')"
          :description="t('wiki.editor.conflictDescription')"
          data-testid="wiki-editor-conflict"
        />
        <UAlert
          v-else-if="saveError"
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="t('wiki.editor.saveFailed')"
          :description="saveError"
          data-testid="wiki-editor-error"
        />
        <UAlert
          v-if="previewErrors.length"
          color="warning"
          variant="subtle"
          icon="i-tabler-alert-triangle"
          :title="t('wiki.editor.errorsTitle')"
          data-testid="wiki-editor-errors"
        >
          <ul class="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            <li v-for="error in previewErrors" :key="error">{{ error }}</li>
          </ul>
        </UAlert>

        <div class="grid gap-4 lg:grid-cols-2">
          <div class="space-y-2">
            <div class="flex flex-wrap items-center gap-1 rounded-xl border border-default bg-elevated/30 p-1.5">
              <UButton
                v-for="item in toolbar"
                :key="item.key"
                :icon="item.icon"
                variant="ghost"
                color="neutral"
                size="xs"
                :title="t(`wiki.editor.toolbar.${item.key}`)"
                :aria-label="t(`wiki.editor.toolbar.${item.key}`)"
                :data-testid="`wiki-editor-toolbar-${item.key}`"
                @click="item.action()"
              />
            </div>
            <label for="wiki-editor-content" class="sr-only">
              {{ t('wiki.editor.contentLabel') }}
            </label>
            <UTextarea
              id="wiki-editor-content"
              ref="textarea"
              v-model="contentMd"
              :placeholder="t('wiki.editor.contentPlaceholder')"
              :rows="18"
              :maxlength="maxChars"
              class="w-full font-mono"
              :ui="{ base: 'min-h-[28rem] font-mono text-xs leading-5' }"
              data-testid="wiki-editor-content"
            />
            <div class="flex items-center justify-between gap-2 text-xs text-muted">
              <span>{{ t('wiki.editor.helpTitle') }}</span>
              <span class="font-mono">{{ t('wiki.editor.characters', { count: charCount, max: maxChars }) }}</span>
            </div>
            <p class="rounded-lg border border-default bg-elevated/20 p-2.5 text-xs leading-5 text-muted">
              {{ t('wiki.editor.helpText') }}
            </p>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-muted">{{ t('wiki.editor.preview') }}</span>
              <span v-if="previewPending" class="text-xs text-muted">{{ t('wiki.editor.previewLoading') }}</span>
            </div>
            <div
              class="min-h-[28rem] overflow-y-auto rounded-xl border border-default bg-default/40 p-4"
              data-testid="wiki-editor-preview"
            >
              <div v-if="previewHtml" class="wiki-content" v-html="previewHtml" />
              <p v-else class="text-sm text-muted">{{ t('wiki.editor.previewEmpty') }}</p>
            </div>
          </div>
        </div>

        <div class="space-y-1.5">
          <label for="wiki-editor-summary" class="block text-xs font-medium text-muted">
            {{ t('wiki.editor.summaryLabel') }}
          </label>
          <UInput
            id="wiki-editor-summary"
            v-model="editSummary"
            :placeholder="t('wiki.editor.summaryPlaceholder')"
            maxlength="200"
            class="w-full"
            data-testid="wiki-editor-summary"
          />
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2">
          <UButton variant="outline" color="neutral" :disabled="saving" @click="open = false">
            {{ t('wiki.editor.cancel') }}
          </UButton>
          <UButton
            icon="i-tabler-send"
            :loading="saving"
            :disabled="previewErrors.length > 0 || saving"
            data-testid="wiki-editor-save"
            @click="handleSave"
          >
            {{ saving ? t('wiki.editor.saving') : t('wiki.editor.save') }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
