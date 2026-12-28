<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionAuditDto } from '@/api/audit'

defineProps<{
  audit?: SubmissionAuditDto | null
}>()

const { t } = useI18n()
</script>

<template>
  <div
    v-if="audit"
    class="mt-1 space-y-0.5 text-[11px] leading-4 text-muted"
    data-testid="submission-audit-meta"
  >
    <div class="break-all">
      <span class="font-medium">{{ t('adminCenter.reviewCenter.submission.ip') }}:</span>
      {{ audit.ipAddress || '—' }}
    </div>
    <div class="break-all" :title="audit.userAgent || ''">
      <span class="font-medium">{{ t('adminCenter.reviewCenter.submission.ua') }}:</span>
      {{ audit.userAgent || '—' }}
    </div>
  </div>
</template>
