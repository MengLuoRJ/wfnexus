<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from '@/stores/preferences'

defineProps<{ title: string; subtitle?: string }>()

const { t } = useI18n()
const preferences = usePreferencesStore()
const realmLabel = computed(() =>
  preferences.realm === 'global' ? t('sidebar.realmGlobal') : t('sidebar.realmCn'),
)
const languageLabel = computed(() =>
  preferences.realm === 'cn' || preferences.preferredGlobalLocale === 'zh-CN'
    ? t('sidebar.langZh')
    : t('sidebar.langEn'),
)
</script>

<template>
  <div class="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-lg font-semibold tracking-tight text-default">{{ title }}</h1>
        <UBadge
          color="primary"
          variant="soft"
          size="sm"
          icon="i-tabler-world"
          data-testid="page-realm-badge">
          {{ realmLabel }} · PC
        </UBadge>
        <UBadge
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-tabler-language"
          data-testid="page-language-badge">
          {{ languageLabel }}
        </UBadge>
      </div>
      <p v-if="subtitle" class="mt-1 text-xs text-muted">{{ subtitle }}</p>
    </div>
    <div class="flex shrink-0 flex-wrap items-center gap-2">
      <slot />
    </div>
  </div>
</template>
