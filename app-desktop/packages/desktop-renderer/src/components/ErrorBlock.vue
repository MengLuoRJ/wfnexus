<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{ message?: string; compact?: boolean }>(), {
  message: '',
  compact: false,
})
defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-2 text-center"
    :class="compact ? 'py-6' : 'py-12'">
    <div class="flex size-10 items-center justify-center rounded-full bg-error/10 text-error">
      <UIcon name="i-tabler-alert-triangle" class="size-5" />
    </div>
    <p class="text-sm font-medium text-default">{{ t('common.error') }}</p>
    <p v-if="message" class="max-w-lg break-words text-xs text-muted">{{ message }}</p>
    <UButton
      size="xs"
      color="neutral"
      variant="subtle"
      icon="i-tabler-refresh"
      @click="$emit('retry')">
      {{ t('common.retry') }}
    </UButton>
  </div>
</template>
