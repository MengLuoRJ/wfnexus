<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  exitExpiredOfflineSession,
  initOfflineSession,
  offlineSessionState,
} from '@/lib/offline/session'

const { t } = useI18n()
const router = useRouter()
const queryClient = useQueryClient()

let timer: number | undefined

onMounted(() => {
  initOfflineSession()
  timer = window.setInterval(() => {
    offlineSessionState.now = Date.now()
  }, 60_000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const expired = computed(() => offlineSessionState.expired && Boolean(offlineSessionState.snapshot))

async function exitExpired(): Promise<void> {
  await exitExpiredOfflineSession()
  queryClient.clear()
  await router.replace({ name: 'home' })
}
</script>

<template>
  <div v-if="expired" class="mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-6">
    <UAlert
      color="warning"
      variant="subtle"
      icon="i-tabler-lock"
      :title="t('offlineCache.loginExpiredTitle')"
      :description="t('offlineCache.loginExpiredDescription')"
      data-testid="offline-login-expired-banner"
    >
      <template #actions>
        <UButton size="xs" variant="outline" color="warning" data-testid="offline-login-exit" @click="exitExpired">
          {{ t('offlineCache.exitOfflineLogin') }}
        </UButton>
      </template>
    </UAlert>
  </div>
</template>
