<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  adminBuildAction,
  adminGuideAction,
  adminReviewAction,
  communityKeys,
  fetchAdminBuilds,
  fetchAdminGuides,
  fetchAdminReviews,
  type AdminCommunityBuildDto,
  type AdminCommunityGuideDto,
  type AdminCommunityReviewDto,
  type CommunityBuildDto,
  type CommunityBuildStats,
  type CommunityBuildStatus,
  type CommunityReviewStats,
  type CommunityReviewStatus,
} from '@/api/community'
import type { SubmissionAuditDto } from '@/api/audit'
import AdminSubmissionMeta from '@/components/admin/AdminSubmissionMeta.vue'
import { toWorldStateLang } from '@/api/worldstate'
import AdminStatCard from '@/components/admin/AdminStatCard.vue'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildLoadoutPreview from '@/components/CommunityBuildLoadoutPreview.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import {
  communityErrorMessage,
  entityRouteForTarget,
  formatCommunityDate,
} from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

type Mode = 'reviews' | 'guides' | 'builds'
type AdminItem = AdminCommunityReviewDto | AdminCommunityGuideDto | AdminCommunityBuildDto
type ModerationStatus = CommunityReviewStatus | CommunityBuildStatus | 'all'

interface AdminListData {
  page: number
  totalPages: number
  total: number
  items: AdminItem[]
}

interface AdminCard {
  id: string
  status: string
  reviewNote: string
  createdAt: string
  updatedAt: string
  submittedBy: string
  submissionAudit: SubmissionAuditDto | null
  targetKind: string
  targetLabel: string
  targetRoute: ReturnType<typeof entityRouteForTarget> | null
  contentRoute: { name: string; params: { id: string } } | null
  contentTitle: string
  contentBody: string
  contentUrl: string
  externalAuthor: string
  declaration: string
  build: CommunityBuildDto | null
  loadoutText: string
}

interface StatusCard {
  value: ModerationStatus
  label: string
  count: number | undefined
}

const props = withDefaults(
  defineProps<{
    mode: Mode
    stats?: CommunityReviewStats | CommunityBuildStats | null
  }>(),
  { stats: null },
)

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const status = ref<ModerationStatus>('pending')
const page = ref(1)
const searchInput = ref('')
const searchQuery = ref('')
const notes = reactive<Record<string, string>>({})
const actingId = ref<string | null>(null)
const expandedBuildId = ref<string | null>(null)
let searchTimer: number | undefined

watch(searchInput, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    searchQuery.value = value.trim()
    page.value = 1
  }, 250)
})
onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

watch(
  () => props.mode,
  () => {
    status.value = 'pending'
    page.value = 1
    searchInput.value = ''
    searchQuery.value = ''
    for (const key of Object.keys(notes)) delete notes[key]
    expandedBuildId.value = null
  },
)

watch(status, () => {
  page.value = 1
})

const buildStats = computed(() =>
  props.mode === 'builds' ? (props.stats as CommunityBuildStats | null) : null,
)

const statusCards = computed<StatusCard[]>(() => {
  const stats = props.stats
  const cards: StatusCard[] = [
    {
      value: 'pending',
      label: t('adminCenter.reviewCenter.cards.pending'),
      count: stats?.pending,
    },
    {
      value: 'approved',
      label: t('adminCenter.reviewCenter.cards.approved'),
      count: stats?.approved,
    },
    {
      value: 'rejected',
      label: t('adminCenter.reviewCenter.cards.rejected'),
      count: stats?.rejected,
    },
  ]
  if (props.mode === 'builds') {
    cards.push({
      value: 'draft',
      label: t('adminCenter.reviewCenter.cards.draft'),
      count: buildStats.value?.draft,
    })
  }
  cards.push({
    value: 'hidden',
    label: t('adminCenter.reviewCenter.cards.hidden'),
    count: stats?.hidden,
  })
  cards.push({
    value: 'all',
    label:
      props.mode === 'reviews'
        ? t('adminCenter.reviewCenter.cards.allReviews')
        : props.mode === 'guides'
          ? t('adminCenter.reviewCenter.cards.allGuides')
          : t('adminCenter.reviewCenter.cards.allBuilds'),
    count: stats?.total,
  })
  return cards
})

const listQuery = useQuery({
  queryKey: computed(() =>
    props.mode === 'reviews'
      ? communityKeys.adminReviews(
          preferences.realm,
          apiLang.value,
          String(status.value),
          searchQuery.value,
          page.value,
        )
      : props.mode === 'guides'
        ? communityKeys.adminGuides(
            preferences.realm,
            apiLang.value,
            String(status.value),
            searchQuery.value,
            page.value,
          )
        : communityKeys.adminBuilds(
            preferences.realm,
            apiLang.value,
            String(status.value),
            searchQuery.value,
            page.value,
          ),
  ),
  queryFn: async (): Promise<AdminListData> => {
    const base = {
      realm: preferences.realm,
      lang: apiLang.value,
      page: page.value,
      q: searchQuery.value || undefined,
    }
    if (props.mode === 'reviews') {
      const data = await fetchAdminReviews({
        ...base,
        status: status.value as CommunityReviewStatus | 'all',
      })
      return data as unknown as AdminListData
    }
    if (props.mode === 'guides') {
      const data = await fetchAdminGuides({
        ...base,
        status: status.value as CommunityReviewStatus | 'all',
      })
      return data as unknown as AdminListData
    }
    const data = await fetchAdminBuilds({
      ...base,
      status: status.value as CommunityBuildStatus | 'all',
    })
    return data as unknown as AdminListData
  },
  placeholderData: keepPreviousData,
  retry: 1,
})

const data = computed(() => listQuery.data.value ?? null)

const cards = computed<AdminCard[]>(() =>
  (data.value?.items ?? []).map((item) => {
    if (props.mode === 'reviews') {
      const review = item as AdminCommunityReviewDto
      return {
        id: review.id,
        status: review.status,
        reviewNote: review.reviewNote,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        submittedBy: review.author.name,
        submissionAudit: review.submissionAudit ?? null,
        targetKind: review.target.kind,
        targetLabel: review.target.name,
        targetRoute: entityRouteForTarget({ kind: review.target.kind, id: review.target.id }),
        contentRoute: null,
        contentTitle: '',
        contentBody: review.body,
        contentUrl: '',
        externalAuthor: '',
        declaration: '',
        build: null,
        loadoutText: '',
      }
    }
    if (props.mode === 'guides') {
      const guide = item as AdminCommunityGuideDto
      return {
        id: guide.id,
        status: guide.status,
        reviewNote: guide.reviewNote,
        createdAt: guide.createdAt,
        updatedAt: guide.updatedAt,
        submittedBy: guide.author.name,
        submissionAudit: guide.submissionAudit ?? null,
        targetKind: guide.target.kind,
        targetLabel: guide.target.name,
        targetRoute: entityRouteForTarget({ kind: guide.target.kind, id: guide.target.id }),
        contentRoute: { name: 'community-guide-detail', params: { id: guide.id } },
        contentTitle: guide.title,
        contentBody: guide.summary,
        contentUrl: guide.url,
        externalAuthor: guide.authorName,
        declaration: guide.declaration,
        build: null,
        loadoutText: '',
      }
    }
    const build = item as AdminCommunityBuildDto
    return {
      id: build.id,
      status: build.status,
      reviewNote: build.reviewNote,
      createdAt: build.createdAt,
      updatedAt: build.updatedAt,
      submittedBy: build.author.name,
      submissionAudit: build.submissionAudit ?? null,
      targetKind: 'item',
      targetLabel: build.targetName,
      targetRoute: entityRouteForTarget({ kind: 'item', id: build.targetId }),
      contentRoute: { name: 'community-build-detail', params: { id: build.id } },
      contentTitle: build.title,
      contentBody: build.description,
      contentUrl: '',
      externalAuthor: '',
      declaration: '',
      build,
      loadoutText: t('community.moderation.loadoutSummary', {
        mods: build.summary.modCount,
        arcanes: build.summary.arcaneCount,
        used: build.summary.capacityUsed,
        max: build.summary.capacityMax,
        forma: build.summary.formaCount,
      }),
    }
  }),
)

function selectStatus(next: ModerationStatus) {
  status.value = next
  page.value = 1
}

function toggleBuild(id: string) {
  expandedBuildId.value = expandedBuildId.value === id ? null : id
}

function statusBadgeClass(value: string): string {
  if (value === 'approved') return 'bg-success/15 text-success'
  if (value === 'pending' || value === 'draft') return 'bg-warning/15 text-warning'
  return 'bg-error/15 text-error'
}

async function act(card: AdminCard, action: 'approve' | 'reject') {
  if (actingId.value) return
  actingId.value = card.id
  const note = notes[card.id]?.trim() ?? ''
  const params = { lang: apiLang.value }
  const payload = { action, note: note || undefined }
  try {
    if (props.mode === 'reviews') {
      await adminReviewAction(card.id, payload, params)
    } else if (props.mode === 'guides') {
      await adminGuideAction(card.id, payload, params)
    } else {
      await adminBuildAction(card.id, payload, params)
    }
    notes[card.id] = ''
    toast.add({
      title: t(
        action === 'approve'
          ? 'community.moderation.approveSuccess'
          : 'community.moderation.rejectSuccess',
      ),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({
      title: t('community.moderation.actionFailed'),
      description: communityErrorMessage(error, (key) => t(key)),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    actingId.value = null
  }
}

function onPage(next: number) {
  if (next < 1 || (data.value && next > data.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-4" :data-testid="`admin-community-moderation-${mode}`">
    <div
      class="grid grid-cols-2 gap-3 sm:grid-cols-3"
      :class="mode === 'builds' ? 'xl:grid-cols-6' : 'xl:grid-cols-5'"
      :data-testid="`admin-${mode}-status-cards`"
    >
      <AdminStatCard
        v-for="card in statusCards"
        :key="card.value"
        :label="card.label"
        :value="card.count ?? '—'"
        :active="status === card.value"
        :data-testid="`admin-${mode}-status-${card.value}`"
        @select="selectStatus(card.value)"
      />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <UInput
        v-model="searchInput"
        icon="i-tabler-search"
        :placeholder="t('community.moderation.searchPlaceholder')"
        size="sm"
        class="w-64"
        autocomplete="off"
        :data-testid="`admin-${mode}-search`"
      />
      <div class="flex items-center gap-2">
        <span v-if="data" class="text-xs text-muted">
          {{ t('adminCenter.common.total', { total: data.total }) }}
        </span>
        <UButton
          icon="i-tabler-refresh"
          variant="outline"
          color="neutral"
          size="sm"
          :loading="listQuery.isFetching.value"
          :aria-label="t('adminCenter.reviewCenter.actions.refresh')"
          @click="listQuery.refetch()"
        />
      </div>
    </div>

    <p v-if="listQuery.isPending.value" class="rounded-xl border border-default p-6 text-center text-sm text-muted">
      {{ t('common.loading') }}
    </p>
    <UAlert
      v-else-if="listQuery.isError.value"
      color="error"
      variant="subtle"
      :description="t('adminCenter.common.loadFailed')"
    />
    <p
      v-else-if="cards.length === 0"
      class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
      :data-testid="`admin-${mode}-empty`"
    >
      {{ t('community.moderation.empty') }}
    </p>
    <template v-else>
      <div class="overflow-x-auto rounded-xl border border-default" :data-testid="`admin-${mode}-list`">
        <table
          v-if="mode === 'reviews'"
          class="w-full min-w-[1080px] text-sm"
          :data-testid="`admin-${mode}-table`"
        >
          <thead class="bg-elevated/30">
            <tr class="border-b border-default text-left text-xs text-muted">
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.reviewBody') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.target') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedBy') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedAt') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.status') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="card in cards"
              :key="card.id"
              class="border-b border-default/60 align-top last:border-0"
              :data-testid="`admin-${mode}-row`"
            >
              <td class="max-w-[360px] min-w-[240px] px-3 py-3">
                <p class="text-sm break-words whitespace-pre-line text-toned">{{ card.contentBody }}</p>
              </td>
              <td class="px-3 py-3">
                <RouterLink
                  v-if="card.targetRoute"
                  :to="card.targetRoute"
                  class="text-xs text-primary hover:underline"
                >
                  {{ card.targetLabel }}
                </RouterLink>
                <span v-else class="text-xs text-toned">{{ card.targetLabel }}</span>
                <div class="mt-1">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t(`community.targetKinds.${card.targetKind}`) }}
                  </UBadge>
                </div>
              </td>
              <td class="px-3 py-3 text-xs whitespace-nowrap text-toned">
                <div>{{ card.submittedBy }}</div>
                <AdminSubmissionMeta :audit="card.submissionAudit" />
              </td>
              <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
                {{ formatCommunityDate(card.updatedAt, locale) }}
              </td>
              <td class="px-3 py-3 whitespace-nowrap">
                <span
                  class="rounded-md px-2 py-0.5 text-xs font-medium"
                  :class="statusBadgeClass(card.status)"
                  :data-testid="`admin-${mode}-status`"
                >
                  {{ t(`community.status.${card.status}`) }}
                </span>
              </td>
              <td class="min-w-[270px] px-3 py-3">
                <div v-if="card.status === 'pending'" class="space-y-2">
                  <textarea
                    v-model="notes[card.id]"
                    rows="2"
                    maxlength="500"
                    class="w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-default"
                    :placeholder="t('community.moderation.notePlaceholder')"
                    :aria-label="t('community.moderation.noteLabel')"
                    :disabled="actingId !== null"
                    :data-testid="`admin-${mode}-note-${card.id}`"
                  />
                  <div class="flex flex-wrap justify-end gap-1.5">
                    <UButton
                      variant="outline"
                      color="error"
                      size="xs"
                      :loading="actingId === card.id"
                      :disabled="actingId !== null"
                      :data-testid="`admin-${mode}-reject-${card.id}`"
                      @click="act(card, 'reject')"
                    >
                      {{ t('community.moderation.reject') }}
                    </UButton>
                    <UButton
                      color="success"
                      size="xs"
                      :loading="actingId === card.id"
                      :disabled="actingId !== null"
                      :data-testid="`admin-${mode}-approve-${card.id}`"
                      @click="act(card, 'approve')"
                    >
                      {{ t('community.moderation.approve') }}
                    </UButton>
                  </div>
                </div>
                <template v-else>
                  <p v-if="card.reviewNote" class="text-xs break-words text-muted">
                    {{ t('adminCenter.reviewCenter.columns.reviewNote') }}：{{ card.reviewNote }}
                  </p>
                  <span v-else class="text-xs text-muted">—</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>

        <table
          v-else-if="mode === 'guides'"
          class="w-full min-w-[1240px] text-sm"
          :data-testid="`admin-${mode}-table`"
        >
          <thead class="bg-elevated/30">
            <tr class="border-b border-default text-left text-xs text-muted">
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.guide') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.target') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.external') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedBy') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedAt') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.status') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="card in cards"
              :key="card.id"
              class="border-b border-default/60 align-top last:border-0"
              :data-testid="`admin-${mode}-row`"
            >
              <td class="max-w-[320px] min-w-[220px] px-3 py-3">
                <RouterLink
                  v-if="card.contentRoute"
                  :to="card.contentRoute"
                  class="text-sm font-medium text-highlighted hover:text-primary hover:underline"
                >
                  {{ card.contentTitle }}
                </RouterLink>
                <span v-else class="text-sm font-medium text-highlighted">{{ card.contentTitle }}</span>
                <p class="mt-1 line-clamp-3 text-xs break-words text-toned">{{ card.contentBody }}</p>
              </td>
              <td class="px-3 py-3">
                <RouterLink
                  v-if="card.targetRoute"
                  :to="card.targetRoute"
                  class="text-xs text-primary hover:underline"
                >
                  {{ card.targetLabel }}
                </RouterLink>
                <span v-else class="text-xs text-toned">{{ card.targetLabel }}</span>
                <div class="mt-1">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t(`community.targetKinds.${card.targetKind}`) }}
                  </UBadge>
                </div>
              </td>
              <td class="max-w-[260px] px-3 py-3">
                <p class="text-xs text-toned">
                  {{ t('community.guides.authorLabel') }}：{{ card.externalAuthor }}
                </p>
                <div class="mt-1">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t(`community.guides.declaration${card.declaration === 'creator' ? 'Creator' : 'Recommender'}`) }}
                  </UBadge>
                </div>
                <a
                  :href="card.contentUrl"
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  class="mt-1.5 line-clamp-2 inline-flex items-start gap-1 text-xs break-all text-primary hover:underline"
                  :title="card.contentUrl"
                >
                  <UIcon name="i-tabler-external-link" class="mt-0.5 size-3.5 shrink-0" />
                  {{ card.contentUrl }}
                </a>
              </td>
              <td class="px-3 py-3 text-xs whitespace-nowrap text-toned">
                <div>{{ card.submittedBy }}</div>
                <AdminSubmissionMeta :audit="card.submissionAudit" />
              </td>
              <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
                {{ formatCommunityDate(card.updatedAt, locale) }}
              </td>
              <td class="px-3 py-3 whitespace-nowrap">
                <span
                  class="rounded-md px-2 py-0.5 text-xs font-medium"
                  :class="statusBadgeClass(card.status)"
                  :data-testid="`admin-${mode}-status`"
                >
                  {{ t(`community.status.${card.status}`) }}
                </span>
              </td>
              <td class="min-w-[270px] px-3 py-3">
                <div v-if="card.status === 'pending'" class="space-y-2">
                  <textarea
                    v-model="notes[card.id]"
                    rows="2"
                    maxlength="500"
                    class="w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-default"
                    :placeholder="t('community.moderation.notePlaceholder')"
                    :aria-label="t('community.moderation.noteLabel')"
                    :disabled="actingId !== null"
                    :data-testid="`admin-${mode}-note-${card.id}`"
                  />
                  <div class="flex flex-wrap justify-end gap-1.5">
                    <UButton
                      variant="outline"
                      color="error"
                      size="xs"
                      :loading="actingId === card.id"
                      :disabled="actingId !== null"
                      :data-testid="`admin-${mode}-reject-${card.id}`"
                      @click="act(card, 'reject')"
                    >
                      {{ t('community.moderation.reject') }}
                    </UButton>
                    <UButton
                      color="success"
                      size="xs"
                      :loading="actingId === card.id"
                      :disabled="actingId !== null"
                      :data-testid="`admin-${mode}-approve-${card.id}`"
                      @click="act(card, 'approve')"
                    >
                      {{ t('community.moderation.approve') }}
                    </UButton>
                  </div>
                </div>
                <template v-else>
                  <p v-if="card.reviewNote" class="text-xs break-words text-muted">
                    {{ t('adminCenter.reviewCenter.columns.reviewNote') }}：{{ card.reviewNote }}
                  </p>
                  <span v-else class="text-xs text-muted">—</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>

        <table
          v-else
          class="w-full min-w-[1120px] text-sm"
          :data-testid="`admin-${mode}-table`"
        >
          <thead class="bg-elevated/30">
            <tr class="border-b border-default text-left text-xs text-muted">
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.build') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.preview') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedBy') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.submittedAt') }}</th>
              <th class="px-3 py-2.5 font-medium whitespace-nowrap">{{ t('adminCenter.reviewCenter.columns.status') }}</th>
              <th class="px-3 py-2.5 font-medium">{{ t('adminCenter.reviewCenter.columns.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="card in cards" :key="card.id">
              <tr class="border-b border-default/60 align-top" :data-testid="`admin-${mode}-row`">
                <td class="max-w-[360px] min-w-[260px] px-3 py-3">
                  <div class="flex items-start gap-2.5">
                    <CatalogImage
                      v-if="card.build"
                      :src="card.build.targetImageUrl"
                      :alt="card.build.targetName"
                      class="size-10 shrink-0"
                      icon="i-tabler-shield"
                    />
                    <div class="min-w-0 space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <RouterLink
                          v-if="card.contentRoute"
                          :to="card.contentRoute"
                          class="text-sm font-medium text-highlighted hover:text-primary hover:underline"
                        >
                          {{ card.contentTitle }}
                        </RouterLink>
                        <UBadge v-if="card.build?.targetCategoryName" color="neutral" variant="soft" size="sm">
                          {{ card.build.targetCategoryName }}
                        </UBadge>
                      </div>
                      <p class="text-xs text-muted">{{ card.targetLabel }}</p>
                      <p v-if="card.contentBody" class="line-clamp-2 text-xs break-words text-toned">
                        {{ card.contentBody }}
                      </p>
                      <p class="text-[11px] text-muted">{{ card.loadoutText }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-3 py-3 whitespace-nowrap">
                  <UButton
                    v-if="card.build"
                    size="xs"
                    variant="outline"
                    color="neutral"
                    :icon="expandedBuildId === card.id ? 'i-tabler-chevron-up' : 'i-tabler-chevron-down'"
                    :data-testid="`admin-build-toggle-${card.id}`"
                    @click="toggleBuild(card.id)"
                  >
                    {{ t('community.builds.previewTitle') }}
                  </UButton>
                </td>
                <td class="px-3 py-3 text-xs whitespace-nowrap text-toned">
                <div>{{ card.submittedBy }}</div>
                <AdminSubmissionMeta :audit="card.submissionAudit" />
              </td>
                <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
                  {{ formatCommunityDate(card.updatedAt, locale) }}
                </td>
                <td class="px-3 py-3 whitespace-nowrap">
                  <span
                    class="rounded-md px-2 py-0.5 text-xs font-medium"
                    :class="statusBadgeClass(card.status)"
                    :data-testid="`admin-${mode}-status`"
                  >
                    {{ t(`community.status.${card.status}`) }}
                  </span>
                </td>
                <td class="min-w-[270px] px-3 py-3">
                  <div v-if="card.status === 'pending'" class="space-y-2">
                    <textarea
                      v-model="notes[card.id]"
                      rows="2"
                      maxlength="500"
                      class="w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-default"
                      :placeholder="t('community.moderation.notePlaceholder')"
                      :aria-label="t('community.moderation.noteLabel')"
                      :disabled="actingId !== null"
                      :data-testid="`admin-${mode}-note-${card.id}`"
                    />
                    <div class="flex flex-wrap justify-end gap-1.5">
                      <UButton
                        variant="outline"
                        color="error"
                        size="xs"
                        :loading="actingId === card.id"
                        :disabled="actingId !== null"
                        :data-testid="`admin-${mode}-reject-${card.id}`"
                        @click="act(card, 'reject')"
                      >
                        {{ t('community.moderation.reject') }}
                      </UButton>
                      <UButton
                        color="success"
                        size="xs"
                        :loading="actingId === card.id"
                        :disabled="actingId !== null"
                        :data-testid="`admin-${mode}-approve-${card.id}`"
                        @click="act(card, 'approve')"
                      >
                        {{ t('community.moderation.approve') }}
                      </UButton>
                    </div>
                  </div>
                  <template v-else>
                    <p v-if="card.reviewNote" class="text-xs break-words text-muted">
                      {{ t('adminCenter.reviewCenter.columns.reviewNote') }}：{{ card.reviewNote }}
                    </p>
                    <span v-else class="text-xs text-muted">—</span>
                  </template>
                </td>
              </tr>
              <tr
                v-if="card.build && expandedBuildId === card.id"
                class="border-b border-default/60 last:border-0"
                :data-testid="`admin-build-preview-${card.id}`"
              >
                <td colspan="6" class="bg-elevated/20 px-3 py-3">
                  <CommunityBuildLoadoutPreview :build="card.build" dense />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <DatabasePagination
        v-if="data"
        :page="data.page"
        :total-pages="data.totalPages"
        @update:page="onPage"
      />
    </template>
  </div>
</template>
