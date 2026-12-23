<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SteelPath } from '@/api/worldstate'
import ModCard from '@/components/ModCard.vue'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'

defineProps<{
  steelPath: SteelPath | null
}>()

const { t } = useI18n()
const STEEL_ESSENCE_ICON = '/worldstate/rewards/steel-essence.png'
</script>

<template>
  <div v-if="steelPath" class="space-y-4">
    <div v-if="steelPath.currentReward" class="rounded-xl border border-default p-3.5">
      <div class="text-xs uppercase tracking-wide text-muted">
        {{ t('worldstate.steelPath.currentReward') }}
      </div>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5">
          <ModCard
            v-if="steelPath.currentReward.mod"
            size="sm"
            :mod="{ ...steelPath.currentReward.mod, name: steelPath.currentReward.name }"
          />
          <WorldStateItemIcon
            v-else
            :src="steelPath.currentReward.iconUrl"
            :alt="steelPath.currentReward.name"
            size="md"
          />
          <span class="min-w-0 truncate font-semibold text-highlighted">
            {{ steelPath.currentReward.name }}
          </span>
        </div>
        <UBadge color="warning" variant="soft" size="sm" class="gap-1">
          <img :src="STEEL_ESSENCE_ICON" alt="" class="size-4 object-contain" />
          <span>{{ t('worldstate.steelPath.cost', { cost: steelPath.currentReward.cost }) }}</span>
        </UBadge>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div v-for="group in [
        { key: 'rotation', label: t('worldstate.steelPath.rotation'), items: steelPath.rotation },
        { key: 'evergreens', label: t('worldstate.steelPath.evergreens'), items: steelPath.evergreens },
      ]" :key="group.key">
        <h4 class="text-sm font-medium text-highlighted">{{ group.label }}</h4>
        <ul class="mt-2 space-y-1.5 text-sm text-toned">
          <li
            v-for="reward in group.items"
            :key="reward.name"
            class="flex items-center justify-between gap-2 rounded-lg border border-default/70 bg-elevated/20 px-2.5 py-1.5"
          >
            <span class="flex min-w-0 items-center gap-2">
              <ModCard v-if="reward.mod" size="xs" :mod="{ ...reward.mod, name: reward.name }" />
              <WorldStateItemIcon v-else :src="reward.iconUrl" :alt="reward.name" />
              <span class="min-w-0 truncate">{{ reward.name }}</span>
            </span>
            <span class="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted">
              <img :src="STEEL_ESSENCE_ICON" alt="" class="size-3.5 object-contain" />
              <span>{{ t('worldstate.steelPath.cost', { cost: reward.cost }) }}</span>
            </span>
          </li>
        </ul>
      </div>
    </div>
  </div>
  <p v-else class="text-sm text-muted">{{ t('worldstate.notAvailable') }}</p>
</template>
