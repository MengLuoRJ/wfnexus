<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { fetchMe } from '@/api/me'
import {
  downloadAccountExport,
  requestAccountDeletion,
  type ExportScope,
} from '@/api/account'
import { getApiErrorCode } from '@/api/security'
import { sessionQueryKey } from '@/api/auth'

const { t } = useI18n()
const router = useRouter()
const queryClient = useQueryClient()
const toast = useToast()

const { data: me } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
})

const target = computed(() => me.value?.deletion?.confirmation ?? null)
const twoFactorEnabled = computed(() => Boolean(me.value?.user.twoFactorEnabled))

const open = ref(false)
const step = ref<'confirm' | 'twoFactor'>('confirm')
const confirmation = ref('')
const code = ref('')
const method = ref<'totp' | 'backup'>('totp')
const submitting = ref(false)
const downloading = ref<ExportScope | null>(null)
const error = ref('')

const ERROR_KEYS: Record<string, string> = {
  CONFIRMATION_MISMATCH: 'accountDeletion.errors.mismatch',
  TWO_FACTOR_REQUIRED: 'accountDeletion.errors.twoFactorRequired',
  INVALID_TWO_FACTOR_CODE: 'accountDeletion.errors.twoFactorInvalid',
  TWO_FACTOR_RATE_LIMITED: 'accountDeletion.errors.twoFactorRateLimited',
  DELETION_ALREADY_PENDING: 'accountDeletion.errors.alreadyPending',
  LAST_ADMIN_CANNOT_DELETE: 'accountDeletion.errors.lastAdmin',
}

function openModal() {
  step.value = 'confirm'
  confirmation.value = ''
  code.value = ''
  method.value = 'totp'
  error.value = ''
  open.value = true
}

function closeModal() {
  if (submitting.value) return
  open.value = false
  error.value = ''
}

function validationError(): string {
  if (!target.value) return t('accountDeletion.errors.unavailable')
  const value = confirmation.value.trim()
  if (!value) return t('accountDeletion.errors.confirmationRequired')
  const matches =
    target.value.type === 'email'
      ? value.toLowerCase() === target.value.value.toLowerCase()
      : value === target.value.value.trim()
  return matches ? '' : t('accountDeletion.errors.mismatch')
}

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

function continueFromConfirm() {
  error.value = validationError()
  if (error.value) return
  if (twoFactorEnabled.value) {
    step.value = 'twoFactor'
    code.value = ''
    return
  }
  void submitDeletion()
}

async function submitDeletion() {
  if (submitting.value) return
  error.value = ''
  if (twoFactorEnabled.value) {
    const value = code.value.trim()
    if (!value) {
      error.value = t('accountDeletion.errors.twoFactorRequired')
      return
    }
    if (method.value === 'totp' && !/^\d{6}$/.test(value)) {
      error.value = t('accountDeletion.errors.twoFactorFormat')
      return
    }
  }
  submitting.value = true
  try {
    await requestAccountDeletion({
      confirmation: confirmation.value.trim(),
      ...(twoFactorEnabled.value
        ? { twoFactorCode: code.value.trim(), twoFactorMethod: method.value }
        : {}),
    })
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me'] }),
      queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
    ])
    open.value = false
    await router.push({ name: 'account-deletion-pending' })
  } catch (err) {
    const codeValue = getApiErrorCode(err)
    const key = codeValue ? ERROR_KEYS[codeValue] : undefined
    error.value = key ? t(key) : t('accountDeletion.errors.failed')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <UCard data-testid="account-deletion-panel">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-tabler-user-off" class="size-4 text-error" />
        <h3 class="font-semibold text-highlighted">{{ t('accountDeletion.dangerTitle') }}</h3>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t('accountDeletion.dangerDescription') }}</p>
    </template>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm leading-6 text-muted">{{ t('accountDeletion.dangerHint') }}</p>
      <UButton
        color="error"
        variant="outline"
        icon="i-tabler-user-off"
        data-testid="open-account-deletion"
        @click="openModal"
      >
        {{ t('accountDeletion.openButton') }}
      </UButton>
    </div>
  </UCard>

  <UModal
    v-model:open="open"
    :title="t('accountDeletion.modalTitle')"
    :description="t('accountDeletion.modalDescription')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="space-y-4" data-testid="account-deletion-modal">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-triangle"
          :title="t('accountDeletion.warningTitle')"
          :description="t('accountDeletion.warningBody')"
        />

        <ul class="list-disc space-y-1.5 pl-5 text-xs leading-5 text-muted">
          <li>{{ t('accountDeletion.warningPending', { days: me?.deletion?.graceDays ?? 7 }) }}</li>
          <li>{{ t('accountDeletion.warningPublic') }}</li>
          <li>{{ t('accountDeletion.warningRetention') }}</li>
        </ul>

        <div class="rounded-lg border border-default bg-elevated/30 p-3">
          <p class="text-xs font-medium text-toned">{{ t('accountDeletion.downloadTitle') }}</p>
          <p class="mt-0.5 text-xs leading-5 text-muted">{{ t('accountDeletion.downloadHint') }}</p>
          <div class="mt-2.5 flex flex-wrap gap-2">
            <UButton
              v-for="scope in (['account', 'global', 'cn'] as const)"
              :key="scope"
              size="xs"
              variant="outline"
              color="neutral"
              icon="i-tabler-download"
              :loading="downloading === scope"
              :disabled="Boolean(downloading)"
              :data-testid="`download-export-${scope}`"
              @click="download(scope)"
            >
              {{ t(`accountDeletion.download_${scope}`) }}
            </UButton>
          </div>
        </div>

        <template v-if="step === 'confirm'">
          <UFormField
            :label="
              target?.type === 'nickname'
                ? t('accountDeletion.confirmLabelNickname')
                : t('accountDeletion.confirmLabelEmail')
            "
          >
            <p
              v-if="target"
              class="mb-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 font-mono text-sm break-all text-highlighted"
              data-testid="account-deletion-target"
            >
              {{ target.value }}
            </p>
            <UInput
              v-model="confirmation"
              :autocomplete="target?.type === 'email' ? 'off' : 'off'"
              class="w-full"
              :placeholder="
                target?.type === 'nickname'
                  ? t('accountDeletion.confirmPlaceholderNickname')
                  : t('accountDeletion.confirmPlaceholderEmail')
              "
              data-testid="account-deletion-confirm-input"
            />
          </UFormField>
        </template>

        <template v-else>
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-highlighted">
              {{ t('accountDeletion.twoFactorTitle') }}
            </p>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              data-testid="account-deletion-toggle-2fa-method"
              @click="method = method === 'totp' ? 'backup' : 'totp'"
            >
              {{
                method === 'totp'
                  ? t('accountDeletion.useBackupCode')
                  : t('accountDeletion.useTotpCode')
              }}
            </UButton>
          </div>
          <p class="text-xs leading-5 text-muted">{{ t('accountDeletion.twoFactorDescription') }}</p>
          <UFormField
            :label="
              method === 'totp'
                ? t('accountDeletion.twoFactorLabel')
                : t('accountDeletion.backupCodeLabel')
            "
          >
            <UInput
              v-model="code"
              :inputmode="method === 'totp' ? 'numeric' : 'text'"
              :maxlength="method === 'totp' ? 6 : 16"
              autocomplete="one-time-code"
              class="w-full"
              :placeholder="
                method === 'totp'
                  ? t('accountDeletion.twoFactorPlaceholder')
                  : t('accountDeletion.backupCodePlaceholder')
              "
              data-testid="account-deletion-two-factor-input"
            />
          </UFormField>
        </template>

        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :description="error"
          data-testid="account-deletion-error"
        />

        <div class="flex justify-end gap-2">
          <UButton
            v-if="step === 'twoFactor'"
            variant="ghost"
            color="neutral"
            :disabled="submitting"
            @click="step = 'confirm'"
          >
            {{ t('accountDeletion.back') }}
          </UButton>
          <UButton
            v-else
            variant="ghost"
            color="neutral"
            :disabled="submitting"
            @click="closeModal"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            v-if="step === 'confirm'"
            color="error"
            :loading="submitting"
            :disabled="submitting || !target"
            data-testid="account-deletion-continue"
            @click="continueFromConfirm"
          >
            {{
              twoFactorEnabled
                ? t('accountDeletion.continueButton')
                : t('accountDeletion.submitButton')
            }}
          </UButton>
          <UButton
            v-else
            color="error"
            :loading="submitting"
            :disabled="submitting"
            data-testid="account-deletion-submit"
            @click="submitDeletion"
          >
            {{ t('accountDeletion.submitButton') }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
