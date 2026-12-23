<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchAdminLoginHistory } from '@/api/admin'

const { t, locale } = useI18n()
const page = ref(1)
const historyQuery = useQuery({
  queryKey: computed(() => ['admin-login-audit', page.value]),
  queryFn: () => fetchAdminLoginHistory(page.value),
  retry: 1,
})
const history = computed(() => historyQuery.data.value ?? null)

function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return t('adminCenter.audit.unknownDevice')
  let browser = ''
  if (/Edg\//i.test(userAgent)) browser = 'Edge'
  else if (/OPR\//i.test(userAgent)) browser = 'Opera'
  else if (/Firefox\//i.test(userAgent)) browser = 'Firefox'
  else if (/Chrome\//i.test(userAgent)) browser = 'Chrome'
  else if (/Safari\//i.test(userAgent)) browser = 'Safari'
  let os = ''
  if (/Windows/i.test(userAgent)) os = 'Windows'
  else if (/Android/i.test(userAgent)) os = 'Android'
  else if (/iPhone|iPad|iPod/i.test(userAgent)) os = 'iOS'
  else if (/Mac OS X|Macintosh/i.test(userAgent)) os = 'macOS'
  else if (/Linux/i.test(userAgent)) os = 'Linux'
  return [browser, os].filter(Boolean).join(' · ') || userAgent.slice(0, 40)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'medium' }).format(
    new Date(value),
  )
}

function goPage(next: number) {
  if (next < 1 || (history.value && next > history.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-5" data-testid="admin-audit-panel">
    <div>
      <h2 class="text-lg font-semibold text-highlighted">{{ t('adminCenter.audit.title') }}</h2>
      <p class="mt-1 text-sm text-muted">{{ t('adminCenter.audit.description') }}</p>
    </div>

    <UCard>
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-highlighted">{{ t('adminCenter.audit.loginTitle') }}</h3>
        <span v-if="history" class="text-xs text-muted">
          {{ t('adminCenter.common.total', { total: history.total }) }}
        </span>
      </div>

      <p v-if="historyQuery.isPending.value" class="mt-4 text-sm text-muted">
        {{ t('common.loading') }}
      </p>
      <p v-else-if="historyQuery.isError.value" class="mt-4 text-sm text-error">
        {{ t('adminCenter.common.loadFailed') }}
      </p>
      <p v-else-if="!history || history.items.length === 0" class="mt-4 text-sm text-muted">
        {{ t('adminCenter.audit.empty') }}
      </p>
      <template v-else>
        <div class="mt-3 overflow-x-auto">
          <table class="w-full min-w-[720px] text-sm" data-testid="admin-audit-table">
            <thead>
              <tr class="border-b border-default text-left text-xs text-muted">
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.audit.time') }}</th>
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.audit.user') }}</th>
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.audit.event') }}</th>
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.audit.device') }}</th>
                <th class="py-2 font-medium">{{ t('adminCenter.audit.ip') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in history.items"
                :key="item.id"
                class="border-b border-default/60 last:border-0"
                data-testid="admin-audit-row"
              >
                <td class="py-2.5 pr-3 whitespace-nowrap text-xs text-muted">{{ formatDate(item.createdAt) }}</td>
                <td class="py-2.5 pr-3">
                  <div class="font-medium text-highlighted">{{ item.nickname || item.email }}</div>
                  <div class="text-xs text-muted">{{ item.email }}</div>
                </td>
                <td class="py-2.5 pr-3">
                  <UBadge color="neutral" variant="soft" size="sm">{{ t('adminCenter.audit.loginSuccess') }}</UBadge>
                </td>
                <td class="py-2.5 pr-3 text-xs text-toned">{{ deviceLabel(item.userAgent) }}</td>
                <td class="py-2.5 text-xs text-muted">{{ item.ipAddress || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="history.totalPages > 1"
          class="mt-3 flex items-center justify-between gap-2 border-t border-default pt-3"
        >
          <span class="text-xs text-muted">
            {{ t('adminCenter.common.pageOf', { page: history.page, total: history.totalPages }) }}
          </span>
          <div class="flex gap-2">
            <UButton
              variant="outline"
              color="neutral"
              size="sm"
              :disabled="history.page <= 1"
              @click="goPage(history.page - 1)"
            >
              {{ t('adminCenter.common.prevPage') }}
            </UButton>
            <UButton
              variant="outline"
              color="neutral"
              size="sm"
              :disabled="history.page >= history.totalPages"
              @click="goPage(history.page + 1)"
            >
              {{ t('adminCenter.common.nextPage') }}
            </UButton>
          </div>
        </div>
      </template>
    </UCard>
  </div>
</template>
