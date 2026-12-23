<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  fetchMarketPresence,
  marketKeys,
  updateMarketPresence,
  type MarketPresenceStatus,
} from '@/api/market'
import { useMarketContext } from '@/composables/useMarketContext'
import { marketErrorMessage } from '@/lib/market'

const STATUSES: MarketPresenceStatus[] = ['ingame', 'online', 'offline']

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const { realm } = useMarketContext()

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const presenceKey = computed(() => marketKeys.presence(realm.value))
const presenceQuery = useQuery({
  queryKey: presenceKey,
  queryFn: () => fetchMarketPresence(realm.value),
  enabled: computed(() => Boolean(user.value)),
  staleTime: 30_000,
})

const current = computed<MarketPresenceStatus>(() => presenceQuery.data.value?.status ?? 'offline')
const saving = ref<MarketPresenceStatus | null>(null)

const statusItems = computed(() =>
  STATUSES.map((status) => ({
    value: status,
    label: t(`market.wmStatus.${status}`),
    dot: dotClass(status),
  })),
)

function dotClass(status: MarketPresenceStatus): string {
  if (status === 'ingame') return 'bg-blue-500'
  if (status === 'online') return 'bg-green-500'
  return 'bg-slate-400'
}

async function setStatus(value: string | number | undefined) {
  const status = String(value ?? '') as MarketPresenceStatus
  if (!user.value || saving.value || !STATUSES.includes(status) || status === current.value) return
  saving.value = status
  try {
    const result = await updateMarketPresence(realm.value, status)
    queryClient.setQueryData(presenceKey.value, result)
    await queryClient.invalidateQueries({ queryKey: ['market'] })
  } catch (error) {
    toast.add({
      title: marketErrorMessage(error, (key) => t(key)),
      color: 'error',
    })
  } finally {
    saving.value = null
  }
}
</script>

<template>
  <div
    v-if="user"
    class="inline-flex items-center"
    data-testid="market-presence-switch"
  >
    <USelect
      :model-value="current"
      :items="statusItems"
      value-key="value"
      label-key="label"
      size="xs"
      class="w-28"
      :aria-label="t('market.presenceLabel')"
      :disabled="saving !== null"
      data-testid="market-presence-select"
      @update:model-value="setStatus"
    >
      <template #leading="{ item }">
        <span
          class="size-2 shrink-0 rounded-full"
          :class="item?.dot ?? dotClass(current)"
          aria-hidden="true"
        />
      </template>
      <template #item-leading="{ item }">
        <span class="size-2 shrink-0 rounded-full" :class="item.dot" aria-hidden="true" />
      </template>
    </USelect>
  </div>
</template>
