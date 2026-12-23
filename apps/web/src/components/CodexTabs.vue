<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CodexCategory } from '@/api/codex'
import {
  CODEX_CATEGORY_ROUTES,
  CODEX_COMPENDIUM_CATEGORY_KEYS,
} from '@/lib/codex'

defineProps<{
  active: CodexCategory
}>()

const { t } = useI18n()

const tabs = computed(() =>
  CODEX_COMPENDIUM_CATEGORY_KEYS.map((category) => ({
    category,
    label: t(`codex.categories.${category}`),
    route: CODEX_CATEGORY_ROUTES[category],
    testId: `codex-tab-${category}`,
  })),
)
</script>

<template>
  <nav
    class="flex items-center gap-1 overflow-x-auto border-b border-default"
    role="tablist"
    :aria-label="t('codex.tabsLabel')"
    data-testid="codex-tabs"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.category"
      :to="{ name: tab.route }"
      role="tab"
      :aria-selected="active === tab.category"
      :data-testid="tab.testId"
      class="-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors"
      :class="
        active === tab.category
          ? 'border-primary text-highlighted'
          : 'border-transparent text-muted hover:text-highlighted'
      "
    >
      {{ tab.label }}
    </RouterLink>
  </nav>
</template>
