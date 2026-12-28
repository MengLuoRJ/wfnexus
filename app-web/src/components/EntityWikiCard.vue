<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  fetchWikiPage,
  getWikiErrorInfo,
  wikiKeys,
  type WikiEntityKind,
  type WikiLocale,
} from '@/api/wiki'
import WikiHistoryDialog from '@/components/WikiHistoryDialog.vue'
import WikiMarkdownEditor from '@/components/WikiMarkdownEditor.vue'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  entityKind: WikiEntityKind
  entityId: string
}>()

const { t, locale } = useI18n()
const route = useRoute()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()

const wikiLocale = computed<WikiLocale>(() => preferences.locale)
const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const isAdmin = computed(() => (user.value as { role?: string } | null)?.role === 'admin')

const editorOpen = ref(false)
const historyOpen = ref(false)

const pageQuery = useQuery({
  queryKey: computed(() => wikiKeys.page(props.entityKind, props.entityId, wikiLocale.value)),
  queryFn: () =>
    fetchWikiPage({
      entityKind: props.entityKind,
      entityId: props.entityId,
      locale: wikiLocale.value,
    }),
  enabled: computed(() => Boolean(props.entityId)),
  staleTime: 0,
  retry: 1,
})

const data = computed(() => pageQuery.data.value ?? null)
const page = computed(() => data.value?.page ?? null)
const canEdit = computed(
  () => Boolean(user.value && data.value?.canEdit && page.value?.canEdit !== false),
)
const loadError = computed(() => {
  if (!pageQuery.isError.value) return ''
  return getWikiErrorInfo(pageQuery.error.value).message || t('wiki.loadFailed')
})

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

async function refreshPage() {
  await queryClient.invalidateQueries({
    queryKey: wikiKeys.page(props.entityKind, props.entityId, wikiLocale.value),
  })
}

const editorInitialContent = computed(() => page.value?.currentRevision?.contentMd ?? '')
const editorBaseRevisionId = computed(() => page.value?.currentRevision?.id ?? null)
</script>

<template>
  <UCard data-testid="entity-wiki-card">
    <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="flex items-center gap-2 text-base font-semibold text-highlighted">
            <UIcon name="i-tabler-book-2" class="size-5 text-primary" />
            {{ t('wiki.title') }}
            <UBadge color="neutral" variant="soft" size="sm">
              {{ wikiLocale === 'zh-Hans' ? '国服中文' : wikiLocale === 'zh-CN' ? '国际服中文' : 'English' }}
            </UBadge>
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('wiki.subtitle') }}</p>
        </div>
        <div v-if="user && page" class="flex flex-wrap items-center gap-2">
          <UButton
            icon="i-tabler-history"
            variant="outline"
            color="neutral"
            size="sm"
            data-testid="entity-wiki-history"
            @click="historyOpen = true"
          >
            {{ t('wiki.historyButton') }}
          </UButton>
          <UButton
            v-if="user && canEdit"
            icon="i-tabler-pencil"
            size="sm"
            data-testid="entity-wiki-edit"
            @click="editorOpen = true"
          >
            {{ t('wiki.edit') }}
          </UButton>
        </div>
      </div>

      <div
        v-if="!user"
        class="flex flex-col gap-3 rounded-xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
        data-testid="entity-wiki-guest"
      >
        <div class="flex items-start gap-3">
          <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
            <UIcon name="i-tabler-info-circle" class="size-5" />
          </span>
          <div>
            <p class="font-medium text-highlighted">{{ t('wiki.loginTitle') }}</p>
            <p class="mt-0.5 text-sm text-muted">{{ t('wiki.loginDescription') }}</p>
          </div>
        </div>
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          size="sm"
          icon="i-tabler-login"
          data-testid="entity-wiki-login"
        >
          {{ t('wiki.login') }}
        </UButton>
      </div>

      <div v-if="pageQuery.isPending.value && !data" class="space-y-3" data-testid="entity-wiki-loading">
        <div class="h-6 w-40 animate-pulse rounded-lg bg-elevated/60" />
        <div class="h-24 animate-pulse rounded-xl bg-elevated/60" />
      </div>

      <UAlert
        v-else-if="pageQuery.isError.value && !data"
        color="error"
        variant="subtle"
        icon="i-tabler-alert-circle"
        :description="loadError"
        data-testid="entity-wiki-error"
      />

      <template v-else-if="data">
        <UAlert
          v-if="page?.isHidden"
          color="warning"
          variant="subtle"
          icon="i-tabler-eye-off"
          :description="t('wiki.hiddenNotice')"
        />
        <UAlert
          v-if="page?.isProtected"
          color="warning"
          variant="subtle"
          icon="i-tabler-lock"
          :description="t('wiki.protectedNotice')"
        />
        <UAlert
          v-if="data.myPendingRevision"
          color="info"
          variant="subtle"
          icon="i-tabler-clock"
          :description="t('wiki.pendingNotice')"
          data-testid="entity-wiki-pending"
        />

        <template v-if="page?.currentRevision">
          <div
            class="rounded-xl border border-default bg-default/40 p-4"
            data-testid="entity-wiki-content"
          >
            <div class="wiki-content" v-html="page.currentRevision.html" />
          </div>

          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-default/60 pt-3 text-xs text-muted">
            <span v-if="page.lastEditor">
              {{ t('wiki.lastEditedBy', { name: page.lastEditor.name }) }}
            </span>
            <span>{{ t('wiki.updatedAt', { date: formatDate(page.updatedAt) }) }}</span>
            <span>{{ t('wiki.revisionsCount', { count: page.revisionsCount }) }}</span>
          </div>
          <div v-if="page.contributors.length" class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="text-muted">{{ t('wiki.contributors') }}：</span>
            <UBadge
              v-for="contributor in page.contributors"
              :key="contributor.id ?? contributor.name"
              color="neutral"
              variant="soft"
              size="sm"
              data-testid="entity-wiki-contributor"
            >
              {{ contributor.name }} · {{ contributor.edits }}
            </UBadge>
          </div>
        </template>

        <div
          v-else
          class="flex flex-col items-center gap-3 rounded-xl border border-dashed border-default px-4 py-8 text-center"
          data-testid="entity-wiki-empty"
        >
          <UIcon name="i-tabler-book-2" class="size-9 text-muted" />
          <div>
            <p class="font-medium text-highlighted">{{ t('wiki.emptyTitle') }}</p>
            <p class="mt-1 text-sm text-muted">{{ t('wiki.emptyDescription') }}</p>
          </div>
          <UButton
            v-if="canEdit"
            icon="i-tabler-plus"
            size="sm"
            data-testid="entity-wiki-create"
            @click="editorOpen = true"
          >
            {{ t('wiki.create') }}
          </UButton>
        </div>
      </template>
    </div>

    <WikiMarkdownEditor
      v-if="user"
      v-model:open="editorOpen"
      :entity-kind="entityKind"
      :entity-id="entityId"
      :locale="wikiLocale"
      :initial-content-md="editorInitialContent"
      :base-revision-id="editorBaseRevisionId"
      @saved="refreshPage"
    />
    <WikiHistoryDialog
      v-if="user"
      v-model:open="historyOpen"
      :page-id="page?.id ?? null"
      :is-admin="isAdmin"
      :context-label="page?.entity.title"
      @reverted="refreshPage"
    />
  </UCard>
</template>
