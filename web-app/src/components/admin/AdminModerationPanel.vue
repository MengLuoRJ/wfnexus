<script setup lang="ts">
import { computed, ref } from 'vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  adminReportAction,
  communityKeys,
  fetchAdminReports,
  type AdminCommunityReportDto,
  type CommunityReportStats,
} from '@/api/community'
import AdminSubmissionMeta from '@/components/admin/AdminSubmissionMeta.vue'
import { toWorldStateLang } from '@/api/worldstate'
import AdminStatCard from '@/components/admin/AdminStatCard.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { usePreferencesStore } from '@/stores/preferences'

type ReportFilter = 'open' | 'resolved' | 'dismissed' | 'all'

const props = withDefaults(
  defineProps<{
    stats?: CommunityReportStats | null
  }>(),
  { stats: null },
)

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const status = ref<ReportFilter>('open')
const page = ref(1)
const actingId = ref<string | null>(null)

const cards = computed(() => [
  {
    value: 'open' as const,
    label: t('adminCenter.reviewCenter.cards.pendingReports'),
    count: props.stats?.open,
  },
  {
    value: 'resolved' as const,
    label: t('adminCenter.reviewCenter.cards.resolvedReports'),
    count: props.stats?.resolved,
  },
  {
    value: 'dismissed' as const,
    label: t('adminCenter.reviewCenter.cards.dismissedReports'),
    count: props.stats?.dismissed,
  },
  {
    value: 'all' as const,
    label: t('adminCenter.reviewCenter.cards.allReports'),
    count: props.stats?.total,
  },
])

const reportsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.adminReports(
      preferences.realm,
      apiLang.value,
      status.value,
      page.value,
    ),
  ),
  queryFn: () =>
    fetchAdminReports({
      realm: preferences.realm,
      lang: apiLang.value,
      status: status.value,
      page: page.value,
    }),
  placeholderData: keepPreviousData,
  retry: 1,
})
const data = computed(() => reportsQuery.data.value ?? null)
const reports = computed(() => data.value?.items ?? [])

function selectStatus(next: ReportFilter) {
  if (status.value === next) return
  status.value = next
  page.value = 1
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function statusColor(value: AdminCommunityReportDto['status']): 'warning' | 'success' | 'neutral' {
  if (value === 'open') return 'warning'
  if (value === 'resolved') return 'success'
  return 'neutral'
}

async function act(report: AdminCommunityReportDto, action: 'dismiss' | 'hide' | 'delete') {
  if (actingId.value) return
  actingId.value = report.id
  try {
    await adminReportAction(report.id, action, { lang: apiLang.value })
    toast.add({
      title: t(`community.admin.actionSuccess.${action}`),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch {
    toast.add({
      title: t('community.admin.actionFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    actingId.value = null
  }
}

function goPage(next: number) {
  if (next < 1 || (data.value && next > data.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-4" data-testid="admin-moderation-panel">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="admin-reports-status-cards">
      <AdminStatCard
        v-for="card in cards"
        :key="card.value"
        :label="card.label"
        :value="card.count ?? '—'"
        :active="status === card.value"
        :data-testid="`admin-report-status-${card.value}`"
        @select="selectStatus(card.value)"
      />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-muted">{{ t('community.admin.subtitle') }}</p>
      <div class="flex items-center gap-2">
        <span v-if="data" class="text-xs text-muted">
          {{ t('adminCenter.common.total', { total: data.total }) }}
        </span>
        <UButton
          icon="i-tabler-refresh"
          variant="outline"
          color="neutral"
          size="sm"
          :loading="reportsQuery.isFetching.value"
          :aria-label="t('adminCenter.reviewCenter.actions.refresh')"
          @click="reportsQuery.refetch()"
        />
      </div>
    </div>

    <div class="overflow-x-auto rounded-xl border border-default" data-testid="admin-moderation-list">
      <table class="w-full min-w-[1120px] text-sm" data-testid="admin-moderation-table">
        <thead class="bg-elevated/30">
          <tr class="border-b border-default text-left text-xs text-muted">
            <th class="px-3 py-2.5 font-medium whitespace-nowrap">
              {{ t('adminCenter.reviewCenter.columns.typeReason') }}
            </th>
            <th class="px-3 py-2.5 font-medium">
              {{ t('adminCenter.reviewCenter.columns.reportedContent') }}
            </th>
            <th class="px-3 py-2.5 font-medium whitespace-nowrap">
              {{ t('adminCenter.reviewCenter.columns.reporter') }}
            </th>
            <th class="px-3 py-2.5 font-medium">
              {{ t('community.admin.details') }}
            </th>
            <th class="px-3 py-2.5 font-medium whitespace-nowrap">
              {{ t('adminCenter.reviewCenter.columns.time') }}
            </th>
            <th class="px-3 py-2.5 font-medium whitespace-nowrap">
              {{ t('adminCenter.reviewCenter.columns.status') }}
            </th>
            <th class="px-3 py-2.5 text-right font-medium whitespace-nowrap">
              {{ t('adminCenter.reviewCenter.columns.actions') }}
            </th>
          </tr>
        </thead>
        <tbody v-if="!reportsQuery.isPending.value && !reportsQuery.isError.value && reports.length > 0">
          <tr
            v-for="report in reports"
            :key="report.id"
            class="border-b border-default/60 align-top last:border-0"
            data-testid="admin-moderation-row"
          >
            <td class="px-3 py-3 whitespace-nowrap">
              <div class="flex flex-col items-start gap-1">
                <UBadge color="warning" variant="soft" size="sm">
                  {{ t(`community.report.reasons.${report.reason}`) }}
                </UBadge>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ t(`community.admin.targetKinds.${report.targetType}`) }}
                </UBadge>
              </div>
            </td>
            <td class="max-w-[340px] px-3 py-3">
              <template v-if="report.target">
                <p class="font-medium break-words text-highlighted">{{ report.target.title }}</p>
                <p class="mt-1 line-clamp-2 text-xs break-words text-muted">
                  {{ report.target.body }}
                </p>
                <div class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  <span v-if="report.target.authorName">
                    {{ t('community.admin.targetAuthor', { name: report.target.authorName }) }}
                  </span>
                  <span v-if="report.target.targetLabel">
                    {{ t('community.admin.targetLabel', { name: report.target.targetLabel }) }}
                  </span>
                </div>
                <AdminSubmissionMeta :audit="report.target.submissionAudit" />
              </template>
              <span v-else class="text-xs text-muted">{{ t('community.admin.targetDeleted') }}</span>
            </td>
            <td class="px-3 py-3 text-xs whitespace-nowrap text-toned">
              <div>{{ report.reporter.name }}</div>
              <AdminSubmissionMeta :audit="report.submissionAudit" />
            </td>
            <td class="max-w-[260px] px-3 py-3 text-xs break-words text-toned">
              <template v-if="report.details">{{ report.details }}</template>
              <span v-else class="text-muted">{{ t('community.admin.noDetails') }}</span>
            </td>
            <td class="px-3 py-3 text-xs whitespace-nowrap text-muted">
              {{ formatDate(report.createdAt) }}
            </td>
            <td class="px-3 py-3 whitespace-nowrap">
              <UBadge :color="statusColor(report.status)" variant="soft" size="sm">
                {{ t(`community.status.${report.status}`) }}
              </UBadge>
            </td>
            <td class="px-3 py-3">
              <div v-if="report.status === 'open'" class="flex flex-wrap justify-end gap-1.5">
                <UButton
                  variant="outline"
                  color="neutral"
                  size="xs"
                  :loading="actingId === report.id"
                  :disabled="Boolean(actingId)"
                  @click="act(report, 'dismiss')"
                >
                  {{ t('community.admin.actions.dismiss') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="warning"
                  size="xs"
                  :loading="actingId === report.id"
                  :disabled="Boolean(actingId)"
                  @click="act(report, 'hide')"
                >
                  {{ t('community.admin.actions.hide') }}
                </UButton>
                <UButton
                  color="error"
                  size="xs"
                  :loading="actingId === report.id"
                  :disabled="Boolean(actingId)"
                  @click="act(report, 'delete')"
                >
                  {{ t('community.admin.actions.delete') }}
                </UButton>
              </div>
              <span v-else class="block text-right text-xs text-muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="reportsQuery.isPending.value" class="p-6 text-center text-sm text-muted">
        {{ t('common.loading') }}
      </div>
      <UAlert
        v-else-if="reportsQuery.isError.value"
        color="error"
        variant="subtle"
        class="m-3"
        :description="t('adminCenter.common.loadFailed')"
      />
      <p
        v-else-if="reports.length === 0"
        class="p-6 text-center text-sm text-muted"
        data-testid="admin-moderation-empty"
      >
        {{ t('community.empty.reports') }}
      </p>
    </div>

    <DatabasePagination v-if="data" :page="data.page" :total-pages="data.totalPages" @update:page="goPage" />
  </div>
</template>
