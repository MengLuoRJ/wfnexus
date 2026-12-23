<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DropReward } from '@/api/worldstate'
import ModCard from '@/components/ModCard.vue'
import WorldStateItemIcon from '@/components/WorldStateItemIcon.vue'

const props = defineProps<{
  rewards: DropReward[]
  emptyLabel?: string
}>()

const { t, te, locale } = useI18n()

type BadgeColor = 'neutral' | 'success' | 'warning' | 'secondary'

function rarityLabel(rarity: string): string {
  const key = `worldstate.rewards.rarities.${rarity}`
  return te(key) ? t(key) : rarity
}

function rarityColor(rarity: string): BadgeColor {
  switch (rarity.toLowerCase()) {
    case 'uncommon':
      return 'success'
    case 'rare':
      return 'warning'
    case 'legendary':
      return 'secondary'
    default:
      return 'neutral'
  }
}

const rows = computed(() =>
  [...props.rewards]
    .sort((a, b) => b.chance - a.chance || a.name.localeCompare(b.name, locale.value))
    .map((reward) => ({
      ...reward,
      rarityText: rarityLabel(reward.rarity),
      rarityColor: rarityColor(reward.rarity),
    })),
)
</script>

<template>
  <div v-if="rows.length" class="overflow-hidden rounded-xl border border-default">
    <div
      class="grid grid-cols-[minmax(0,1fr)_5.5rem_4rem] items-center gap-x-3 bg-elevated/40 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted"
    >
      <span>{{ t('worldstate.rewards.item') }}</span>
      <span class="text-center">{{ t('worldstate.rewards.rarity') }}</span>
      <span class="text-right">{{ t('worldstate.rewards.chance') }}</span>
    </div>
    <div
      v-for="reward in rows"
      :key="`${reward.name}-${reward.rarity}-${reward.chance}`"
      class="grid grid-cols-[minmax(0,1fr)_5.5rem_4rem] items-center gap-x-3 border-t border-default px-3 py-2 text-sm"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <ModCard
          v-if="reward.mod"
          size="xs"
          :mod="{ ...reward.mod, name: reward.name }"
        />
        <WorldStateItemIcon v-else :src="reward.iconUrl" :alt="reward.name" />
        <span class="min-w-0 truncate text-highlighted" :title="reward.name">{{ reward.name }}</span>
      </div>
      <div class="flex justify-center">
        <UBadge :color="reward.rarityColor" variant="soft" size="sm" class="justify-center">
          {{ reward.rarityText }}
        </UBadge>
      </div>
      <span class="text-right font-mono text-xs tabular-nums text-toned">
        {{ reward.chance }}%
      </span>
    </div>
  </div>
  <p v-else class="rounded-xl border border-dashed border-default px-3 py-3 text-sm text-muted">
    {{ emptyLabel ?? t('worldstate.rewards.empty') }}
  </p>
</template>
