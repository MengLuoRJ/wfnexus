<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import QRCode from 'qrcode'
import { authClient, sessionQueryKey } from '@/api/auth'
import { fetchMe } from '@/api/me'
import { PASSWORD_ISSUE_ERROR_KEYS, validatePassword } from '@/lib/validation'
import {
  fetchAccountSessions,
  fetchLoginHistory,
  changePasswordWithCode,
  getApiErrorCode,
  getRetryAfterSeconds,
  requestPasswordChangeCode,
  type AccountSession,
  type LoginRecord,
} from '@/api/security'

const props = defineProps<{
  email: string
}>()

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()

const { data: me } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
})
const twoFactorEnabled = computed(() => Boolean(me.value?.user.twoFactorEnabled))

const sessionsQuery = useQuery({
  queryKey: ['account-sessions'],
  queryFn: fetchAccountSessions,
  retry: 1,
})
const loginPage = ref(1)
const loginHistoryQuery = useQuery({
  queryKey: computed(() => ['login-history', loginPage.value]),
  queryFn: () => fetchLoginHistory(loginPage.value),
  retry: 1,
})

const sessions = computed(() => sessionsQuery.data.value?.items ?? [])
const maxDevices = computed(() => sessionsQuery.data.value?.maxDevices ?? null)
const loginHistory = computed(() => loginHistoryQuery.data.value ?? null)

function detectBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge'
  if (/OPR\//i.test(ua)) return 'Opera'
  if (/Firefox\//i.test(ua)) return 'Firefox'
  if (/Chrome\//i.test(ua)) return 'Chrome'
  if (/Safari\//i.test(ua)) return 'Safari'
  return ''
}

function detectOs(ua: string): string {
  if (/Windows/i.test(ua)) return 'Windows'
  if (/Android/i.test(ua)) return 'Android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS'
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS'
  if (/Linux/i.test(ua)) return 'Linux'
  return ''
}

function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return t('settings.security.unknownDevice')
  const browser = detectBrowser(userAgent)
  const os = detectOs(userAgent)
  const label = [browser, os].filter(Boolean).join(' · ')
  return label || t('settings.security.unknownDevice')
}

function deviceIcon(item: AccountSession | LoginRecord): string {
  const ua = item.userAgent ?? ''
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
    ? 'i-tabler-device-mobile'
    : 'i-tabler-device-desktop'
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function goLoginPage(next: number) {
  if (next < 1 || (loginHistory.value && next > loginHistory.value.totalPages)) return
  loginPage.value = next
}

// ---- Password change modal ----
const passwordModalOpen = ref(false)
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

function openPasswordModal() {
  passwordError.value = ''
  passwordNotice.value = ''
  passwordModalOpen.value = true
}

function closePasswordModal() {
  passwordModalOpen.value = false
  passwordError.value = ''
}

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
  const passwordIssue = validatePassword(newPassword.value)
  if (passwordIssue) {
    passwordError.value = t(`settings.security.errors.${PASSWORD_ISSUE_ERROR_KEYS[passwordIssue]}`)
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
    passwordModalOpen.value = false
    passwordNotice.value = t('settings.security.passwordChanged')
    toast.add({
      title: t('settings.security.passwordChanged'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  } catch (error) {
    const errorCode = getApiErrorCode(error)
    if (errorCode === 'CODE_LOCKED') {
      passwordError.value = t('settings.security.errors.codeLocked')
    } else if (errorCode === 'INVALID_CODE') {
      passwordError.value = t('settings.security.errors.codeInvalid')
    } else if (errorCode === 'INVALID_PASSWORD') {
      passwordError.value = t('settings.security.errors.passwordPolicy')
    } else {
      passwordError.value = t('settings.security.errors.failed')
    }
  } finally {
    changingPassword.value = false
  }
}

// ---- Two-factor setup modal ----
const twoFactorModalOpen = ref(false)
const setupStep = ref<'password' | 'verify' | 'complete'>('password')
const setupPassword = ref('')
const setupPending = ref(false)
const verifyPending = ref(false)
const totpCode = ref('')
const totpSecret = ref('')
const qrDataUrl = ref('')
const backupCodes = ref<string[]>([])
const twoFactorError = ref('')

function openTwoFactorModal() {
  setupStep.value = 'password'
  setupPassword.value = ''
  totpCode.value = ''
  totpSecret.value = ''
  qrDataUrl.value = ''
  backupCodes.value = []
  twoFactorError.value = ''
  twoFactorModalOpen.value = true
}

function resetTwoFactorSetup() {
  setupStep.value = 'password'
  setupPassword.value = ''
  totpCode.value = ''
  totpSecret.value = ''
  qrDataUrl.value = ''
  backupCodes.value = []
  twoFactorError.value = ''
}

function closeTwoFactorModal() {
  twoFactorModalOpen.value = false
  resetTwoFactorSetup()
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
      icon: 'i-tabler-circle-check',
    })
  } catch {
    twoFactorError.value = t('settings.security.twoFactor.errors.failed')
  } finally {
    verifyPending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold text-highlighted">{{ t('settings.security.title') }}</h2>
      <p class="mt-1 text-sm text-muted">{{ t('settings.security.description') }}</p>
    </div>

    <UCard data-testid="security-devices-card">
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-tabler-devices" class="size-4 text-primary" />
          <h3 class="font-semibold text-highlighted">{{ t('settings.security.devicesTitle') }}</h3>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('settings.security.devicesDescription') }}</p>
      </template>

      <div class="space-y-5">
        <p v-if="maxDevices" class="text-xs leading-5 text-muted" data-testid="devices-limit-note">
          {{ t('settings.security.devicesLimitNote', { max: maxDevices }) }}
        </p>
        <div v-if="sessionsQuery.isPending.value" class="text-sm text-muted">
          {{ t('common.loading') }}
        </div>
        <div v-else-if="sessionsQuery.isError.value" class="space-y-3">
          <UAlert color="error" variant="subtle" :description="t('settings.security.devicesLoadFailed')" />
          <UButton variant="outline" color="neutral" size="sm" @click="sessionsQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>
        <div v-else-if="sessions.length" class="space-y-2.5">
          <article
            v-for="session in sessions"
            :key="session.id"
            class="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-default p-3.5"
            :class="session.current ? 'border-primary/30 bg-primary/[0.03]' : ''"
            data-testid="account-session-item"
          >
            <div class="flex min-w-0 items-start gap-3">
              <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-elevated/70 text-toned">
                <UIcon :name="deviceIcon(session)" class="size-4" />
              </span>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium text-highlighted">{{ deviceLabel(session.userAgent) }}</span>
                  <UBadge v-if="session.current" color="primary" variant="soft" size="sm">
                    {{ t('settings.security.currentDevice') }}
                  </UBadge>
                </div>
                <div class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  <span v-if="session.ipAddress">{{ t('settings.security.ipAddress') }}：{{ session.ipAddress }}</span>
                  <span>{{ t('settings.security.loggedInAt') }}：{{ formatDate(session.createdAt) }}</span>
                  <span>{{ t('settings.security.lastActiveAt') }}：{{ formatDate(session.lastActiveAt) }}</span>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div class="border-t border-default pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-sm font-semibold text-highlighted">{{ t('settings.security.loginHistoryTitle') }}</h4>
              <p class="mt-0.5 text-xs text-muted">{{ t('settings.security.loginHistoryDescription') }}</p>
            </div>
            <span v-if="loginHistory" class="text-xs text-muted">
              {{ t('settings.messages.totalCount', { total: loginHistory.total }) }}
            </span>
          </div>

          <p v-if="loginHistoryQuery.isPending.value" class="mt-3 text-sm text-muted">
            {{ t('common.loading') }}
          </p>
          <p v-else-if="loginHistoryQuery.isError.value" class="mt-3 text-sm text-error">
            {{ t('settings.security.devicesLoadFailed') }}
          </p>
          <p
            v-else-if="!loginHistory || loginHistory.items.length === 0"
            class="mt-3 text-sm text-muted"
          >
            {{ t('settings.security.loginHistoryEmpty') }}
          </p>
          <template v-else>
            <ul class="mt-3 divide-y divide-default">
              <li
                v-for="record in loginHistory.items"
                :key="record.id"
                class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                data-testid="login-history-item"
              >
                <span class="flex min-w-0 items-center gap-2">
                  <UIcon :name="deviceIcon(record)" class="size-4 shrink-0 text-muted" />
                  <span class="min-w-0 truncate text-highlighted">{{ deviceLabel(record.userAgent) }}</span>
                </span>
                <span class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span v-if="record.ipAddress">{{ record.ipAddress }}</span>
                  <span>{{ formatDate(record.createdAt) }}</span>
                </span>
              </li>
            </ul>
            <div
              v-if="loginHistory.totalPages > 1"
              class="mt-3 flex items-center justify-between gap-2 border-t border-default pt-3"
            >
              <span class="text-xs text-muted">
                {{ t('settings.security.pageOf', { page: loginHistory.page, total: loginHistory.totalPages }) }}
              </span>
              <div class="flex items-center gap-2">
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="loginHistory.page <= 1"
                  @click="goLoginPage(loginHistory.page - 1)"
                >
                  {{ t('settings.messages.prevPage') }}
                </UButton>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="loginHistory.page >= loginHistory.totalPages"
                  @click="goLoginPage(loginHistory.page + 1)"
                >
                  {{ t('settings.messages.nextPage') }}
                </UButton>
              </div>
            </div>
          </template>
        </div>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-tabler-lock" class="size-4 text-primary" />
          <h3 class="font-semibold text-highlighted">{{ t('settings.security.passwordTitle') }}</h3>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('settings.security.passwordDescription') }}</p>
      </template>

      <div class="space-y-4">
        <p class="rounded-lg border border-default bg-elevated/30 px-3 py-2 text-xs leading-5 text-muted">
          {{ t('settings.security.emailNote', { email: props.email }) }}
        </p>
        <UAlert v-if="passwordNotice" color="success" variant="subtle" :description="passwordNotice" />
        <UButton
          icon="i-tabler-key"
          data-testid="security-open-password-modal"
          @click="openPasswordModal"
        >
          {{ t('settings.security.openPasswordModal') }}
        </UButton>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <UIcon name="i-tabler-shield-check" class="size-4 text-primary" />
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
        <template v-if="twoFactorEnabled">
          <p class="text-sm text-toned">{{ t('settings.security.twoFactor.enabledNote') }}</p>
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-tabler-alert-triangle"
            :description="t('settings.security.twoFactor.noRebindNote')"
          />
        </template>
        <template v-else>
          <UAlert
            color="info"
            variant="subtle"
            icon="i-tabler-info-circle"
            :description="t('settings.security.twoFactor.noRebindNote')"
          />
          <UButton
            icon="i-tabler-shield-plus"
            data-testid="security-start-2fa"
            @click="openTwoFactorModal"
          >
            {{ t('settings.security.twoFactor.startSetup') }}
          </UButton>
        </template>
      </div>
    </UCard>

    <UModal
      v-model:open="passwordModalOpen"
      :title="t('settings.security.passwordTitle')"
      :description="t('settings.security.passwordModalDescription')"
      :ui="{ content: 'sm:max-w-lg' }"
    >
      <template #body>
        <div class="space-y-4" data-testid="password-change-modal">
          <p class="rounded-lg border border-default bg-elevated/30 px-3 py-2 text-xs leading-5 text-muted">
            {{ t('settings.security.emailNote', { email: props.email }) }}
          </p>
          <UAlert v-if="passwordNotice" color="success" variant="subtle" :description="passwordNotice" />
          <UAlert v-if="passwordError" color="error" variant="subtle" :description="passwordError" />

          <div class="flex flex-wrap items-center gap-2">
            <UButton
              variant="outline"
              color="neutral"
              :loading="requestingCode"
              :disabled="requestingCode || cooldown > 0"
              data-testid="security-send-code"
              @click="sendPasswordCode"
            >
              <UIcon name="i-tabler-mail" class="size-4" />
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

          <form class="grid gap-3" novalidate @submit.prevent="submitPasswordChange">
            <UFormField :label="t('settings.security.codeLabel')">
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
            <div class="flex justify-end gap-2 pt-2">
              <UButton variant="ghost" color="neutral" @click="closePasswordModal">
                {{ t('common.cancel') }}
              </UButton>
              <UButton
                type="submit"
                :loading="changingPassword"
                :disabled="changingPassword"
                data-testid="security-change-password"
              >
                {{
                  changingPassword
                    ? t('settings.security.changingPassword')
                    : t('settings.security.changePasswordButton')
                }}
              </UButton>
            </div>
          </form>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="twoFactorModalOpen"
      :title="t('settings.security.twoFactor.modalTitle')"
      :description="t('settings.security.twoFactor.modalDescription')"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div class="space-y-4" data-testid="two-factor-modal">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-tabler-alert-triangle"
            :description="t('settings.security.twoFactor.noRebindNote')"
          />
          <UAlert v-if="twoFactorError" color="error" variant="subtle" :description="twoFactorError" />

          <template v-if="setupStep === 'password'">
            <UFormField :label="t('settings.security.twoFactor.setupPasswordLabel')">
              <UInput
                v-model="setupPassword"
                type="password"
                autocomplete="current-password"
                class="w-full"
                :placeholder="t('settings.security.twoFactor.setupPasswordPlaceholder')"
                data-testid="security-setup-password"
              />
            </UFormField>
            <div class="flex justify-end gap-2">
              <UButton variant="ghost" color="neutral" @click="closeTwoFactorModal">
                {{ t('common.cancel') }}
              </UButton>
              <UButton
                :loading="setupPending"
                :disabled="setupPending"
                data-testid="security-start-2fa-continue"
                @click="startTwoFactorSetup"
              >
                {{
                  setupPending
                    ? t('settings.security.twoFactor.starting')
                    : t('settings.security.twoFactor.continueButton')
                }}
              </UButton>
            </div>
          </template>

          <template v-else-if="setupStep === 'verify'">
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
                <div class="flex flex-wrap justify-end gap-2">
                  <UButton variant="ghost" color="neutral" @click="closeTwoFactorModal">
                    {{ t('common.cancel') }}
                  </UButton>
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
                </div>
              </div>
            </div>
          </template>

          <template v-else>
            <UAlert color="success" variant="subtle" :description="t('settings.security.twoFactor.enabledSuccess')" />
            <div class="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5">
              <div class="text-sm font-semibold text-highlighted">
                {{ t('settings.security.twoFactor.backupCodesTitle') }}
              </div>
              <div class="mt-2 grid grid-cols-2 gap-1.5 font-mono text-sm text-highlighted">
                <span v-for="backupCode in backupCodes" :key="backupCode">{{ backupCode }}</span>
              </div>
              <p class="mt-2 text-xs leading-5 text-toned">
                {{ t('settings.security.twoFactor.backupCodesNote') }}
              </p>
            </div>
            <div class="flex justify-end">
              <UButton data-testid="security-totp-done" @click="closeTwoFactorModal">
                {{ t('settings.security.twoFactor.recoveryCodesConfirm') }}
              </UButton>
            </div>
          </template>
        </div>
      </template>
    </UModal>
  </div>
</template>
