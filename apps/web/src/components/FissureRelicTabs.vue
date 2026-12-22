<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()

const tabs = computed(() => [
  { name: 'fissures', label: t('fissures.tabFissures'), testId: 'tab-fissures' },
  { name: 'relics', label: t('fissures.tabRelics'), testId: 'tab-relics' },
])

function isActive(name: string): boolean {
  return route.name === name
}
</script>

<template>
  <nav
    class="flex items-center gap-1 border-b border-default"
    role="tablist"
    :aria-label="t('fissures.tabsLabel')"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      role="tab"
      :aria-selected="isActive(tab.name)"
      :data-testid="tab.testId"
      class="-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors"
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
