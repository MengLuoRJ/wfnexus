<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()

const tabs = computed(() => [
  { name: 'items', label: t('database.tabs.items'), testId: 'database-tab-items' },
  { name: 'mods', label: t('database.tabs.mods'), testId: 'database-tab-mods' },
  { name: 'resources', label: t('database.tabs.resources'), testId: 'database-tab-resources' },
  { name: 'drops', label: t('database.tabs.drops'), testId: 'database-tab-drops' },
])

function isActive(name: string): boolean {
  return route.name === name
}
</script>

<template>
  <nav
    class="flex items-center gap-1 overflow-x-auto border-b border-default"
    role="tablist"
    :aria-label="t('database.tabsLabel')"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      role="tab"
      :aria-selected="isActive(tab.name)"
      :data-testid="tab.testId"
      class="-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors"
      :class="
        isActive(tab.name)
          ? 'border-primary text-highlighted'
          : 'border-transparent text-muted hover:text-highlighted'
      "
    >
      {{ tab.label }}
    </RouterLink>
  </nav>
</template>
