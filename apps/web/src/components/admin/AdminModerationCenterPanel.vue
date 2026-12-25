<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { communityKeys, fetchAdminCommunityModerationStats } from '@/api/community'
import { fetchAdminWikiRevisionStats, wikiKeys } from '@/api/wiki'
import AdminCommunityModerationPanel from '@/components/admin/AdminCommunityModerationPanel.vue'
import AdminModerationPanel from '@/components/admin/AdminModerationPanel.vue'
import AdminWikiPanel from '@/components/admin/AdminWikiPanel.vue'
import { usePreferencesStore } from '@/stores/preferences'

const SECTIONS = ['reports', 'reviews', 'guides', 'builds', 'wiki'] as const
type Section = (typeof SECTIONS)[number]

const LEGACY_SECTION_BY_TAB: Record<string, Section> = {
  moderation: 'reports',
  reviews: 'reviews',
  guides: 'guides',
  builds: 'builds',
  wiki: 'wiki',
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()

function parseSection(value: unknown): Section | null {
  if (typeof value !== 'string') return null
  return (SECTIONS as readonly string[]).includes(value) ? (value as Section) : null
}

const activeSection = computed<Section>(() => {
  const fromQuery = parseSection(route.query.section)
  if (fromQuery) return fromQuery
  if (typeof route.query.tab === 'string') {
    return LEGACY_SECTION_BY_TAB[route.query.tab] ?? 'reports'
  }
  return 'reports'
})

const communityStatsQuery = useQuery({
  queryKey: computed(() => communityKeys.adminStats(preferences.realm)),
  queryFn: () => fetchAdminCommunityModerationStats({ realm: preferences.realm }),
  retry: 1,
})

const wikiStatsQuery = useQuery({
  queryKey: computed(() => wikiKeys.adminStats()),
  queryFn: fetchAdminWikiRevisionStats,
  retry: 1,
})

const communityStats = computed(() => communityStatsQuery.data.value ?? null)
const wikiStats = computed(() => wikiStatsQuery.data.value ?? null)

const sectionTabs = computed<Array<{ key: Section; label: string; icon: string; pending?: number }>>(
  () => [
    {
      key: 'reports',
      label: t('adminCenter.reviewCenter.sections.reports'),
      icon: 'i-tabler-flag-3',
      pending: communityStats.value?.reports.open,
    },
    {
      key: 'reviews',
      label: t('adminCenter.reviewCenter.sections.reviews'),
      icon: 'i-tabler-message-2',
      pending: communityStats.value?.reviews.pending,
    },
    {
      key: 'guides',
      label: t('adminCenter.reviewCenter.sections.guides'),
      icon: 'i-tabler-book-2',
      pending: communityStats.value?.guides.pending,
    },
    {
      key: 'builds',
      label: t('adminCenter.reviewCenter.sections.builds'),
      icon: 'i-tabler-adjustments',
      pending: communityStats.value?.builds.pending,
    },
    {
      key: 'wiki',
      label: t('adminCenter.reviewCenter.sections.wiki'),
      icon: 'i-tabler-notebook',
      pending: wikiStats.value?.pending,
    },
  ],
)

const statsFailed = computed(
  () => communityStatsQuery.isError.value || wikiStatsQuery.isError.value,
)

async function selectSection(section: Section) {
  if (section === activeSection.value) return
  await router.replace({
    query: { ...route.query, tab: 'moderation', section },
  })
}
</script>

<template>
  <div class="space-y-5" data-testid="admin-moderation-center-panel">
    <div>
      <h2 class="text-lg font-semibold text-highlighted">
        {{ t('adminCenter.reviewCenter.title') }}
      </h2>
      <p class="mt-1 text-sm text-muted">{{ t('adminCenter.reviewCenter.subtitle') }}</p>
    </div>

    <div
      class="flex gap-1.5 overflow-x-auto rounded-xl border border-default bg-elevated/20 p-1.5"
      role="tablist"
      :aria-label="t('adminCenter.reviewCenter.title')"
    >
      <button
        v-for="tab in sectionTabs"
        :key="tab.key"
        type="button"
        role="tab"
        class="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors"
        :class="
          activeSection === tab.key
            ? 'bg-primary/10 text-primary'
            : 'text-toned hover:bg-elevated/80 hover:text-highlighted'
        "
        :aria-selected="activeSection === tab.key ? 'true' : 'false'"
        :data-testid="`admin-review-section-${tab.key}`"
        @click="selectSection(tab.key)"
      >
        <UIcon :name="tab.icon" class="size-4 shrink-0" />
        <span>{{ tab.label }}</span>
        <span
          v-if="tab.pending !== undefined"
          class="rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums"
          :class="
            tab.pending > 0
              ? 'bg-warning/15 text-warning'
              : 'bg-elevated text-muted'
          "
        >
          {{ tab.pending }}
        </span>
      </button>
    </div>

    <UAlert
      v-if="statsFailed"
      color="warning"
      variant="subtle"
      :description="t('adminCenter.reviewCenter.statsFailed')"
    />

    <AdminModerationPanel
      v-if="activeSection === 'reports'"
      :stats="communityStats?.reports ?? null"
    />
    <AdminCommunityModerationPanel
      v-else-if="activeSection === 'reviews'"
      key="reviews"
      mode="reviews"
      :stats="communityStats?.reviews ?? null"
    />
    <AdminCommunityModerationPanel
      v-else-if="activeSection === 'guides'"
      key="guides"
      mode="guides"
      :stats="communityStats?.guides ?? null"
    />
    <AdminCommunityModerationPanel
      v-else-if="activeSection === 'builds'"
      key="builds"
      mode="builds"
      :stats="communityStats?.builds ?? null"
    />
    <AdminWikiPanel v-else :stats="wikiStats" />
  </div>
</template>
