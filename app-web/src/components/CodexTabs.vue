<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CodexCategory } from '@/api/codex'
import {
  CODEX_CATEGORY_ROUTES,
  CODEX_COMPENDIUM_CATEGORY_KEYS,
} from '@/lib/codex'

const props = withDefaults(
  defineProps<{
    active: CodexCategory
    counts?: Partial<Record<CodexCategory, number>>
  }>(),
  { counts: () => ({}) },
)

const { t } = useI18n()

const tabs = computed(() =>
  CODEX_COMPENDIUM_CATEGORY_KEYS.map((category) => ({
    category,
    label: t(`codex.categories.${category}`),
    route: CODEX_CATEGORY_ROUTES[category],
    count: props.counts[category],
    testId: `codex-tab-${category}`,
  })),
)
</script>

<template>
  <nav
    class="flex flex-wrap items-center gap-1.5"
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
      :aria-current="active === tab.category ? 'page' : undefined"
      :data-testid="tab.testId"
      class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
      :class="
        active === tab.category
          ? 'border-primary bg-primary/15 text-primary'
          : 'border-default bg-elevated/30 text-muted hover:border-primary/40 hover:text-highlighted'
      "
    >
      <span>{{ tab.label }}</span>
      <span v-if="tab.count !== undefined" class="tabular-nums opacity-70">{{ tab.count }}</span>
    </RouterLink>
  </nav>
</template>
