<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  OFFLINE_BOARD_DEFS,
  boardKey,
  cacheState,
  deleteOfflineCache,
  disableOfflineCache,
  enableOfflineCache,
  estimateOfflineUsage,
  formatCacheBytes,
  getBoardMeta,
  isBoardStale,
  refreshOfflineCache,
} from '@/lib/offline/cache'

const { t, locale } = useI18n()
const usage = ref(0)
const confirmDelete = ref(false)

const boards = computed(() =>
  OFFLINE_BOARD_DEFS.map((def) => {
    const meta = getBoardMeta(def.id)
    return {
      id: def.id,
      meta,
      stale: meta ? isBoardStale(meta) : false,
    }
  }),
)

const statusKey = computed(() => {
  if (!cacheState.enabled) return 'off'
  if (cacheState.updating) return 'updating'
  if (cacheState.lastError) return 'error'
  if (boards.value.some((board) => board.meta && board.stale)) return 'stale'
  return 'on'
})

const statusTone = computed(() => {
  if (statusKey.value === 'on') return 'success'
  if (statusKey.value === 'stale' || statusKey.value === 'error') return 'warning'
  if (statusKey.value === 'updating') return 'primary'
  return 'neutral'
})

function formatTime(iso: string | null | undefined): string {
  if (!iso) return t('offlineCache.never')
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return t('offlineCache.never')
  return new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

async function refreshUsage(): Promise<void> {
  usage.value = await estimateOfflineUsage()
}

async function enable(): Promise<void> {
  await enableOfflineCache()
  await refreshUsage()
}

async function refresh(): Promise<void> {
  if (!cacheState.enabled) {
    await enable()
    return
  }
  await refreshOfflineCache()
  await refreshUsage()
}

function disable(): void {
  disableOfflineCache()
}

async function remove(): Promise<void> {
  await deleteOfflineCache()
  confirmDelete.value = false
  await refreshUsage()
}

onMounted(() => {
  void refreshUsage()
})
</script>

<template>
  <UCard data-testid="offline-cache-card">
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
            <UIcon name="i-tabler-cloud-download" class="size-5 text-primary" />
            {{ t('offlineCache.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">{{ t('offlineCache.subtitle') }}</p>
        </div>
        <UBadge :color="statusTone" variant="soft" size="sm" data-testid="offline-cache-status">
          {{ t(`offlineCache.status.${statusKey}`) }}
        </UBadge>
      </div>
    </template>

    <div class="space-y-5">
      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-xl border border-default p-3">
          <p class="text-xs text-muted">{{ t('offlineCache.usage') }}</p>
          <p class="mt-1 text-sm font-semibold text-highlighted" data-testid="offline-cache-usage">
            {{ formatCacheBytes(usage) }}
          </p>
        </div>
        <div class="rounded-xl border border-default p-3">
          <p class="text-xs text-muted">{{ t('offlineCache.lastSuccess') }}</p>
          <p class="mt-1 text-sm font-semibold text-highlighted">
            {{ formatTime(cacheState.lastSuccessAt) }}
          </p>
        </div>
        <div class="rounded-xl border border-default p-3">
          <p class="text-xs text-muted">{{ t('offlineCache.statusLabel') }}</p>
          <p class="mt-1 text-sm font-semibold text-highlighted">
            {{ t(`offlineCache.status.${statusKey}`) }}
          </p>
        </div>
      </div>

      <UAlert
        v-if="cacheState.lastError"
        color="warning"
        variant="subtle"
        icon="i-tabler-alert-triangle"
        :title="t('offlineCache.errorTitle')"
        :description="cacheState.lastError"
      />

      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="!cacheState.enabled"
          icon="i-tabler-cloud-download"
          :loading="cacheState.updating"
          data-testid="offline-cache-enable"
          @click="enable"
        >
          {{ t('offlineCache.enable') }}
        </UButton>
        <template v-else>
          <UButton
            icon="i-tabler-refresh"
            :loading="cacheState.updating"
            data-testid="offline-cache-refresh"
            @click="refresh"
          >
            {{ cacheState.updating ? t('offlineCache.updating') : t('offlineCache.refresh') }}
          </UButton>
          <UButton
            variant="outline"
            color="neutral"
            icon="i-tabler-player-pause"
            data-testid="offline-cache-disable"
            @click="disable"
          >
            {{ t('offlineCache.disable') }}
          </UButton>
        </template>
        <UButton
          variant="outline"
          color="error"
          icon="i-tabler-trash"
          data-testid="offline-cache-delete"
          @click="confirmDelete = true"
        >
          {{ t('offlineCache.delete') }}
        </UButton>
      </div>

      <UAlert
        v-if="confirmDelete"
        color="error"
        variant="subtle"
        icon="i-tabler-alert-triangle"
        :title="t('offlineCache.deleteConfirmTitle')"
        :description="t('offlineCache.deleteConfirmDescription')"
      >
        <template #actions>
          <div class="flex gap-2">
            <UButton size="xs" color="error" data-testid="offline-cache-delete-confirm" @click="remove">
              {{ t('offlineCache.confirmDelete') }}
            </UButton>
            <UButton
              size="xs"
              variant="outline"
              color="neutral"
              data-testid="offline-cache-delete-cancel"
              @click="confirmDelete = false"
            >
              {{ t('offlineCache.cancel') }}
            </UButton>
          </div>
        </template>
      </UAlert>

      <div class="overflow-hidden rounded-xl border border-default">
        <div class="border-b border-default bg-elevated/40 px-3 py-2 text-xs font-medium text-muted">
          {{ t('offlineCache.boardsTitle') }}
        </div>
        <ul class="divide-y divide-default" data-testid="offline-cache-boards">
          <li
            v-for="board in boards"
            :key="board.id"
            class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
            :data-testid="`offline-cache-board-${board.id}`"
          >
            <span class="font-medium text-highlighted">{{ t(`offlineCache.boards.${board.id}`) }}</span>
            <span class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <template v-if="board.meta">
                <span>{{ formatTime(board.meta.savedAt) }}</span>
                <UBadge :color="board.stale ? 'warning' : 'success'" variant="soft" size="xs">
                  {{
                    board.stale
                      ? t('offlineCache.boardStale', { time: formatTime(board.meta.expiresAt) })
                      : t('offlineCache.boardReady')
                  }}
                </UBadge>
              </template>
              <UBadge v-else color="neutral" variant="soft" size="xs">
                {{ t('offlineCache.boardMissing') }}
              </UBadge>
            </span>
          </li>
        </ul>
      </div>

      <div class="space-y-1 text-xs leading-5 text-muted">
        <p>{{ t('offlineCache.scopeNote') }}</p>
        <p>{{ t('offlineCache.imageNote') }}</p>
        <p>{{ t('offlineCache.pwaNote') }}</p>
        <p>{{ t('offlineCache.keepNote') }}</p>
      </div>
    </div>
  </UCard>
</template>
