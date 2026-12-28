<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ page: number; totalPages: number; total?: number }>()
const emit = defineEmits<{ 'update:page': [page: number] }>()
const { t } = useI18n()

function go(page: number) {
  const next = Math.max(1, Math.min(Math.max(1, props.totalPages), page))
  if (next !== props.page) emit('update:page', next)
}
</script>

<template>
  <div
    v-if="totalPages > 1"
    class="flex shrink-0 items-center justify-between gap-2 pt-2 text-xs text-muted">
    <span>
      {{ t('common.pageInfo', { page, pages: totalPages }) }}
      <template v-if="total !== undefined">· {{ t('common.total', { total }) }}</template>
    </span>
    <div class="flex items-center gap-1">
      <UButton
        icon="i-tabler-chevron-left"
        size="xs"
        color="neutral"
        variant="subtle"
        :disabled="page <= 1"
        :aria-label="t('common.previous')"
        @click="go(page - 1)" />
      <span class="min-w-12 text-center tabular-nums">{{ page }} / {{ totalPages }}</span>
      <UButton
        icon="i-tabler-chevron-right"
        size="xs"
        color="neutral"
        variant="subtle"
        :disabled="page >= totalPages"
        :aria-label="t('common.next')"
        @click="go(page + 1)" />
    </div>
  </div>
</template>
