<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import QRCode from 'qrcode'
import { authClient, sessionQueryKey } from '@/api/auth'
import { fetchMe } from '@/api/me'
import {
  changePasswordWithCode,
  getApiErrorCode,
  getRetryAfterSeconds,
  requestPasswordChangeCode,
} from '@/api/security'

const props = defineProps<{
  email: string
}>()

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()

const { data: me } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
})
const twoFactorEnabled = computed(() => Boolean(me.value?.user.twoFactorEnabled))

const code = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const codeSent = ref(false)
const cooldown = ref(0)
const requestingCode = ref(false)
const changingPassword = ref(false)
const passwordError = ref('')
const passwordNotice = ref('')
let cooldownTimer: number | undefined

function startCooldown(seconds: number) {
  cooldown.value = seconds
  if (cooldownTimer !== undefined) window.clearInterval(cooldownTimer)
  cooldownTimer = window.setInterval(() => {
    cooldown.value = Math.max(0, cooldown.value - 1)
    if (cooldown.value <= 0 && cooldownTimer !== undefined) {
      window.clearInterval(cooldownTimer)
      cooldownTimer = undefined
    }
  }, 1000)
}

onBeforeUnmount(() => {
  if (cooldownTimer !== undefined) window.clearInterval(cooldownTimer)
})

async function sendPasswordCode() {
  if (requestingCode.value || cooldown.value > 0) return
  requestingCode.value = true
  passwordError.value = ''
  passwordNotice.value = ''
  try {
    const result = await requestPasswordChangeCode()
    codeSent.value = true
    startCooldown(result.cooldownSeconds)
    passwordNotice.value = t('settings.security.codeSent', {
      email: props.email,
      minutes: Math.floor(result.expiresInSeconds / 60),
    })
  } catch (error) {
    const errorCode = getApiErrorCode(error)
    if (errorCode === 'PASSWORD_CODE_RATE_LIMITED') {
      const seconds = getRetryAfterSeconds(error) ?? 60
      startCooldown(seconds)
      passwordError.value = t('settings.security.errors.rateLimited', { seconds })
    } else if (errorCode === 'EMAIL_SEND_FAILED') {
      passwordError.value = t('settings.security.errors.emailSendFailed')
    } else {
      passwordError.value = t('settings.security.errors.failed')
    }
  } finally {
    requestingCode.value = false
  }
}

async function submitPasswordChange() {
  if (changingPassword.value) return
  passwordError.value = ''
  const trimmedCode = code.value.trim()
  if (!trimmedCode) {
    passwordError.value = t('settings.security.errors.codeRequired')
    return
  }
  if (!/^\d{6}$/.test(trimmedCode)) {
    passwordError.value = t('settings.security.errors.codeInvalidFormat')
    return
  }
  if (newPassword.value.length < 8) {
    passwordError.value = t('settings.security.errors.passwordTooShort')
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = t('settings.security.errors.passwordMismatch')
    return
  }
  changingPassword.value = true
  try {
    await changePasswordWithCode({ code: trimmedCode, newPassword: newPassword.value })
    code.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    codeSent.value = false
    passwordNotice.value = t('settings.security.passwordChanged')
    toast.add({
      title: t('settings.security.passwordChanged'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch (error) {
    const errorCode = getApiErrorCode(error)
    if (errorCode === 'CODE_LOCKED') {
      passwordError.value = t('settings.security.errors.codeLocked')
    } else if (errorCode === 'INVALID_CODE') {
      passwordError.value = t('settings.security.errors.codeInvalid')
    } else if (errorCode === 'INVALID_PASSWORD') {
      passwordError.value = t('settings.security.errors.passwordTooShort')
    } else {
      passwordError.value = t('settings.security.errors.failed')
    }
  } finally {
    changingPassword.value = false
  }
}

const setupStep = ref<'idle' | 'verify' | 'complete'>('idle')
const setupPassword = ref('')
const setupPending = ref(false)
const verifyPending = ref(false)
const disablePending = ref(false)
const disablePassword = ref('')
const totpCode = ref('')
const totpUri = ref('')
const totpSecret = ref('')
const qrDataUrl = ref('')
const backupCodes = ref<string[]>([])
const twoFactorError = ref('')

function resetTwoFactorSetup() {
  setupStep.value = 'idle'
  setupPassword.value = ''
  totpCode.value = ''
  totpUri.value = ''
  totpSecret.value = ''
  qrDataUrl.value = ''
  backupCodes.value = []
  twoFactorError.value = ''
}

async function refreshSecurityState() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['me'] }),
    queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
  ])
}

async function startTwoFactorSetup() {
  if (setupPending.value) return
  twoFactorError.value = ''
  if (!setupPassword.value) {
    twoFactorError.value = t('settings.security.twoFactor.errors.passwordRequired')
    return
  }
  setupPending.value = true
  try {
    const result = await authClient.twoFactor.enable({
      password: setupPassword.value,
      method: 'totp',
    })
    if (result.error) {
      const codeValue = result.error.code
      twoFactorError.value =
        codeValue === 'INVALID_PASSWORD'
          ? t('settings.security.twoFactor.errors.passwordInvalid')
          : t('settings.security.twoFactor.errors.failed')
      return
    }
    const data = result.data as {
      totpURI?: string
      backupCodes?: string[]
    } | null
    if (!data?.totpURI) {
      twoFactorError.value = t('settings.security.twoFactor.errors.failed')
      return
    }
    totpUri.value = data.totpURI
    backupCodes.value = data.backupCodes ?? []
    try {
      totpSecret.value = new URL(data.totpURI).searchParams.get('secret') ?? ''
    } catch {
      totpSecret.value = ''
    }
    qrDataUrl.value = await QRCode.toDataURL(data.totpURI, { width: 220, margin: 1 })
    setupPassword.value = ''
    setupStep.value = 'verify'
  } catch {
    twoFactorError.value = t('settings.security.twoFactor.errors.failed')
  } finally {
    setupPending.value = false
  }
}

async function confirmTwoFactorSetup() {
  if (verifyPending.value) return
  twoFactorError.value = ''
  const value = totpCode.value.trim()
  if (!/^\d{6}$/.test(value)) {
    twoFactorError.value = t('settings.security.twoFactor.errors.codeInvalid')
    return
  }
  verifyPending.value = true
  try {
    const result = await authClient.twoFactor.verifyTotp({ code: value })
    if (result.error) {
      twoFactorError.value = t('settings.security.twoFactor.errors.codeInvalid')
      return
    }
    setupStep.value = 'complete'
    totpCode.value = ''
    await refreshSecurityState()
    toast.add({
      title: t('settings.security.twoFactor.enabledSuccess'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch {
    twoFactorError.value = t('settings.security.twoFactor.errors.failed')
  } finally {
    verifyPending.value = false
  }
}

async function disableTwoFactor() {
  if (disablePending.value) return
  twoFactorError.value = ''
  if (!disablePassword.value) {
    twoFactorError.value = t('settings.security.twoFactor.errors.passwordRequired')
    return
  }
  disablePending.value = true
  try {
    const result = await authClient.twoFactor.disable({ password: disablePassword.value })
    if (result.error) {
      const codeValue = result.error.code
      twoFactorError.value =
        codeValue === 'INVALID_PASSWORD'
          ? t('settings.security.twoFactor.errors.passwordInvalid')
          : t('settings.security.twoFactor.errors.failed')
      return
    }
    disablePassword.value = ''
    resetTwoFactorSetup()
    await refreshSecurityState()
    toast.add({
      title: t('settings.security.twoFactor.disabledSuccess'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch {
    twoFactorError.value = t('settings.security.twoFactor.errors.failed')
  } finally {
    disablePending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold text-highlighted">{{ t('settings.security.title') }}</h2>
      <p class="mt-1 text-sm text-muted">{{ t('settings.security.description') }}</p>
    </div>

    <UCard>
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-lock-keyhole" class="size-4 text-primary" />
          <h3 class="font-semibold text-highlighted">{{ t('settings.security.passwordTitle') }}</h3>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('settings.security.passwordDescription') }}</p>
      </template>

      <div class="space-y-4">
        <p class="rounded-lg border border-default bg-elevated/30 px-3 py-2 text-xs leading-5 text-muted">
          {{ t('settings.security.emailNote', { email: props.email }) }}
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            variant="outline"
            color="neutral"
            :loading="requestingCode"
            :disabled="requestingCode || cooldown > 0"
            data-testid="security-send-code"
            @click="sendPasswordCode"
          >
            <UIcon name="i-lucide-mail" class="size-4" />
            {{
              requestingCode
                ? t('settings.security.sendingCode')
                : cooldown > 0
                  ? t('settings.security.resendIn', { seconds: cooldown })
                  : t('settings.security.sendCode')
            }}
          </UButton>
          <span v-if="codeSent && cooldown === 0" class="text-xs text-muted">
            {{ t('settings.security.sendCode') }}
          </span>
        </div>

        <UAlert v-if="passwordNotice" color="success" variant="subtle" :description="passwordNotice" />
        <UAlert v-if="passwordError" color="error" variant="subtle" :description="passwordError" />

        <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="submitPasswordChange">
          <UFormField :label="t('settings.security.codeLabel')" class="sm:col-span-2">
            <UInput
              v-model="code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              class="w-full"
              :placeholder="t('settings.security.codePlaceholder')"
              data-testid="security-code-input"
            />
          </UFormField>
          <UFormField :label="t('settings.security.newPasswordLabel')">
            <UInput
              v-model="newPassword"
              type="password"
              autocomplete="new-password"
              class="w-full"
              :placeholder="t('settings.security.newPasswordPlaceholder')"
              data-testid="security-new-password"
            />
          </UFormField>
          <UFormField :label="t('settings.security.confirmPasswordLabel')">
            <UInput
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              class="w-full"
              :placeholder="t('settings.security.confirmPasswordPlaceholder')"
              data-testid="security-confirm-password"
            />
          </UFormField>
          <div class="sm:col-span-2">
            <UButton
              type="submit"
              :loading="changingPassword"
              :disabled="changingPassword"
              data-testid="security-change-password"
            >
              {{ changingPassword ? t('settings.security.changingPassword') : t('settings.security.changePasswordButton') }}
            </UButton>
          </div>
        </form>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-shield-check" class="size-4 text-primary" />
            <h3 class="font-semibold text-highlighted">{{ t('settings.security.twoFactor.title') }}</h3>
          </div>
          <UBadge :color="twoFactorEnabled ? 'success' : 'neutral'" variant="soft" size="sm">
            {{
              twoFactorEnabled
                ? t('settings.security.twoFactor.statusEnabled')
                : t('settings.security.twoFactor.statusDisabled')
            }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('settings.security.twoFactor.description') }}</p>
      </template>

      <div class="space-y-4">
        <UAlert v-if="twoFactorError" color="error" variant="subtle" :description="twoFactorError" />

        <template v-if="setupStep === 'verify'">
          <div class="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
            <div class="mx-auto rounded-xl border border-default bg-white p-2 sm:mx-0">
              <img v-if="qrDataUrl" :src="qrDataUrl" alt="" class="size-[220px]" />
            </div>
            <div class="space-y-3">
              <p class="text-sm text-toned">{{ t('settings.security.twoFactor.scanQr') }}</p>
              <div v-if="totpSecret" class="rounded-lg border border-default bg-elevated/30 px-3 py-2">
                <div class="text-xs text-muted">{{ t('settings.security.twoFactor.secretLabel') }}</div>
                <code class="mt-1 block font-mono text-sm break-all text-highlighted">{{ totpSecret }}</code>
              </div>
              <div v-if="backupCodes.length" class="rounded-lg border border-default bg-elevated/30 px-3 py-2">
                <div class="text-xs font-medium text-toned">{{ t('settings.security.twoFactor.backupCodesTitle') }}</div>
                <div class="mt-1.5 grid grid-cols-2 gap-1 font-mono text-xs text-highlighted">
                  <span v-for="backupCode in backupCodes" :key="backupCode">{{ backupCode }}</span>
                </div>
                <p class="mt-1.5 text-xs leading-5 text-muted">
                  {{ t('settings.security.twoFactor.backupCodesNote') }}
                </p>
              </div>
              <UFormField :label="t('settings.security.twoFactor.totpCodeLabel')">
                <UInput
                  v-model="totpCode"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  maxlength="6"
                  class="w-full"
                  :placeholder="t('settings.security.twoFactor.totpCodePlaceholder')"
                  data-testid="security-totp-input"
                />
              </UFormField>
              <div class="flex flex-wrap gap-2">
                <UButton
                  :loading="verifyPending"
                  :disabled="verifyPending"
                  data-testid="security-totp-verify"
                  @click="confirmTwoFactorSetup"
                >
                  {{
                    verifyPending
                      ? t('settings.security.twoFactor.verifying')
                      : t('settings.security.twoFactor.verifyAndEnable')
                  }}
                </UButton>
                <UButton variant="ghost" color="neutral" @click="resetTwoFactorSetup">
                  {{ t('common.cancel') }}
                </UButton>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="setupStep === 'complete'">
          <UAlert color="success" variant="subtle" :description="t('settings.security.twoFactor.enabledSuccess')" />
          <div v-if="backupCodes.length" class="rounded-lg border border-default bg-elevated/30 px-3 py-2">
            <div class="text-xs font-medium text-toned">{{ t('settings.security.twoFactor.backupCodesTitle') }}</div>
            <div class="mt-1.5 grid grid-cols-2 gap-1 font-mono text-xs text-highlighted">
              <span v-for="backupCode in backupCodes" :key="backupCode">{{ backupCode }}</span>
            </div>
            <p class="mt-1.5 text-xs leading-5 text-muted">
              {{ t('settings.security.twoFactor.backupCodesNote') }}
            </p>
          </div>
          <UButton variant="outline" color="neutral" @click="resetTwoFactorSetup">
            {{ t('common.done') }}
          </UButton>
        </template>

        <template v-else-if="twoFactorEnabled">
          <p class="text-sm text-toned">{{ t('settings.security.twoFactor.enabledNote') }}</p>
          <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <UFormField :label="t('settings.security.twoFactor.disablePasswordLabel')">
              <UInput
                v-model="disablePassword"
                type="password"
                autocomplete="current-password"
                class="w-full"
                :placeholder="t('settings.security.twoFactor.disablePasswordPlaceholder')"
                data-testid="security-disable-password"
              />
            </UFormField>
            <UButton
              variant="outline"
              color="error"
              :loading="disablePending"
              :disabled="disablePending"
              data-testid="security-disable-2fa"
              @click="disableTwoFactor"
            >
              {{
                disablePending
                  ? t('settings.security.twoFactor.disabling')
                  : t('settings.security.twoFactor.disableButton')
              }}
            </UButton>
          </div>
        </template>

        <template v-else>
          <UFormField :label="t('settings.security.twoFactor.setupPasswordLabel')">
            <UInput
              v-model="setupPassword"
              type="password"
              autocomplete="current-password"
              class="w-full sm:max-w-sm"
              :placeholder="t('settings.security.twoFactor.setupPasswordPlaceholder')"
              data-testid="security-setup-password"
            />
          </UFormField>
          <UButton
            :loading="setupPending"
            :disabled="setupPending"
            data-testid="security-start-2fa"
            @click="startTwoFactorSetup"
          >
            {{
              setupPending
                ? t('settings.security.twoFactor.starting')
                : t('settings.security.twoFactor.startSetup')
            }}
          </UButton>
        </template>
      </div>
    </UCard>
  </div>
</template>
