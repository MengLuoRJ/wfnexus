<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  adminReportAction,
  fetchAdminReports,
  type CommunityReportDto,
} from '@/api/community'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const status = ref<'open' | 'resolved' | 'dismissed' | 'all'>('open')
const page = ref(1)
const actingId = ref<string | null>(null)

const statusOptions = computed(() => [
  { value: 'open', label: t('community.status.open') },
  { value: 'resolved', label: t('community.status.resolved') },
  { value: 'dismissed', label: t('community.status.dismissed') },
  { value: 'all', label: t('community.admin.statusAll') },
])

const reportsQuery = useQuery({
  queryKey: computed(() => ['admin-moderation-reports', status.value, page.value]),
  queryFn: () =>
    fetchAdminReports({
      realm: preferences.realm,
      lang: 'zh-CN',
      status: status.value,
      page: page.value,
    }),
  retry: 1,
})
const data = computed(() => reportsQuery.data.value ?? null)
const reports = computed(() => data.value?.items ?? [])

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

async function act(report: CommunityReportDto, action: 'dismiss' | 'hide' | 'delete') {
  if (actingId.value) return
  actingId.value = report.id
  try {
    await adminReportAction(report.id, action, { lang: 'zh-CN' })
    toast.add({
      title: t(`community.admin.actionSuccess.${action}`),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['admin-moderation-reports'] })
  } catch {
    toast.add({
      title: t('community.admin.actionFailed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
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
  <div class="space-y-5" data-testid="admin-moderation-panel">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">{{ t('community.admin.title') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('community.admin.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <label for="admin-report-status" class="text-xs text-muted">
          {{ t('community.admin.filterLabel') }}
        </label>
        <USelect
          id="admin-report-status"
          v-model="status"
          :items="statusOptions"
          value-key="value"
          label-key="label"
          size="sm"
          class="w-32"
          data-testid="admin-report-status-filter"
          @update:model-value="page = 1"
        />
      </div>
    </div>

    <p v-if="reportsQuery.isPending.value" class="text-sm text-muted">{{ t('common.loading') }}</p>
    <UAlert
      v-else-if="reportsQuery.isError.value"
      color="error"
      variant="subtle"
      :description="t('adminCenter.common.loadFailed')"
    />
    <p
      v-else-if="reports.length === 0"
      class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
      data-testid="admin-moderation-empty"
    >
      {{ t('community.empty.reports') }}
    </p>
    <div v-else class="space-y-3" data-testid="admin-moderation-list">
      <div
        v-for="report in reports"
        :key="report.id"
        class="space-y-3 rounded-xl border border-default p-4"
        data-testid="admin-moderation-card"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge color="warning" variant="soft" size="sm">
              {{ t(`community.report.reasons.${report.reason}`) }}
            </UBadge>
            <UBadge color="neutral" variant="soft" size="sm">
              {{ t(`community.admin.targetKinds.${report.targetType}`) }}
            </UBadge>
            <span class="text-xs text-muted">{{ formatDate(report.createdAt) }}</span>
          </div>
          <span class="text-xs text-muted">
            {{ t('community.admin.reporter') }}：{{ report.reporter.name }}
          </span>
        </div>

        <template v-if="report.target">
          <div class="rounded-lg border border-default bg-elevated/30 p-3">
            <p class="text-sm font-medium text-highlighted">{{ report.target.title }}</p>
            <p class="mt-1 line-clamp-2 text-xs text-muted">{{ report.target.body }}</p>
            <div class="mt-1 flex flex-wrap gap-3 text-xs text-muted">
              <span v-if="report.target.authorName">
                {{ t('community.admin.targetAuthor', { name: report.target.authorName }) }}
              </span>
              <span v-if="report.target.targetLabel">
                {{ t('community.admin.targetLabel', { name: report.target.targetLabel }) }}
              </span>
            </div>
          </div>
        </template>
        <p v-else class="text-xs text-muted">{{ t('community.admin.targetDeleted') }}</p>

        <div v-if="report.details" class="text-xs text-toned">
          <span class="text-muted">{{ t('community.admin.details') }}：</span>{{ report.details }}
        </div>

        <div v-if="report.status === 'open'" class="flex flex-wrap justify-end gap-2">
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            :loading="actingId === report.id"
            :disabled="Boolean(actingId)"
            @click="act(report, 'dismiss')"
          >
            {{ t('community.admin.actions.dismiss') }}
          </UButton>
          <UButton
            variant="outline"
            color="warning"
            size="sm"
            :loading="actingId === report.id"
            :disabled="Boolean(actingId)"
            @click="act(report, 'hide')"
          >
            {{ t('community.admin.actions.hide') }}
          </UButton>
          <UButton
            color="error"
            size="sm"
            :loading="actingId === report.id"
            :disabled="Boolean(actingId)"
            @click="act(report, 'delete')"
          >
            {{ t('community.admin.actions.delete') }}
          </UButton>
        </div>
        <div v-else class="text-right">
          <UBadge :color="report.status === 'resolved' ? 'success' : 'neutral'" variant="soft" size="sm">
            {{ t(`community.status.${report.status}`) }}
          </UBadge>
        </div>
      </div>

      <div
        v-if="data && data.totalPages > 1"
        class="flex items-center justify-between gap-2 border-t border-default pt-3"
      >
        <span class="text-xs text-muted">
          {{ t('adminCenter.common.pageOf', { page: data.page, total: data.totalPages }) }}
        </span>
        <div class="flex gap-2">
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            :disabled="data.page <= 1"
            @click="goPage(data.page - 1)"
          >
            {{ t('adminCenter.common.prevPage') }}
          </UButton>
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            :disabled="data.page >= data.totalPages"
            @click="goPage(data.page + 1)"
          >
            {{ t('adminCenter.common.nextPage') }}
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>
