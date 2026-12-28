<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  fetchCommunityGuides,
  type CommunityRealm,
  type CommunityTargetKind,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CommunityLikeButton from '@/components/CommunityLikeButton.vue'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  targetKind: CommunityTargetKind
  targetId: string
  targetName?: string
}>()

const { t, locale } = useI18n()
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
  },
)

const guidesQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.guides(realm.value, apiLang.value, {
      targetKind: props.targetKind,
      targetId: props.targetId,
      sort: 'new',
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityGuides({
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

const guides = computed(() => guidesQuery.data.value?.items ?? [])
watch(
  () => guidesQuery.data.value,
  (value) => {
    if (value && page.value > value.totalPages) page.value = value.totalPages
  },
)

const guideQuery = computed(() => ({
  targetKind: props.targetKind,
  targetId: props.targetId,
  targetName: props.targetName || props.targetId,
}))
const newGuideLink = computed(() => {
  if (user.value) return { name: 'community-guide-new', query: guideQuery.value }
  const params = new URLSearchParams(guideQuery.value)
  return {
    name: 'login',
    query: { redirect: `/community/guides/new?${params.toString()}` },
  }
})
</script>

<template>
  <section
    class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
    data-testid="entity-guides"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
          <UIcon name="i-tabler-external-link" class="size-5 text-primary" />
          {{ t('community.guides.cardTitle') }}
        </h2>
        <p class="mt-0.5 text-sm text-muted">{{ t('community.guides.subtitle') }}</p>
      </div>
      <UButton
        :to="newGuideLink"
        size="sm"
        icon="i-tabler-pencil"
        data-testid="entity-guide-new"
      >
        {{ user ? t('community.guides.new') : t('community.guides.loginAction') }}
      </UButton>
    </div>

    <div v-if="guidesQuery.isPending.value" class="space-y-2">
      <div v-for="n in 2" :key="n" class="h-24 animate-pulse rounded-xl bg-elevated/60" />
    </div>
    <div
      v-else-if="guidesQuery.isError.value"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/30 bg-error/5 p-3"
    >
      <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
      <UButton size="xs" variant="outline" color="neutral" @click="guidesQuery.refetch()">
        {{ t('common.retry') }}
      </UButton>
    </div>
    <p
      v-else-if="guides.length === 0"
      class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
      data-testid="entity-guides-empty"
    >
      {{ t('community.guides.empty') }}
    </p>
    <div v-else class="space-y-3" data-testid="entity-guides-list">
      <article
        v-for="guide in guides"
        :key="guide.id"
        class="rounded-xl border border-default bg-default/60 p-3"
        :data-testid="`entity-guide-card-${guide.id}`"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <RouterLink
              :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
              class="font-medium text-highlighted hover:text-primary"
            >
              {{ guide.title }}
            </RouterLink>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{{ t('community.guides.authorLabel') }}：{{ guide.authorName }}</span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t(`community.guides.declaration${guide.declaration === 'creator' ? 'Creator' : 'Recommender'}`) }}
              </span>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <CommunityLikeButton
              target-type="guide"
              :target-id="guide.id"
              :like-count="guide.likeCount"
              :liked-by-me="guide.likedByMe"
              :is-own="guide.isOwn"
              size="xs"
            />
            <CommunityReportForm
              v-if="user && !guide.isOwn"
              target-type="guide"
              :target-id="guide.id"
              :realm="realm"
              test-id-prefix="report-guide"
            />
          </div>
        </div>
        <p class="mt-2 text-sm whitespace-pre-line text-toned">{{ guide.summary }}</p>
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <a
            :href="guide.url"
            target="_blank"
            rel="noopener noreferrer nofollow"
            class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            data-testid="entity-guide-link"
          >
            <UIcon name="i-tabler-external-link" class="size-3.5" />
            {{ t('community.guides.openExternal') }}
          </a>
          <span class="text-xs text-muted">
            {{ t('community.detail.by', { name: guide.author.name }) }} ·
            {{ formatCommunityDate(guide.publishedAt ?? guide.updatedAt, locale) }}
          </span>
        </div>
      </article>
    </div>

    <DatabasePagination
      v-if="guidesQuery.data.value"
      :page="guidesQuery.data.value.page"
      :total-pages="guidesQuery.data.value.totalPages"
      @update:page="page = $event"
    />
  </section>
</template>
