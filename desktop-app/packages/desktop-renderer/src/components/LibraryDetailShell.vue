<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineEmits<{ back: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="mb-3 flex shrink-0 items-center px-0.5">
      <UButton
        icon="i-tabler-arrow-left"
        color="neutral"
        variant="ghost"
        size="sm"
        data-testid="library-detail-back"
        @click="$emit('back')">
        {{ t('library.backToList') }}
      </UButton>
    </div>
    <div class="wf-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-1">
      <div class="mx-auto w-full max-w-5xl space-y-4">
        <slot />
      </div>
    </div>
  </div>
</template>
