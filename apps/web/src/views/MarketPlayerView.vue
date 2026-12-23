<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import { fetchMarketPlayer, giveMarketCredit, marketKeys } from '@/api/market'
import MarketContextBar from '@/components/MarketContextBar.vue'
import { useMarketContext } from '@/composables/useMarketContext'
import { marketErrorMessage } from '@/lib/market'

const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const { realm } = useMarketContext()

const targetUserId = computed(() => String(route.params.userId ?? ''))

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const playerQuery = useQuery({
  queryKey: computed(() => marketKeys.player(targetUserId.value, realm.value)),
  queryFn: () => fetchMarketPlayer(targetUserId.value, realm.value),
  enabled: computed(() => Boolean(targetUserId.value)),
  staleTime: 10_000,
})

const player = computed(() => playerQuery.data.value ?? null)
const crediting = ref(false)

useHead({
  title: computed(() => {
    const name = player.value?.gameName
    return name ? `${name} · ${t('meta.marketTitle')}` : t('meta.marketTitle')
  }),
})

function goLogin() {
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
}

async function giveCredit() {
  if (!player.value || crediting.value) return
  crediting.value = true
  try {
    await giveMarketCredit(player.value.userId, realm.value)
    toast.add({ title: t('market.player.creditSuccess'), color: 'success' })
    await queryClient.invalidateQueries({
      queryKey: marketKeys.player(player.value.userId, realm.value),
    })
  } catch (error) {
    toast.add({
      title: marketErrorMessage(error, (key) => t(key)),
      color: 'error',
    })
  } finally {
    crediting.value = false
  }
}
</script>

<template>
  <div class="space-y-5" data-testid="market-player-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <UButton
          :to="{ name: 'market-home' }"
          variant="ghost"
          color="neutral"
          size="xs"
          icon="i-lucide-arrow-left"
        >
          {{ t('market.item.back') }}
        </UButton>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-highlighted">
          {{ t('market.player.title') }}
        </h1>
      </div>
      <MarketContextBar />
    </div>

    <UCard v-if="playerQuery.isPending.value">
      <div class="space-y-3">
        <div class="h-12 w-1/2 animate-pulse rounded-xl bg-elevated" />
        <div class="h-4 w-1/3 animate-pulse rounded bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="playerQuery.isError.value || !player">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="marketErrorMessage(playerQuery.error.value, (key) => t(key), t('market.player.notFound'))"
        />
        <UButton variant="outline" color="neutral" @click="playerQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else>
      <UCard>
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex items-center gap-3">
            <span
              class="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xl font-semibold text-primary"
            >
              {{ (player.gameName ?? '?').slice(0, 1).toUpperCase() }}
            </span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-xl font-semibold text-highlighted">
                  {{ player.gameName ?? t('market.player.unboundName') }}
                </h2>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ player.realm === 'cn' ? t('market.realmCn') : t('market.realmGlobal') }}
                </UBadge>
                <UBadge
                  :color="player.status === 'online' ? 'success' : player.status === 'ingame' ? 'info' : 'neutral'"
                  variant="soft"
                  size="sm"
                  data-testid="market-player-status"
                >
                  <span
                    class="me-1 inline-block size-1.5 rounded-full"
                    :class="player.status === 'online' ? 'bg-green-500' : player.status === 'ingame' ? 'bg-blue-500' : 'bg-slate-400'"
                  />
                  {{ t(`market.wmStatus.${player.status}`) }}
                </UBadge>
              </div>
              <p class="mt-1 text-sm text-muted">{{ t('market.player.memberHint') }}</p>
            </div>
          </div>

          <div class="flex flex-col items-start gap-2 sm:items-end">
            <div class="flex items-center gap-1.5 text-primary">
              <UIcon name="i-lucide-thumbs-up" class="size-5" />
              <span class="text-2xl font-bold">{{ player.credit }}</span>
              <span class="text-sm text-muted">{{ t('market.stats.credit') }}</span>
            </div>
            <UButton v-if="!player.viewer.loggedIn" size="sm" @click="goLogin">
              {{ t('market.player.loginToCredit') }}
            </UButton>
            <UButton
              v-else
              size="sm"
              :loading="crediting"
              :disabled="
                player.viewer.isSelf ||
                player.viewer.alreadyCreditedThisMonth ||
                !player.viewer.canCredit
              "
              @click="giveCredit"
            >
              {{ t('market.player.giveCredit') }}
            </UButton>
            <p v-if="player.viewer.isSelf" class="text-xs text-muted">
              {{ t('market.player.cannotSelf') }}
            </p>
            <p v-else-if="player.viewer.loggedIn && player.viewer.alreadyCreditedThisMonth" class="text-xs text-muted">
              {{ t('market.player.alreadyCredited') }}
            </p>
            <p
              v-else-if="player.viewer.loggedIn && !player.viewer.emailVerified"
              class="text-xs text-warning"
            >
              {{ t('market.player.verifyEmailRequired') }}
            </p>
          </div>
        </div>
        <p class="mt-4 rounded-lg bg-elevated/50 px-3 py-2 text-xs leading-5 text-muted">
          {{ t('market.player.creditRule') }}
        </p>
      </UCard>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <UCard>
          <p class="text-xs text-muted">{{ t('market.player.activeSell') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ player.stats.activeSell }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.player.activeBuy') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ player.stats.activeBuy }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.completedOrders') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ player.stats.completedOrders }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.soldVolume') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ player.stats.soldVolume }}</p>
        </UCard>
        <UCard>
          <p class="text-xs text-muted">{{ t('market.stats.boughtVolume') }}</p>
          <p class="mt-1 text-xl font-semibold text-highlighted">{{ player.stats.boughtVolume }}</p>
        </UCard>
      </div>
    </template>
  </div>
</template>
