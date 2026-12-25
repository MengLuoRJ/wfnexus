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
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CommunityLikeButton from '@/components/CommunityLikeButton.vue'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import { communityErrorMessage, entityRouteForTarget, formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const id = computed(() => (typeof route.params.id === 'string' ? route.params.id.trim() : ''))

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const guideQuery = useQuery({
  queryKey: computed(() => communityKeys.guide(realm.value, apiLang.value, id.value)),
  queryFn: () => fetchCommunityGuide(id.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(id.value)),
  retry: 1,
})
const guide = computed(() => guideQuery.data.value ?? null)
const owner = computed(() => Boolean(guide.value?.isOwn && user.value))
const locked = computed(() => guide.value?.status === 'hidden')

const errorInfo = computed(() => getCommunityErrorInfo(guideQuery.error.value))
const isNotFound = computed(
  () => errorInfo.value.status === 404 || errorInfo.value.code === 'GUIDE_NOT_FOUND',
)

const pageTitle = computed(() =>
  guide.value ? `${guide.value.title} · ${t('community.title')}` : t('meta.communityTitle'),
)
useHead({ title: pageTitle })

const targetLink = computed(() =>
  guide.value ? entityRouteForTarget({ kind: guide.value.target.kind, id: guide.value.target.id }) : undefined,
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
    await router.push({ name: 'community', query: { tab: 'guides' } })
  } catch (error) {
    actionError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    deleting.value = false
  }
}

function statusClass(status: string): string {
  if (status === 'approved') return 'bg-success/15 text-success'
  if (status === 'pending') return 'bg-warning/15 text-warning'
  return 'bg-error/15 text-error'
}
</script>

<template>
  <div class="space-y-6" data-testid="guide-detail-page">
    <div>
      <RouterLink
        :to="{ name: 'community', query: { tab: 'guides' } }"
        class="inline-flex items-center gap-1 text-sm text-muted transition hover:text-highlighted"
      >
        <UIcon name="i-tabler-arrow-left" class="size-4" />
        {{ t('community.backToCommunity') }}
      </RouterLink>
    </div>

    <div v-if="guideQuery.isPending.value" class="space-y-4">
      <div class="h-48 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="isNotFound"
      class="rounded-2xl border border-default bg-elevated/20 p-6 text-center"
      data-testid="guide-not-found"
    >
      <UIcon name="i-tabler-file-unknown" class="mx-auto size-8 text-muted" />
      <p class="mt-2 font-medium text-highlighted">{{ t('community.detail.notFoundTitle') }}</p>
      <p class="mt-1 text-sm text-muted">{{ t('community.detail.notFoundDescription') }}</p>
      <UButton :to="{ name: 'community', query: { tab: 'guides' } }" class="mt-4" size="sm" variant="outline" color="neutral">
        {{ t('community.backToCommunity') }}
      </UButton>
    </div>

    <div v-else-if="guideQuery.isError.value && !guide" class="rounded-2xl border border-error/40 bg-error/5 p-5">
      <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
      <p class="mt-1 text-sm text-muted">{{ communityErrorMessage(guideQuery.error.value, (key) => t(key)) }}</p>
    </div>

    <article v-else-if="guide" class="space-y-5 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-md px-2 py-0.5 text-xs font-medium" :class="statusClass(guide.status)" data-testid="guide-status-badge">
              {{ t(`community.status.${guide.status}`) }}
            </span>
            <RouterLink
              v-if="targetLink"
              :to="targetLink"
              class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              {{ t(`community.targetKinds.${guide.target.kind}`) }} · {{ guide.target.name }}
              <UIcon name="i-tabler-external-link" class="size-3.5" />
            </RouterLink>
          </div>
          <h1 class="mt-1.5 text-2xl font-semibold break-words text-highlighted">{{ guide.title }}</h1>
          <p class="mt-1 text-sm text-muted">
            {{ t('community.card.by', { name: guide.author.name }) }} ·
            {{ formatCommunityDate(guide.publishedAt ?? guide.updatedAt, locale) }}
          </p>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <CommunityLikeButton
            v-if="guide.status === 'approved'"
            target-type="guide"
            :target-id="guide.id"
            :like-count="guide.likeCount"
            :liked-by-me="guide.likedByMe"
            :is-own="guide.isOwn"
          />
          <template v-if="owner">
            <UButton
              v-if="!locked"
              :to="{ name: 'community-guide-edit', params: { id: guide.id } }"
              size="sm"
              variant="outline"
              color="neutral"
              icon="i-tabler-pencil"
            >
              {{ t('community.detail.edit') }}
            </UButton>
            <UButton
              size="sm"
              variant="outline"
              color="error"
              icon="i-tabler-trash"
              :loading="deleting"
              @click="removeGuide"
            >
              {{ t('community.detail.delete') }}
            </UButton>
          </template>
          <CommunityReportForm
            v-else-if="user && guide.status === 'approved'"
            target-type="guide"
            :target-id="guide.id"
            :realm="realm"
            test-id-prefix="report-guide-detail"
          />
        </div>
      </div>

      <div v-if="guide.status === 'pending'" class="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
        {{ t('community.guides.pendingNotice') }}
      </div>
      <div v-else-if="guide.status === 'rejected'" class="rounded-xl border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
        {{ t('community.guides.rejectedNotice') }}
      </div>
      <div v-else-if="guide.status === 'hidden'" class="rounded-xl border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
        {{ t('community.detail.hiddenNotice') }}
      </div>
      <p v-if="guide.reviewNote" class="text-xs text-muted">
        {{ t('community.shortReviews.reviewNote') }}：{{ guide.reviewNote }}
      </p>
      <p v-if="actionError" class="text-sm text-error">{{ actionError }}</p>

      <div class="grid gap-4 md:grid-cols-2">
        <section class="rounded-2xl border border-default bg-default/50 p-4">
          <h2 class="text-base font-semibold text-highlighted">{{ t('community.guides.summaryLabel') }}</h2>
          <p class="mt-2 text-sm whitespace-pre-line text-toned">{{ guide.summary }}</p>
        </section>
        <section class="space-y-3 rounded-2xl border border-default bg-default/50 p-4">
          <div>
            <p class="text-xs text-muted">{{ t('community.guides.authorLabel') }}</p>
            <p class="text-sm font-medium text-highlighted">{{ guide.authorName }}</p>
          </div>
          <div>
            <p class="text-xs text-muted">{{ t('community.guides.declarationLabel') }}</p>
            <p class="text-sm text-toned">
              {{ t(`community.guides.declaration${guide.declaration === 'creator' ? 'Creator' : 'Recommender'}`) }}
            </p>
          </div>
          <div>
            <p class="text-xs text-muted">{{ t('community.guides.urlLabel') }}</p>
            <a
              :href="guide.url"
              target="_blank"
              rel="noopener noreferrer nofollow"
              class="inline-flex items-center gap-1 break-all text-sm text-primary hover:underline"
              data-testid="guide-detail-link"
            >
              <UIcon name="i-tabler-external-link" class="size-3.5 shrink-0" />
              {{ guide.url }}
            </a>
          </div>
          <a
            :href="guide.url"
            target="_blank"
            rel="noopener noreferrer nofollow"
            class="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-inverted transition hover:bg-primary/90"
            data-testid="guide-detail-open"
          >
            <UIcon name="i-tabler-external-link" class="size-4" />
            {{ t('community.guides.openExternal') }}
          </a>
        </section>
      </div>
    </article>
  </div>
</template>
