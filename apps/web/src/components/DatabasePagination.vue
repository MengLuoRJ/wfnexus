<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  page: number
  totalPages: number
}>()

const emit = defineEmits<{
  'update:page': [page: number]
}>()

const { t } = useI18n()
</script>

<template>
  <div
    v-if="totalPages > 1"
    class="flex flex-wrap items-center justify-between gap-2"
    data-testid="database-pagination"
  >
    <span class="text-xs text-muted" data-testid="pagination-info">
      {{ t('database.pagination.pageOf', { page, total: totalPages }) }}
    </span>
    <div class="flex items-center gap-2">
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        :disabled="page <= 1"
        data-testid="pagination-prev"
        @click="emit('update:page', page - 1)"
      >
        {{ t('database.pagination.prev') }}
      </UButton>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        :disabled="page >= totalPages"
        data-testid="pagination-next"
        @click="emit('update:page', page + 1)"
      >
        {{ t('database.pagination.next') }}
      </UButton>
    </div>
  </div>
</template>
