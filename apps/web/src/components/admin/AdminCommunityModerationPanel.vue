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
  type CommunityBuildDto,
  type CommunityBuildStatus,
  type CommunityGuideDto,
  type CommunityReviewDto,
  type CommunityReviewStatus,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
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
type AdminItem = CommunityReviewDto | CommunityGuideDto | CommunityBuildDto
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

const props = defineProps<{ mode: Mode }>()

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const status = ref<ModerationStatus>('pending')
const page = ref(1)
const searchInput = ref('')
const searchQuery = ref('')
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

const statusOptions = computed(() => {
  const values: ModerationStatus[] = ['pending', 'approved', 'rejected', 'hidden']
  if (props.mode === 'builds') values.push('draft')
  values.push('all')
  return values.map((value) => ({
    value,
    label:
      value === 'all'
        ? t('community.moderation.statusAll')
        : t(`community.status.${value}`),
  }))
})

const heading = computed(() => ({
  title: t(`community.moderation.${props.mode}Title`),
  subtitle: t(`community.moderation.${props.mode}Subtitle`),
}))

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
      const review = item as CommunityReviewDto
      return {
        id: review.id,
        status: review.status,
        reviewNote: review.reviewNote,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        submittedBy: review.author.name,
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
      const guide = item as CommunityGuideDto
      return {
        id: guide.id,
        status: guide.status,
        reviewNote: guide.reviewNote,
        createdAt: guide.createdAt,
        updatedAt: guide.updatedAt,
        submittedBy: guide.author.name,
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
    const build = item as CommunityBuildDto
    return {
      id: build.id,
      status: build.status,
      reviewNote: build.reviewNote,
      createdAt: build.createdAt,
      updatedAt: build.updatedAt,
      submittedBy: build.author.name,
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

const notes = reactive<Record<string, string>>({})
const actingId = ref<string | null>(null)
const expandedBuildId = ref<string | null>(null)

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
  <div class="space-y-5" :data-testid="`admin-community-moderation-${mode}`">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ heading.title }}</h2>
        <p class="mt-1 text-sm text-muted">{{ heading.subtitle }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <USelect
          v-model="status"
          :items="statusOptions"
          value-key="value"
          label-key="label"
          size="sm"
          class="w-32"
          :aria-label="t('community.moderation.filterLabel')"
          :data-testid="`admin-${mode}-status-filter`"
        />
        <UInput
          v-model="searchInput"
          icon="i-tabler-search"
          :placeholder="t('community.moderation.searchPlaceholder')"
          size="sm"
          class="w-56"
          autocomplete="off"
          :data-testid="`admin-${mode}-search`"
        />
      </div>
    </div>

    <p v-if="listQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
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
    <div v-else class="space-y-3" :data-testid="`admin-${mode}-list`">
      <article
        v-for="card in cards"
        :key="card.id"
        class="space-y-3 rounded-xl border border-default p-4"
        :data-testid="`admin-${mode}-card`"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-md px-2 py-0.5 text-xs font-medium"
              :class="statusBadgeClass(card.status)"
              :data-testid="`admin-${mode}-status`"
            >
              {{ t(`community.status.${card.status}`) }}
            </span>
            <RouterLink
              v-if="card.targetRoute"
              :to="card.targetRoute"
              class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              {{ t('community.moderation.target') }}：{{ card.targetLabel }}
            </RouterLink>
            <span class="text-xs text-muted">
              {{ formatCommunityDate(card.createdAt, locale) }}
            </span>
          </div>
          <span class="text-xs text-muted">
            {{ t('community.moderation.author') }}：{{ card.submittedBy }}
          </span>
        </div>

        <template v-if="mode === 'reviews'">
          <p class="whitespace-pre-line break-words rounded-lg border border-default bg-elevated/30 p-3 text-sm text-toned">
            {{ card.contentBody }}
          </p>
        </template>

        <template v-else-if="mode === 'guides'">
          <div class="rounded-lg border border-default bg-elevated/30 p-3">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                v-if="card.contentRoute"
                :to="card.contentRoute"
                class="text-sm font-medium text-highlighted hover:text-primary hover:underline"
              >
                {{ card.contentTitle }}
              </RouterLink>
              <span v-else class="text-sm font-medium text-highlighted">
                {{ card.contentTitle }}
              </span>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('community.guides.declarationLabel') }}：{{
                  t(
                    `community.guides.declaration${
                      card.declaration === 'creator' ? 'Creator' : 'Recommender'
                    }`,
                  )
                }}
              </UBadge>
            </div>
            <p class="mt-2 whitespace-pre-line break-words text-sm text-toned">
              {{ card.contentBody }}
            </p>
            <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              <span>{{ t('community.guides.authorLabel') }}：{{ card.externalAuthor }}</span>
            </div>
            <a
              :href="card.contentUrl"
              target="_blank"
              rel="noopener noreferrer nofollow"
              class="mt-2 inline-flex max-w-full items-center gap-1 break-all text-xs text-primary hover:underline"
            >
              <UIcon name="i-tabler-external-link" class="size-3.5 shrink-0" />
              {{ card.contentUrl }}
            </a>
          </div>
        </template>

        <template v-else>
          <div class="rounded-lg border border-default bg-elevated/30 p-3">
            <div class="flex flex-wrap items-start gap-3">
              <CatalogImage
                v-if="card.build"
                :src="card.build.targetImageUrl"
                :alt="card.build.targetName"
                class="size-12 shrink-0"
                icon="i-tabler-shield"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <RouterLink
                    v-if="card.contentRoute"
                    :to="card.contentRoute"
                    class="text-sm font-medium text-highlighted hover:text-primary hover:underline"
                  >
                    {{ card.contentTitle }}
                  </RouterLink>
                  <span class="text-xs text-muted">{{ card.targetLabel }}</span>
                </div>
                <p v-if="card.contentBody" class="mt-1 whitespace-pre-line break-words text-sm text-toned">
                  {{ card.contentBody }}
                </p>
                <p class="mt-1 text-xs text-muted">{{ card.loadoutText }}</p>
                <UButton
                  v-if="card.build"
                  size="xs"
                  variant="outline"
                  color="neutral"
                  class="mt-2"
                  :icon="expandedBuildId === card.id ? 'i-tabler-chevron-up' : 'i-tabler-chevron-down'"
                  :data-testid="`admin-build-toggle-${card.id}`"
                  @click="toggleBuild(card.id)"
                >
                  {{ t('community.builds.previewTitle') }}
                </UButton>
              </div>
            </div>
            <div
              v-if="card.build && expandedBuildId === card.id"
              class="mt-3 border-t border-default pt-3"
              :data-testid="`admin-build-preview-${card.id}`"
            >
              <CommunityBuildLoadoutPreview :build="card.build" dense />
            </div>
          </div>
        </template>

        <p v-if="card.reviewNote" class="text-xs text-muted">
          {{ t('community.moderation.noteLabel') }}：{{ card.reviewNote }}
        </p>

        <div v-if="card.status === 'pending'" class="space-y-2 border-t border-default pt-3">
          <label class="block text-xs text-muted">
            {{ t('community.moderation.noteLabel') }}
            <textarea
              v-model="notes[card.id]"
              rows="2"
              maxlength="500"
              class="mt-1 w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-default"
              :placeholder="t('community.moderation.notePlaceholder')"
              :disabled="actingId !== null"
              :data-testid="`admin-${mode}-note-${card.id}`"
            />
          </label>
          <div class="flex flex-wrap justify-end gap-2">
            <UButton
              variant="outline"
              color="error"
              size="sm"
              :loading="actingId === card.id"
              :disabled="actingId !== null"
              :data-testid="`admin-${mode}-reject-${card.id}`"
              @click="act(card, 'reject')"
            >
              {{ t('community.moderation.reject') }}
            </UButton>
            <UButton
              color="success"
              size="sm"
              :loading="actingId === card.id"
              :disabled="actingId !== null"
              :data-testid="`admin-${mode}-approve-${card.id}`"
              @click="act(card, 'approve')"
            >
              {{ t('community.moderation.approve') }}
            </UButton>
          </div>
        </div>
      </article>

      <DatabasePagination
        v-if="data"
        :page="data.page"
        :total-pages="data.totalPages"
        @update:page="onPage"
      />
    </div>
  </div>
</template>
