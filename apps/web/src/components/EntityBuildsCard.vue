<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  fetchCommunityBuilds,
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildPreviewModal from '@/components/CommunityBuildPreviewModal.vue'
import CommunityLikeButton from '@/components/CommunityLikeButton.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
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
const previewId = ref<string | null>(null)
watch(
  () => props.targetId,
  () => {
    page.value = 1
    previewId.value = null
  },
)

const buildsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.builds(realm.value, apiLang.value, {
      targetId: props.targetId,
      sort: 'new',
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityBuilds({
      realm: realm.value,
      lang: apiLang.value,
      targetId: props.targetId,
      sort: 'new',
      page: page.value,
    }),
  placeholderData: keepPreviousData,
  retry: 1,
})

const builds = computed(() => buildsQuery.data.value?.items ?? [])
watch(
  () => buildsQuery.data.value,
  (value) => {
    if (value && page.value > value.totalPages) page.value = value.totalPages
  },
)

const createLink = computed(() =>
  user.value
    ? { name: 'community-build-new', query: { target: props.targetId } }
    : {
        name: 'login',
        query: { redirect: `/community/builds/new?target=${encodeURIComponent(props.targetId)}` },
      },
)
</script>

<template>
  <section
    class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
    data-testid="entity-builds"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
          <UIcon name="i-tabler-adjustments" class="size-5 text-primary" />
          {{ t('community.builds.cardTitle') }}
        </h2>
        <p class="mt-0.5 text-sm text-muted">{{ t('community.builds.subtitle') }}</p>
      </div>
      <UButton
        :to="createLink"
        size="sm"
        icon="i-tabler-plus"
        data-testid="entity-build-start"
      >
        {{ t('community.builds.start') }}
      </UButton>
    </div>

    <div v-if="buildsQuery.isPending.value" class="grid gap-3 md:grid-cols-2">
      <div v-for="n in 2" :key="n" class="h-24 animate-pulse rounded-xl bg-elevated/60" />
    </div>
    <div
      v-else-if="buildsQuery.isError.value"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/30 bg-error/5 p-3"
    >
      <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
      <UButton size="xs" variant="outline" color="neutral" @click="buildsQuery.refetch()">
        {{ t('common.retry') }}
      </UButton>
    </div>
    <p
      v-else-if="builds.length === 0"
      class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
      data-testid="entity-builds-empty"
    >
      {{ t('community.builds.empty') }}
    </p>
    <div v-else class="grid gap-3 md:grid-cols-2" data-testid="entity-builds-list">
      <div
        v-for="build in builds"
        :key="build.id"
        role="button"
        tabindex="0"
        class="group cursor-pointer rounded-xl border border-default bg-default/60 p-3 transition hover:border-primary/50"
        :data-testid="`entity-build-card-${build.id}`"
        @click="previewId = build.id"
        @keydown.enter="previewId = build.id"
      >
        <div class="flex items-start gap-3">
          <CatalogImage
            :src="build.targetImageUrl"
            :alt="build.targetName"
            class="size-12 shrink-0"
            icon="i-tabler-shield"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-start justify-between gap-2">
              <p class="truncate font-medium text-highlighted group-hover:text-primary">
                {{ build.title }}
              </p>
              <CommunityLikeButton
                target-type="build"
                :target-id="build.id"
                :like-count="build.likeCount"
                :liked-by-me="build.likedByMe"
                :is-own="build.isOwn"
                size="xs"
              />
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ t('community.card.by', { name: build.author.name }) }} ·
              {{ formatCommunityDate(build.updatedAt, locale) }}
            </p>
            <div class="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted">
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.mods', { count: build.summary.modCount }) }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{
                  t('community.card.capacity', {
                    used: build.summary.capacityUsed,
                    max: build.summary.capacityMax,
                  })
                }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.forma', { count: build.summary.formaCount }) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <DatabasePagination
      v-if="buildsQuery.data.value"
      :page="buildsQuery.data.value.page"
      :total-pages="buildsQuery.data.value.totalPages"
      @update:page="page = $event"
    />
  </section>

  <CommunityBuildPreviewModal :build-id="previewId" @close="previewId = null" />
</template>
