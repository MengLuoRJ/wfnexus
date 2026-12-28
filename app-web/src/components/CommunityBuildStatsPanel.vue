<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatStatValue, type CommunityBuildStats } from '@/lib/community'

defineProps<{
  stats: CommunityBuildStats
}>()

const { t } = useI18n()
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-3" data-testid="build-stats">
      <div v-if="stats.damage.length > 0" class="space-y-2">
        <p class="text-xs font-medium tracking-wide text-muted uppercase">
          {{ t('community.detail.damageBreakdown') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <div
            v-for="entry in stats.damage"
            :key="entry.key"
            class="flex items-center gap-1.5 rounded-lg border border-default bg-default/60 px-2.5 py-1 text-sm"
          >
            <span class="text-muted">{{ t(`community.damage.${entry.key}`) }}</span>
            <span class="font-medium text-highlighted">
              {{ formatStatValue({ key: entry.key, value: entry.value, format: 'decimal' }) }}
            </span>
          </div>
        </div>
      </div>
      <div v-if="stats.stats.length > 0" class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="entry in stats.stats"
          :key="entry.key"
          class="flex items-center justify-between gap-3 rounded-lg border border-default bg-default/60 px-3 py-2 text-sm"
          :data-testid="`stat-${entry.key}`"
        >
          <span class="text-muted">{{ t(`community.stats.${entry.key}`) }}</span>
          <span class="font-semibold text-highlighted">{{ formatStatValue(entry) }}</span>
        </div>
      </div>
    </div>

    <div class="space-y-2" data-testid="build-special-effects">
      <p class="text-xs font-medium tracking-wide text-muted uppercase">
        {{ t('community.detail.effectsTitle') }}
      </p>
      <ul v-if="stats.specialEffects.length > 0" class="space-y-1 text-sm text-toned">
        <li
          v-for="(effect, index) in stats.specialEffects"
          :key="index"
          class="rounded-lg bg-elevated/50 px-2.5 py-1.5"
        >
          {{ effect }}
        </li>
      </ul>
      <p v-else class="text-sm text-muted">{{ t('community.editor.noEffects') }}</p>
    </div>
  </div>
</template>
