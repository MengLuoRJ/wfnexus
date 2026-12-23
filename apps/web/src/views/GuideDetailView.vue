<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  deleteCommunityGuide,
  fetchCommunityGuide,
  getCommunityErrorInfo,
  type CommunityGuideStatus,
  type CommunityRealm,
  type CommunityTargetKind,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityComments from '@/components/CommunityComments.vue'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import {
  communityErrorMessage,
  entityRouteForTarget,
  formatCommunityDate,
} from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const id = computed(() => {
  const value = route.params.id
  return typeof value === 'string' ? value.trim() : ''
})

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const guideQuery = useQuery({
  queryKey: computed(() => communityKeys.guide(realm.value, apiLang.value, id.value)),
  queryFn: () => fetchCommunityGuide(id.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && Boolean(id.value)),
  retry: 1,
})
const guide = computed(() => guideQuery.data.value ?? null)

const owner = computed(
  () =>
    Boolean(guide.value) &&
    (guide.value?.isOwn === true ||
      (Boolean(user.value) && user.value?.id === guide.value?.author.id)),
)
const locked = computed(() => guide.value?.status === 'hidden')
const showReport = computed(
  () => Boolean(guide.value && guide.value.status === 'published' && !owner.value),
)

const pageTitle = computed(() =>
  guide.value
    ? `${guide.value.title} · ${t('community.title')}`
    : t('meta.communityTitle'),
)
useHead({ title: pageTitle })

function statusClass(status: CommunityGuideStatus): string {
  if (status === 'published') return 'bg-success/15 text-success'
  if (status === 'draft') return 'bg-warning/15 text-warning'
  return 'bg-error/15 text-error'
}

function statusLabel(status: CommunityGuideStatus): string {
  return t(`community.status.${status}`)
}

function targetKindLabel(kind: CommunityTargetKind): string {
  return t(`community.targetKinds.${kind}`)
}

function targetKindIcon(kind: CommunityTargetKind): string {
  if (kind === 'item') return 'i-lucide-package'
  if (kind === 'mod') return 'i-lucide-sparkles'
  if (kind === 'resource') return 'i-lucide-boxes'
  return 'i-lucide-book-open'
}

const targetLink = computed(() =>
  guide.value
    ? entityRouteForTarget({ kind: guide.value.target.kind, id: guide.value.target.id })
    : { name: 'community' as const },
)

const deleting = ref(false)
const actionError = ref('')

async function removeGuide() {
  if (!guide.value || deleting.value) return
  deleting.value = true
  actionError.value = ''
  try {
    await deleteCommunityGuide(guide.value.id)
    toast.add({ title: t('community.editor.toast.guideDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community' })
  } catch (error) {
    actionError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    deleting.value = false
  }
}

const errorInfo = computed(() => getCommunityErrorInfo(guideQuery.error.value))
const isNotFound = computed(
  () => errorInfo.value.status === 404 || errorInfo.value.code === 'GUIDE_NOT_FOUND',
)
</script>

<template>
  <div class="space-y-6" data-testid="guide-detail-page">
    <div>
      <RouterLink
        :to="{ name: 'community' }"
        class="inline-flex items-center gap-1 text-sm text-muted transition hover:text-highlighted"
      >
        <UIcon name="i-lucide-arrow-left" class="size-4" />
        {{ t('community.backToCommunity') }}
      </RouterLink>
    </div>

    <div v-if="sessionPending" class="space-y-4" data-testid="guide-detail-loading">
      <div class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-56 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="guide-detail-guest"
    >
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
        >
          <UIcon name="i-lucide-lock-keyhole" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('community.guestTitle') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('community.guestDescription') }}</p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          size="sm"
          icon="i-lucide-log-in"
        >
          {{ t('community.login') }}
        </UButton>
        <UButton
          :to="{ name: 'register', query: { redirect: route.fullPath } }"
          size="sm"
          variant="outline"
          color="neutral"
        >
          {{ t('community.register') }}
        </UButton>
      </div>
    </div>

    <div v-else-if="guideQuery.isPending.value" class="space-y-4">
      <div class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-56 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="isNotFound"
      class="rounded-2xl border border-default bg-elevated/20 p-6 text-center"
      data-testid="guide-not-found"
    >
      <UIcon name="i-lucide-file-question-mark" class="mx-auto size-8 text-muted" />
      <p class="mt-2 font-medium text-highlighted">{{ t('community.detail.notFoundTitle') }}</p>
      <p class="mt-1 text-sm text-muted">{{ t('community.detail.notFoundDescription') }}</p>
      <UButton :to="{ name: 'community' }" class="mt-4" size="sm" variant="outline" color="neutral">
        {{ t('community.backToCommunity') }}
      </UButton>
    </div>

    <div
      v-else-if="guideQuery.isError.value && !guide"
      class="rounded-2xl border border-error/40 bg-error/5 p-5"
      data-testid="guide-load-error"
    >
      <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
      <p class="mt-1 text-sm text-muted">
        {{ communityErrorMessage(guideQuery.error.value, (key) => t(key)) }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <UButton size="sm" variant="outline" color="neutral" @click="guideQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
        <UButton :to="{ name: 'community' }" size="sm" variant="outline" color="neutral">
          {{ t('community.backToCommunity') }}
        </UButton>
      </div>
    </div>

    <template v-else-if="guide">
      <article class="space-y-5 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="rounded-md px-2 py-0.5 text-xs font-medium"
                :class="statusClass(guide.status)"
                data-testid="guide-status-badge"
              >
                {{ statusLabel(guide.status) }}
              </span>
              <RouterLink
                :to="targetLink"
                class="inline-flex max-w-full items-center gap-1 truncate text-xs text-primary hover:underline"
              >
                <UIcon :name="targetKindIcon(guide.target.kind)" class="size-3.5 shrink-0" />
                <span class="truncate">
                  {{ targetKindLabel(guide.target.kind) }} · {{ guide.target.name }}
                </span>
              </RouterLink>
            </div>
            <h1
              class="mt-1.5 text-2xl font-semibold break-words text-highlighted"
              data-testid="guide-detail-title"
            >
              {{ guide.title }}
            </h1>
            <p class="mt-1 text-sm text-muted">
              {{ t('community.detail.by', { name: guide.author.name }) }} ·
              {{
                t('community.detail.publishedAt', {
                  date: formatCommunityDate(guide.createdAt, locale),
                })
              }}
              <template v-if="guide.updatedAt !== guide.createdAt">
                ·
                {{
                  t('community.detail.updatedAt', {
                    date: formatCommunityDate(guide.updatedAt, locale),
                  })
                }}
              </template>
            </p>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <template v-if="owner">
              <UButton
                v-if="!locked"
                :to="{ name: 'community-guide-edit', params: { id: guide.id } }"
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-pencil"
                data-testid="guide-edit-link"
              >
                {{ t('community.detail.edit') }}
              </UButton>
              <UButton
                v-else
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-pencil"
                disabled
                data-testid="guide-edit-link"
              >
                {{ t('community.detail.edit') }}
              </UButton>
              <UButton
                size="sm"
                variant="outline"
                color="error"
                icon="i-lucide-trash-2"
                :loading="deleting"
                data-testid="guide-delete"
                @click="removeGuide"
              >
                {{ t('community.detail.delete') }}
              </UButton>
            </template>
            <CommunityReportForm
              v-else-if="showReport"
              target-type="guide"
              :target-id="guide.id"
              :realm="realm"
              test-id-prefix="community-report-guide"
            />
          </div>
        </div>

        <div
          v-if="guide.status === 'draft'"
          class="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning"
          data-testid="guide-draft-notice"
        >
          {{ t('community.detail.draftNotice') }}
        </div>
        <div
          v-if="guide.status === 'hidden'"
          class="rounded-xl border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
          data-testid="guide-hidden-notice"
        >
          {{ t('community.detail.hiddenNotice') }}
        </div>
        <p v-if="actionError" class="text-sm text-error" data-testid="guide-action-error">
          {{ actionError }}
        </p>

        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section class="min-w-0 rounded-2xl border border-default bg-default/50 p-4">
            <p
              class="text-sm leading-relaxed whitespace-pre-line text-toned"
              data-testid="guide-body-text"
            >
              {{ guide.body }}
            </p>
          </section>

          <aside class="min-w-0 space-y-4">
            <section
              class="rounded-2xl border border-default bg-default/50 p-4"
              data-testid="guide-target-card"
            >
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('community.detail.targetKind') }}
              </h2>
              <div class="mt-3 flex items-center gap-3">
                <CatalogImage
                  :src="null"
                  :alt="guide.target.name"
                  class="size-12 shrink-0"
                  :icon="targetKindIcon(guide.target.kind)"
                />
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">{{ guide.target.name }}</p>
                  <p class="truncate text-xs text-muted">
                    {{ targetKindLabel(guide.target.kind) }}
                  </p>
                </div>
              </div>
              <UButton
                :to="targetLink"
                class="mt-3 w-full"
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-external-link"
                data-testid="guide-target-link"
              >
                {{ t('community.detail.viewTarget') }}
              </UButton>
            </section>
          </aside>
        </div>
      </article>

      <section
        v-if="guide.status === 'published'"
        class="rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
      >
        <CommunityComments target-kind="guide" :target-id="guide.id" :realm="realm" />
      </section>
      <p
        v-else
        class="rounded-2xl border border-dashed border-default p-4 text-sm text-muted"
        data-testid="guide-comments-unavailable"
      >
        {{ t('community.detail.commentsUnavailable') }}
      </p>
    </template>
  </div>
</template>
