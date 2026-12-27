<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import OfflineCacheCard from '@/components/OfflineCacheCard.vue'

const { t } = useI18n()
useHead({ title: computed(() => t('meta.offlineCacheTitle')) })
</script>

<template>
  <div class="mx-auto w-full max-w-4xl space-y-5" data-testid="offline-cache-page">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-highlighted">{{ t('offlineCache.pageTitle') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ t('offlineCache.pageDescription') }}</p>
    </div>
    <OfflineCacheCard />
  </div>
</template>
