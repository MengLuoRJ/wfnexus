<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  OFFLINE_BOARD_DEFS,
  boardKey,
  cacheState,
  isBoardStale,
} from '@/lib/offline/cache'

const { t } = useI18n()
const showSuccess = ref(false)
let successTimer: number | undefined

watch(
  () => cacheState.successPulse,
  (value) => {
    if (!value) return
    showSuccess.value = true
    if (successTimer) clearTimeout(successTimer)
    successTimer = window.setTimeout(() => {
      showSuccess.value = false
    }, 3000)
  },
)

onBeforeUnmount(() => {
  if (successTimer) clearTimeout(successTimer)
})

const hasStaleBoard = computed(() => {
  if (!cacheState.enabled) return false
  return OFFLINE_BOARD_DEFS.some((def) => {
    const meta = cacheState.boards[boardKey(def.id, cacheState.currentRealm, cacheState.currentLang)]
    return meta ? isBoardStale(meta) : false
  })
})

const warning = computed(() => cacheState.enabled && (hasStaleBoard.value || Boolean(cacheState.lastError)))

const icon = computed(() => {
  if (!cacheState.enabled) return 'i-tabler-cloud-download'
  if (cacheState.updating) return 'i-tabler-loader-2'
  if (showSuccess.value) return 'i-tabler-check'
  if (warning.value) return 'i-tabler-alert-triangle'
  return 'i-tabler-cloud-check'
})

const label = computed(() => {
  if (!cacheState.enabled) return t('offlineCache.button')
  if (cacheState.updating) return t('offlineCache.updating')
  if (warning.value) return t('offlineCache.expiredShort')
  return t('offlineCache.button')
})
</script>

<template>
  <UButton
    :to="{ name: 'offline-cache' }"
    :variant="cacheState.enabled ? 'solid' : 'outline'"
    :color="cacheState.enabled ? 'primary' : 'neutral'"
    size="sm"
    :icon="icon"
    :aria-label="t('offlineCache.button')"
    :title="warning ? t('offlineCache.warningHint') : label"
    :class="cacheState.updating ? 'pointer-events-auto' : ''"
    data-testid="offline-cache-button"
  >
    <span class="hidden sm:inline">{{ label }}</span>
    <UIcon
      v-if="cacheState.updating"
      name="i-tabler-loader-2"
      class="hidden size-3 animate-spin sm:inline"
    />
  </UButton>
</template>
