<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  createCommunityReview,
  fetchCommunityReviews,
  updateCommunityReview,
  type CommunityRealm,
  type CommunityReviewDto,
  type CommunityTargetKind,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CommunityLikeButton from '@/components/CommunityLikeButton.vue'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { communityErrorMessage, formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const MAX_LENGTH = 300

const props = defineProps<{
  targetKind: CommunityTargetKind
  targetId: string
  targetName?: string
}>()

const { t, locale } = useI18n()
const route = useRoute()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const page = ref(1)
watch(
  () => [props.targetKind, props.targetId],
  () => {
    page.value = 1
    editing.value = false
    body.value = ''
    submitError.value = ''
  },
)

const reviewsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.reviews(
      realm.value,
      apiLang.value,
      props.targetKind,
      props.targetId,
      page.value,
    ),
  ),
  queryFn: () =>
    fetchCommunityReviews({
      realm: realm.value,
      lang: apiLang.value,
      targetKind: props.targetKind,
      targetId: props.targetId,
      sort: 'new',
      page: page.value,
    }),
  placeholderData: keepPreviousData,
  retry: 1,
})

const reviews = computed(() => reviewsQuery.data.value?.items ?? [])
const myReview = computed<CommunityReviewDto | null>(
  () => reviewsQuery.data.value?.myReview ?? null,
)
const otherReviews = computed(() =>
  reviews.value.filter((item) => !myReview.value || item.id !== myReview.value.id),
)

watch(
  () => reviewsQuery.data.value,
  (value) => {
    if (value && page.value > value.totalPages) page.value = value.totalPages
  },
)

const editing = ref(false)
const body = ref('')
const submitting = ref(false)
const submitError = ref('')
const initializedReviewId = ref<string | null>(null)

watch(
  myReview,
  (value) => {
    if (value && initializedReviewId.value !== value.id) {
      initializedReviewId.value = value.id
      body.value = value.body
    }
    if (!value) {
      initializedReviewId.value = null
    }
  },
  { immediate: true },
)

const charCount = computed(() => Array.from(body.value).length)
const canEditOwn = computed(() => Boolean(myReview.value && myReview.value.status !== 'hidden'))
const showForm = computed(
  () => Boolean(user.value) && (editing.value || !myReview.value),
)

const loginLink = computed(() => ({
  name: 'login',
  query: { redirect: route.fullPath },
}))

function startEdit() {
  if (!myReview.value || myReview.value.status === 'hidden') return
  body.value = myReview.value.body
  submitError.value = ''
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  body.value = myReview.value?.body ?? ''
  submitError.value = ''
}

async function submit() {
  if (submitting.value || !user.value) return
  const trimmed = body.value.trim()
  submitError.value = ''
  if (!trimmed) {
    submitError.value = t('community.shortReviews.bodyRequired')
    return
  }
  if (charCount.value > MAX_LENGTH) {
    submitError.value = t('community.errors.REVIEW_INVALID')
    return
  }
  submitting.value = true
  try {
    if (myReview.value) {
      await updateCommunityReview(myReview.value.id, { body: trimmed }, { lang: apiLang.value })
      toast.add({ title: t('community.shortReviews.updated'), color: 'success' })
    } else {
      await createCommunityReview(
        {
          realm: realm.value,
          targetKind: props.targetKind,
          targetId: props.targetId,
          body: trimmed,
        },
        { lang: apiLang.value },
      )
      toast.add({ title: t('community.shortReviews.created'), color: 'success' })
    }
    editing.value = false
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    submitError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    submitting.value = false
  }
}

function statusColor(status: string): 'success' | 'warning' | 'error' | 'neutral' {
  if (status === 'approved') return 'success'
  if (status === 'pending') return 'warning'
  if (status === 'rejected') return 'error'
  return 'neutral'
}
</script>

<template>
  <section
    class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
    data-testid="entity-short-reviews"
  >
    <div>
      <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
        <UIcon name="i-tabler-message-2" class="size-5 text-primary" />
        {{ t('community.shortReviews.cardTitle') }}
      </h2>
      <p class="mt-0.5 text-sm text-muted">{{ t('community.shortReviews.subtitle') }}</p>
    </div>

    <div v-if="myReview" class="rounded-xl border border-default bg-default/60 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <UBadge :color="statusColor(myReview.status)" variant="soft" size="sm">
            {{ t(`community.status.${myReview.status}`) }}
          </UBadge>
          <span class="text-xs text-muted">
            {{ t('community.detail.by', { name: myReview.author.name }) }} ·
            {{ formatCommunityDate(myReview.updatedAt, locale) }}
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="canEditOwn && !editing"
            size="xs"
            variant="outline"
            color="neutral"
            icon="i-tabler-pencil"
            data-testid="short-review-edit"
            @click="startEdit"
          >
            {{ t('community.shortReviews.edit') }}
          </UButton>
          <CommunityLikeButton
            v-if="myReview.status === 'approved'"
            target-type="review"
            :target-id="myReview.id"
            :like-count="myReview.likeCount"
            :liked-by-me="myReview.likedByMe"
            :is-own="true"
            size="xs"
          />
        </div>
      </div>
      <p class="mt-2 text-sm whitespace-pre-wrap break-words text-toned">{{ myReview.body }}</p>
      <p v-if="myReview.status === 'pending'" class="mt-2 text-xs text-warning">
        {{ t('community.shortReviews.myPending') }}
      </p>
      <p v-else-if="myReview.status === 'rejected'" class="mt-2 text-xs text-error">
        {{ t('community.shortReviews.myRejected') }}
      </p>
      <p v-else-if="myReview.status === 'hidden'" class="mt-2 text-xs text-error">
        {{ t('community.mine.hiddenNote') }}
      </p>
      <p v-if="myReview.reviewNote" class="mt-1 text-xs text-muted">
        {{ t('community.shortReviews.reviewNote') }}：{{ myReview.reviewNote }}
      </p>
    </div>

    <div
      v-if="!user"
      class="flex flex-col gap-3 rounded-xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="text-sm text-muted">{{ t('community.shortReviews.loginTitle') }}</p>
      <UButton :to="loginLink" size="sm" icon="i-tabler-login">
        {{ t('community.shortReviews.loginAction') }}
      </UButton>
    </div>

    <form
      v-else-if="showForm"
      class="space-y-2 rounded-xl border border-default bg-default/60 p-3"
      data-testid="short-review-form"
      @submit.prevent="submit"
    >
      <textarea
        v-model="body"
        rows="3"
        :placeholder="t('community.shortReviews.placeholder')"
        class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition placeholder:text-muted focus:border-primary"
        data-testid="short-review-input"
      />
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span
          class="text-xs"
          :class="charCount > MAX_LENGTH ? 'text-error' : 'text-muted'"
          data-testid="short-review-count"
        >
          {{ t('community.shortReviews.charCount', { count: charCount, max: MAX_LENGTH }) }}
        </span>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="myReview"
            type="button"
            size="sm"
            variant="outline"
            color="neutral"
            @click="cancelEdit"
          >
            {{ t('community.shortReviews.cancel') }}
          </UButton>
          <UButton
            type="submit"
            size="sm"
            :loading="submitting"
            :disabled="charCount > MAX_LENGTH"
            data-testid="short-review-submit"
          >
            {{ myReview ? t('community.shortReviews.save') : t('community.shortReviews.submit') }}
          </UButton>
        </div>
      </div>
      <p v-if="submitError" class="text-xs text-error" data-testid="short-review-error">
        {{ submitError }}
      </p>
    </form>

    <div v-if="reviewsQuery.isPending.value" class="space-y-2">
      <div v-for="n in 2" :key="n" class="h-20 animate-pulse rounded-xl bg-elevated/60" />
    </div>
    <div
      v-else-if="reviewsQuery.isError.value"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/30 bg-error/5 p-3"
    >
      <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
      <UButton size="xs" variant="outline" color="neutral" @click="reviewsQuery.refetch()">
        {{ t('common.retry') }}
      </UButton>
    </div>
    <p
      v-else-if="otherReviews.length === 0 && !myReview"
      class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
      data-testid="short-reviews-empty"
    >
      {{ t('community.shortReviews.empty') }}
    </p>
    <div v-else-if="otherReviews.length > 0" class="space-y-3" data-testid="short-reviews-list">
      <article
        v-for="review in otherReviews"
        :key="review.id"
        class="rounded-xl border border-default bg-default/60 p-3"
        :data-testid="`short-review-${review.id}`"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs text-muted">
            {{ t('community.detail.by', { name: review.author.name }) }} ·
            {{ formatCommunityDate(review.publishedAt ?? review.updatedAt, locale) }}
          </span>
          <div class="flex items-center gap-1">
            <CommunityLikeButton
              target-type="review"
              :target-id="review.id"
              :like-count="review.likeCount"
              :liked-by-me="review.likedByMe"
              :is-own="review.isOwn"
              size="xs"
            />
            <CommunityReportForm
              v-if="user && !review.isOwn"
              target-type="review"
              :target-id="review.id"
              :realm="realm"
              test-id-prefix="report-review"
            />
          </div>
        </div>
        <p class="mt-2 text-sm whitespace-pre-wrap break-words text-toned">{{ review.body }}</p>
      </article>
    </div>

    <DatabasePagination
      v-if="reviewsQuery.data.value"
      :page="reviewsQuery.data.value.page"
      :total-pages="reviewsQuery.data.value.totalPages"
      @update:page="page = $event"
    />
  </section>
</template>
