<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { fetchMe } from '@/api/me'
import { sessionQueryKey } from '@/api/auth'
import {
  cancelAccountDeletion,
  downloadAccountExport,
  type ExportScope,
} from '@/api/account'
import { getApiErrorCode } from '@/api/security'

const { t, locale } = useI18n()
const router = useRouter()
const queryClient = useQueryClient()
const toast = useToast()

useHead({ title: computed(() => t('accountDeletion.pendingMetaTitle')) })

const { data: me, isPending, isError, refetch } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
})

const now = ref(Date.now())
const timer = window.setInterval(() => {
  now.value = Date.now()
}, 1000)
onBeforeUnmount(() => window.clearInterval(timer))

const deletion = computed(() => me.value?.deletion ?? null)
const scheduledAt = computed(() => {
  const value = deletion.value?.scheduledDeleteAt
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
})

const remainingMs = computed(() => {
  if (!scheduledAt.value) return 0
  return Math.max(0, scheduledAt.value.getTime() - now.value)
})
const remaining = computed(() => {
  const totalSeconds = Math.floor(remainingMs.value / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds }
})
const isDue = computed(() => remainingMs.value <= 0)

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

const downloading = ref<ExportScope | null>(null)
async function download(scope: ExportScope) {
  if (downloading.value) return
  downloading.value = scope
  try {
    await downloadAccountExport(scope)
  } catch {
    toast.add({
      title: t('accountDeletion.errors.downloadFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    downloading.value = null
  }
}

const cancelOpen = ref(false)
const cancelStep = ref<1 | 2>(1)
const canceling = ref(false)
const cancelError = ref('')

function openCancel() {
  cancelStep.value = 1
  cancelError.value = ''
  cancelOpen.value = true
}

function closeCancel() {
  if (canceling.value) return
  cancelOpen.value = false
}

async function confirmCancel() {
  if (canceling.value) return
  canceling.value = true
  cancelError.value = ''
  try {
    await cancelAccountDeletion()
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me'] }),
      queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
    ])
    cancelOpen.value = false
    toast.add({
      title: t('accountDeletion.cancelSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    await router.replace({ name: 'account' })
  } catch (error) {
    const code = getApiErrorCode(error)
    if (code === 'DELETION_DUE') cancelError.value = t('accountDeletion.errors.deletionDue')
    else if (code === 'NO_PENDING_DELETION') cancelError.value = t('accountDeletion.errors.noPending')
    else cancelError.value = t('accountDeletion.errors.cancelFailed')
  } finally {
    canceling.value = false
  }
}

watch(
  () => me.value,
  (value) => {
    if (value && !value.deletion?.pending) {
      void router.replace({ name: 'account' })
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-5" data-testid="account-deletion-pending-page">
    <UCard v-if="isPending && !me">
      <p class="text-sm text-muted">{{ t('common.loading') }}</p>
    </UCard>

    <UCard v-else-if="isError && !me">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="t('settings.loadFailedTitle')"
          :description="t('settings.loadFailedDescription')"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="me">
      <div class="flex items-center gap-3">
        <span
          class="flex size-12 shrink-0 items-center justify-center rounded-full border border-error/30 bg-error/10 text-error"
          aria-hidden="true"
        >
          <UIcon name="i-tabler-user-off" class="size-6" />
        </span>
        <div class="min-w-0">
          <h1 class="text-xl font-bold tracking-tight text-highlighted">
            {{ t('accountDeletion.pendingTitle') }}
          </h1>
          <p class="mt-0.5 text-sm text-muted">{{ t('accountDeletion.pendingDescription') }}</p>
        </div>
      </div>

      <UCard>
        <div class="space-y-4">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-tabler-clock"
            :title="t('accountDeletion.pendingStatusTitle')"
            :description="t('accountDeletion.pendingStatusDescription', { days: deletion?.graceDays ?? 7 })"
          />
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <dt class="text-xs font-medium tracking-wide text-muted uppercase">
                {{ t('accountDeletion.requestedAt') }}
              </dt>
              <dd class="mt-1 text-sm text-highlighted">{{ formatDateTime(deletion?.requestedAt) }}</dd>
            </div>
            <div>
              <dt class="text-xs font-medium tracking-wide text-muted uppercase">
                {{ t('accountDeletion.scheduledAt') }}
              </dt>
              <dd class="mt-1 text-sm text-highlighted">{{ formatDateTime(deletion?.scheduledDeleteAt) }}</dd>
            </div>
          </div>
          <div class="rounded-xl border border-default bg-elevated/30 px-4 py-3">
            <p class="text-xs text-muted">{{ t('accountDeletion.remainingLabel') }}</p>
            <p class="mt-1 text-lg font-semibold text-highlighted" data-testid="account-deletion-countdown">
              {{
                isDue
                  ? t('accountDeletion.remainingDue')
                  : t('accountDeletion.remainingValue', remaining)
              }}
            </p>
          </div>
          <p class="text-xs leading-5 text-muted">{{ t('accountDeletion.pendingBlockedNote') }}</p>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">{{ t('accountDeletion.pendingDownloadTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('accountDeletion.pendingDownloadDescription') }}</p>
        </template>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="scope in (['account', 'global', 'cn'] as const)"
            :key="scope"
            variant="outline"
            color="neutral"
            icon="i-tabler-download"
            :loading="downloading === scope"
            :disabled="Boolean(downloading)"
            :data-testid="`pending-download-export-${scope}`"
            @click="download(scope)"
          >
            {{ t(`accountDeletion.download_${scope}`) }}
          </UButton>
        </div>
      </UCard>

      <UCard>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-semibold text-highlighted">{{ t('accountDeletion.cancelTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('accountDeletion.cancelDescription') }}</p>
          </div>
          <UButton
            color="primary"
            :disabled="isDue"
            data-testid="open-cancel-deletion"
            @click="openCancel"
          >
            {{ t('accountDeletion.cancelButton') }}
          </UButton>
        </div>
      </UCard>
    </template>

    <UModal
      v-model:open="cancelOpen"
      :title="cancelStep === 1 ? t('accountDeletion.cancelModalTitle') : t('accountDeletion.cancelSecondTitle')"
      :description="cancelStep === 1 ? t('accountDeletion.cancelModalDescription') : t('accountDeletion.cancelSecondDescription')"
    >
      <template #body>
        <div class="space-y-4" data-testid="cancel-deletion-modal">
          <UAlert
            v-if="cancelStep === 1"
            color="info"
            variant="subtle"
            icon="i-tabler-info-circle"
            :description="t('accountDeletion.cancelModalBody')"
          />
          <UAlert
            v-else
            color="warning"
            variant="subtle"
            icon="i-tabler-alert-triangle"
            :description="t('accountDeletion.cancelSecondBody')"
          />
          <UAlert
            v-if="cancelError"
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :description="cancelError"
          />
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" color="neutral" :disabled="canceling" @click="closeCancel">
              {{ cancelStep === 1 ? t('common.cancel') : t('accountDeletion.back') }}
            </UButton>
            <UButton
              v-if="cancelStep === 1"
              color="primary"
              data-testid="cancel-deletion-next"
              @click="cancelStep = 2"
            >
              {{ t('accountDeletion.cancelContinue') }}
            </UButton>
            <UButton
              v-else
              color="primary"
              :loading="canceling"
              :disabled="canceling"
              data-testid="cancel-deletion-confirm"
              @click="confirmCancel"
            >
              {{ t('accountDeletion.cancelConfirmButton') }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
