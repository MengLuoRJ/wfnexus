<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MarketPresenceStatus } from '@/api/market'
import type { MarketOrderRowModel } from '@/lib/market'

const props = defineProps<{
  row: MarketOrderRowModel
}>()

const emit = defineEmits<{
  player: []
  copy: []
  edit: []
}>()

const { t } = useI18n()

const GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-[minmax(0,1.4fr)_5.5rem_4.5rem_5.5rem_5.5rem_4.5rem_minmax(0,14.5rem)] lg:items-center lg:gap-3'

function statusLabel(status: MarketPresenceStatus): string {
  return t(`market.wmStatus.${status}`)
}

function statusClass(status: MarketPresenceStatus): string {
  if (status === 'ingame') return 'text-info'
  if (status === 'online') return 'text-success'
  return 'text-muted'
}

function statusDotClass(status: MarketPresenceStatus): string {
  if (status === 'ingame') return 'bg-blue-500'
  if (status === 'online') return 'bg-green-500'
  return 'bg-slate-400'
}

function primaryRankLabel(): string {
  if (props.row.rank !== null) return `R${props.row.rank}`
  return props.row.rankSubLabel ?? '—'
}

function secondaryRankLabel(): string | null {
  if (props.row.rank === null) return null
  return props.row.rankSubLabel
}
</script>

<template>
  <article
    class="rounded-xl border border-default px-3 py-2.5"
    :class="GRID_CLASS"
    data-testid="market-order-row"
  >
    <div class="col-span-2 flex min-w-0 items-center gap-2.5 lg:col-span-1">
      <button
        v-if="row.userId"
        type="button"
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary"
        :aria-label="row.userName"
        @click="emit('player')"
      >
        {{ row.userName.slice(0, 1).toUpperCase() }}
      </button>
      <span
        v-else
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary"
      >
        {{ row.userName.slice(0, 1).toUpperCase() }}
      </span>
      <button
        v-if="row.userId"
        type="button"
        class="truncate text-sm font-medium text-highlighted hover:text-primary"
        @click="emit('player')"
      >
        {{ row.userName }}
      </button>
      <span v-else class="truncate text-sm font-medium text-highlighted">
        {{ row.userName }}
      </span>
    </div>

    <div>
      <span class="mb-0.5 block text-[10px] text-muted lg:hidden">{{ t('market.columns.status') }}</span>
      <span class="inline-flex items-center gap-1.5 text-xs" :class="statusClass(row.status)">
        <span class="size-1.5 rounded-full" :class="statusDotClass(row.status)" />
        {{ statusLabel(row.status) }}
      </span>
    </div>

    <div>
      <span class="mb-0.5 block text-[10px] text-muted lg:hidden">
        {{ t('market.columns.reputation') }}
      </span>
      <span class="inline-flex items-center gap-1 text-sm text-highlighted">
        <UIcon name="i-lucide-thumbs-up" class="size-3.5 text-muted" />
        {{ row.reputation }}
      </span>
    </div>

    <div>
      <span class="mb-0.5 block text-[10px] text-muted lg:hidden">{{ t('market.columns.price') }}</span>
      <span class="text-base leading-none font-semibold text-highlighted">
        {{ row.price }}
        <span class="text-xs font-normal text-muted">{{ t('market.platinum') }}</span>
      </span>
    </div>

    <div>
      <span class="mb-0.5 block text-[10px] text-muted lg:hidden">
        {{ t('market.columns.quantity') }}
      </span>
      <span class="block text-sm font-medium text-highlighted">x{{ row.quantity }}</span>
      <span v-if="row.perTrade" class="block text-[11px] text-muted">
        {{ t('market.perTradeShort', { count: row.perTrade }) }}
      </span>
    </div>

    <div>
      <span class="mb-0.5 block text-[10px] text-muted lg:hidden">{{ t('market.columns.rank') }}</span>
      <span class="block text-sm font-medium text-highlighted">{{ primaryRankLabel() }}</span>
      <span v-if="secondaryRankLabel()" class="block text-[11px] text-muted">
        {{ secondaryRankLabel() }}
      </span>
      <span v-if="row.extraLabel" class="block text-[11px] text-muted">{{ row.extraLabel }}</span>
    </div>

    <div class="col-span-2 flex items-center justify-between gap-2 lg:col-span-1 lg:justify-end">
      <div class="min-w-0 text-left text-[11px] leading-4 text-muted lg:text-right">
        <p class="flex items-center gap-1 font-medium text-highlighted lg:justify-end">
          <span class="whitespace-nowrap">{{ row.platformLabel }}</span>
          <span
            v-if="row.platformBadge"
            class="shrink-0 whitespace-nowrap rounded-full bg-elevated px-1.5 py-0.5 text-[10px] font-normal text-muted"
          >
            {{ row.platformBadge }}
          </span>
        </p>
        <p class="truncate">{{ row.timeLabel }}</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <UButton
          v-if="row.editable && row.mine"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="emit('edit')"
        >
          {{ t('market.edit') }}
        </UButton>
        <UButton size="xs" icon="i-lucide-copy" @click="emit('copy')">
          {{ t('market.copyWhisper') }}
        </UButton>
      </div>
    </div>
  </article>
</template>
