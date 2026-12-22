<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

type SectionKey = 'items' | 'mods' | 'compendium'

defineProps<{
  active: SectionKey
}>()

const { t } = useI18n()

const tabs = computed<{ key: SectionKey; label: string; route: string; testId: string }[]>(() => [
  {
    key: 'items',
    label: t('codexHub.sections.items'),
    route: 'codex-items',
    testId: 'codex-section-items',
  },
  {
    key: 'mods',
    label: t('codexHub.sections.mods'),
    route: 'codex-mods',
    testId: 'codex-section-mods',
  },
  {
    key: 'compendium',
    label: t('codexHub.sections.compendium'),
    route: 'codex-compendium',
    testId: 'codex-section-compendium',
  },
])
</script>

<template>
  <nav
    class="flex flex-wrap items-center gap-1 border-b border-default"
    :aria-label="t('codexHub.sectionsLabel')"
    data-testid="codex-section-tabs"
  >
    <RouterLink
      :to="{ name: 'codex-home' }"
      class="me-2 inline-flex items-center gap-1.5 px-1 py-2 text-xs font-medium text-muted transition-colors hover:text-highlighted"
      data-testid="codex-section-home"
    >
      <UIcon name="i-lucide-library-big" class="size-3.5" />
      {{ t('codexHub.home') }}
    </RouterLink>
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="{ name: tab.route }"
      :aria-current="active === tab.key ? 'page' : undefined"
      :data-testid="tab.testId"
      class="-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors"
      :class="
        active === tab.key
          ? 'border-primary text-highlighted'
          : 'border-transparent text-muted hover:text-highlighted'
      "
    >
      {{ tab.label }}
    </RouterLink>
  </nav>
</template>
