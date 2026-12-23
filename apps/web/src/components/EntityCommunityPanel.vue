<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  fetchCommunityBuilds,
  fetchCommunityGuides,
  type CommunityRealm,
  type CommunityTargetKind,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityComments from '@/components/CommunityComments.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

type PanelTab = 'builds' | 'guides' | 'comments'

const props = withDefaults(
  defineProps<{
    targetKind: CommunityTargetKind
    targetId: string
    targetName?: string
    canBuild?: boolean
  }>(),
  { targetName: '', canBuild: false },
)

const { t, locale } = useI18n()
const route = useRoute()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const activeTab = ref<PanelTab>(props.canBuild ? 'builds' : 'guides')
const buildsPage = ref(1)
const guidesPage = ref(1)

const inReviews = computed(() => activeTab.value !== 'builds')
const panelTitle = computed(() =>
  props.canBuild ? t('community.entity.titleWithBuilds') : t('community.entity.title'),
)
const panelSubtitle = computed(() =>
  props.canBuild ? t('community.entity.subtitleWithBuilds') : t('community.entity.subtitle'),
)
const loginDescription = computed(() =>
  props.canBuild
    ? t('community.entity.loginDescriptionWithBuilds')
    : t('community.entity.loginDescription'),
)

watch(
  () => [props.targetKind, props.targetId, props.canBuild],
  () => {
    activeTab.value = props.canBuild ? 'builds' : 'guides'
    buildsPage.value = 1
    guidesPage.value = 1
  },
)

const buildsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.builds(realm.value, apiLang.value, {
      targetId: props.targetId,
      page: buildsPage.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityBuilds({
      realm: realm.value,
      lang: apiLang.value,
      targetId: props.targetId,
      page: buildsPage.value,
    }),
  enabled: computed(
    () => Boolean(user.value) && props.canBuild && activeTab.value === 'builds',
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})

const guidesQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.guides(realm.value, apiLang.value, {
      targetKind: props.targetKind,
      targetId: props.targetId,
      page: guidesPage.value,
    }),
  ),
  queryFn: () =>
    fetchCommunityGuides({
      realm: realm.value,
      lang: apiLang.value,
      targetKind: props.targetKind,
      targetId: props.targetId,
      page: guidesPage.value,
    }),
  enabled: computed(() => Boolean(user.value) && activeTab.value === 'guides'),
  placeholderData: keepPreviousData,
  retry: 1,
})

watch(
  () => buildsQuery.data.value,
  (value) => {
    if (value && buildsPage.value > value.totalPages) buildsPage.value = value.totalPages
  },
)

watch(
  () => guidesQuery.data.value,
  (value) => {
    if (value && guidesPage.value > value.totalPages) guidesPage.value = value.totalPages
  },
)

const buildItems = computed(() => buildsQuery.data.value?.items ?? [])
const guideItems = computed(() => guidesQuery.data.value?.items ?? [])

const guideNewLink = computed(() => ({
  name: 'community-guide-new',
  query: {
    targetKind: props.targetKind,
    targetId: props.targetId,
    targetName: props.targetName || props.targetId,
  },
}))
</script>

<template>
  <section
    class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
    data-testid="entity-community-panel"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
          <UIcon name="i-lucide-message-square-text" class="size-5 text-primary" />
          {{ panelTitle }}
        </h2>
        <p class="mt-0.5 text-sm text-muted">{{ panelSubtitle }}</p>
      </div>
    </div>

    <div v-if="sessionPending" class="space-y-3" data-testid="entity-community-loading">
      <div class="h-9 w-48 animate-pulse rounded-lg bg-elevated/60" />
      <div class="h-24 animate-pulse rounded-xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="entity-community-guest"
    >
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
        >
          <UIcon name="i-lucide-lock-keyhole" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('community.entity.loginTitle') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ loginDescription }}</p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          size="sm"
          icon="i-lucide-log-in"
          data-testid="entity-community-login"
        >
          {{ t('community.entity.login') }}
        </UButton>
        <UButton
          :to="{ name: 'register', query: { redirect: route.fullPath } }"
          size="sm"
          variant="outline"
          color="neutral"
          data-testid="entity-community-register"
        >
          {{ t('community.entity.register') }}
        </UButton>
      </div>
    </div>

    <template v-else>
      <div
        v-if="canBuild"
        class="flex flex-wrap items-center gap-1 border-b border-default pb-3"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'builds'"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="
            activeTab === 'builds'
              ? 'bg-primary/15 text-primary'
              : 'text-muted hover:bg-elevated hover:text-highlighted'
          "
          data-testid="entity-community-tab-builds"
          @click="activeTab = 'builds'"
        >
          {{ t('community.entity.tabBuilds') }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="inReviews"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="
            inReviews
              ? 'bg-primary/15 text-primary'
              : 'text-muted hover:bg-elevated hover:text-highlighted'
          "
          data-testid="entity-community-tab-reviews"
          @click="activeTab = 'guides'"
        >
          {{ t('community.entity.tabReviews') }}
        </button>
      </div>

      <div v-if="activeTab === 'builds' && canBuild" data-testid="entity-community-builds">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-medium text-highlighted">
            {{ t('community.entity.tabBuilds') }}
          </p>
          <UButton
            :to="{ name: 'community-build-new', query: { target: targetId } }"
            size="sm"
            icon="i-lucide-plus"
            data-testid="entity-community-new-build"
          >
            {{ t('community.entity.newBuild') }}
          </UButton>
        </div>

        <div v-if="buildsQuery.isPending.value" class="space-y-3">
          <div v-for="n in 2" :key="n" class="h-20 animate-pulse rounded-xl bg-elevated/60" />
        </div>
        <div
          v-else-if="buildsQuery.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
        >
          <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            @click="buildsQuery.refetch()"
          >
            {{ t('common.retry') }}
          </UButton>
        </div>
        <p
          v-else-if="buildItems.length === 0"
          class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
          data-testid="entity-community-empty-builds"
        >
          {{ t('community.entity.emptyBuilds') }}
        </p>
        <div v-else class="grid gap-3 md:grid-cols-2">
          <RouterLink
            v-for="build in buildItems"
            :key="build.id"
            :to="{ name: 'community-build-detail', params: { id: build.id } }"
            class="group rounded-xl border border-default bg-default/60 p-3 transition hover:border-primary/50"
            :data-testid="`entity-build-card-${build.id}`"
          >
            <div class="flex items-start gap-3">
              <CatalogImage
                :src="build.targetImageUrl"
                :alt="build.targetName"
                class="size-12 shrink-0"
                icon="i-lucide-shield"
              />
              <div class="min-w-0">
                <p class="truncate font-medium text-highlighted group-hover:text-primary">
                  {{ build.title }}
                </p>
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
          </RouterLink>
        </div>
        <DatabasePagination
          v-if="buildsQuery.data.value"
          class="mt-4"
          :page="buildsQuery.data.value.page"
          :total-pages="buildsQuery.data.value.totalPages"
          @update:page="buildsPage = $event"
        />
      </div>

      <div v-else data-testid="entity-community-reviews">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
          <div class="flex flex-wrap items-center gap-1" role="tablist">
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'guides'"
              class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
              :class="
                activeTab === 'guides'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted hover:bg-elevated hover:text-highlighted'
              "
              data-testid="entity-community-tab-guides"
              @click="activeTab = 'guides'"
            >
              {{ t('community.entity.tabGuides') }}
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'comments'"
              class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
              :class="
                activeTab === 'comments'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted hover:bg-elevated hover:text-highlighted'
              "
              data-testid="entity-community-tab-comments"
              @click="activeTab = 'comments'"
            >
              {{ t('community.entity.tabComments') }}
            </button>
          </div>

          <UButton
            v-if="activeTab === 'guides'"
            :to="guideNewLink"
            size="sm"
            icon="i-lucide-pen-line"
            data-testid="entity-community-new-guide"
          >
            {{ t('community.entity.newGuide') }}
          </UButton>
        </div>

        <div v-if="activeTab === 'guides'" class="mt-3" data-testid="entity-community-guides">
          <div v-if="guidesQuery.isPending.value" class="space-y-3">
            <div v-for="n in 2" :key="n" class="h-20 animate-pulse rounded-xl bg-elevated/60" />
          </div>
          <div
            v-else-if="guidesQuery.isError.value"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
          >
            <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
            <UButton
              size="xs"
              variant="outline"
              color="neutral"
              @click="guidesQuery.refetch()"
            >
              {{ t('common.retry') }}
            </UButton>
          </div>
          <p
            v-else-if="guideItems.length === 0"
            class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
            data-testid="entity-community-empty-guides"
          >
            {{ t('community.entity.emptyGuides') }}
          </p>
          <div v-else class="grid gap-3 md:grid-cols-2">
            <RouterLink
              v-for="guide in guideItems"
              :key="guide.id"
              :to="{ name: 'community-guide-detail', params: { id: guide.id } }"
              class="group rounded-xl border border-default bg-default/60 p-3 transition hover:border-primary/50"
              :data-testid="`entity-guide-card-${guide.id}`"
            >
              <p class="line-clamp-1 font-medium text-highlighted group-hover:text-primary">
                {{ guide.title }}
              </p>
              <p class="mt-0.5 text-xs text-muted">
                {{ t('community.card.by', { name: guide.author.name }) }} ·
                {{ formatCommunityDate(guide.updatedAt, locale) }}
              </p>
              <p class="mt-2 line-clamp-2 whitespace-pre-line text-sm text-toned">
                {{ guide.body }}
              </p>
            </RouterLink>
          </div>
          <DatabasePagination
            v-if="guidesQuery.data.value"
            class="mt-4"
            :page="guidesQuery.data.value.page"
            :total-pages="guidesQuery.data.value.totalPages"
            @update:page="guidesPage = $event"
          />
        </div>

        <div v-else class="mt-3">
          <CommunityComments :target-kind="targetKind" :target-id="targetId" />
        </div>
      </div>
    </template>
  </section>
</template>
