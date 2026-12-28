<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  AuthRequestError,
  isEmailNotVerifiedError,
  isInvalidCredentialsError,
  isTooManyRequestsError,
  requestPasswordReset,
  sendVerificationEmail,
} from '@/api/auth'
import { useSessionStore } from '@/stores/session'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const mode = ref<'login' | 'register' | 'forgot'>('login')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const name = ref('')
const code = ref('')
const useBackupCode = ref(false)
const twoFactorToken = ref<string | null>(null)
const loading = ref(false)
const resending = ref(false)
const error = ref('')
const info = ref('')
const unverified = ref(false)

const title = computed(() => {
  if (mode.value === 'register') return t('auth.registerTitle')
  if (mode.value === 'forgot') return t('auth.forgotTitle')
  return t('auth.loginTitle')
})
const subtitle = computed(() => {
  if (mode.value === 'register') return t('auth.registerSubtitle')
  if (mode.value === 'forgot') return t('auth.forgotSubtitle')
  return t('auth.loginSubtitle')
})

const redirectPath = computed(() => {
  const value = route.query.redirect
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
})

function resetMessages() {
  error.value = ''
  info.value = ''
  unverified.value = false
}

function switchMode(next: 'login' | 'register' | 'forgot') {
  mode.value = next
  twoFactorToken.value = null
  code.value = ''
  resetMessages()
}

function validateEmail(): boolean {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    error.value = t('auth.emailInvalid')
    return false
  }
  return true
}

function handleError(value: unknown, fallbackKey: string) {
  if (value instanceof AuthRequestError || value instanceof Error) {
    if (isEmailNotVerifiedError(value)) {
      unverified.value = true
      error.value = t('auth.unverifiedBanner')
      return
    }
    if (isTooManyRequestsError(value)) {
      error.value = t('auth.tooManyRequests')
      return
    }
    if (isInvalidCredentialsError(value)) {
      error.value = t('auth.invalidCredentials')
      return
    }
    error.value = value.message || t(fallbackKey)
    return
  }
  error.value = t(fallbackKey)
}

async function successLogin() {
  await router.replace(redirectPath.value)
}

async function submitLogin() {
  resetMessages()
  if (!validateEmail()) return
  if (!password.value) {
    error.value = t('auth.passwordPlaceholder')
    return
  }
  loading.value = true
  try {
    const result = await session.signIn(email.value.trim(), password.value)
    if (result.twoFactorToken) {
      twoFactorToken.value = result.twoFactorToken
      code.value = ''
      return
    }
    await successLogin()
  } catch (value) {
    handleError(value, 'auth.invalidCredentials')
  } finally {
    loading.value = false
  }
}

async function submitTwoFactor() {
  resetMessages()
  if (!code.value.trim() || !twoFactorToken.value) {
    error.value = t('auth.invalidCode')
    return
  }
  loading.value = true
  try {
    await session.completeTwoFactor(
      useBackupCode.value ? 'backup' : 'totp',
      code.value.trim(),
      twoFactorToken.value,
    )
    await successLogin()
  } catch (value) {
    handleError(value, 'auth.invalidCode')
  } finally {
    loading.value = false
  }
}

async function submitRegister() {
  resetMessages()
  if (!validateEmail()) return
  if (!name.value.trim()) {
    error.value = t('auth.name')
    return
  }
  if (password.value.length < 8) {
    error.value = t('auth.passwordTooShort')
    return
  }
  if (password.value !== confirmPassword.value) {
    error.value = t('auth.passwordMismatch')
    return
  }
  loading.value = true
  try {
    await session.signUp(name.value.trim(), email.value.trim(), password.value)
    info.value = t('auth.verifyEmailBody', { email: email.value.trim() })
    mode.value = 'login'
    password.value = ''
    confirmPassword.value = ''
  } catch (value) {
    handleError(value, 'common.requestFailed')
  } finally {
    loading.value = false
  }
}

async function submitForgot() {
  resetMessages()
  if (!validateEmail()) return
  loading.value = true
  try {
    await requestPasswordReset(email.value.trim())
    info.value = t('auth.resetSent')
  } catch (value) {
    handleError(value, 'common.requestFailed')
  } finally {
    loading.value = false
  }
}

async function resendVerification() {
  if (!validateEmail()) return
  resending.value = true
  try {
    await sendVerificationEmail(email.value.trim())
    info.value = t('auth.resendDone')
  } catch (value) {
    handleError(value, 'common.requestFailed')
  } finally {
    resending.value = false
  }
}

function backToLogin() {
  twoFactorToken.value = null
  mode.value = 'login'
  resetMessages()
}

watch(
  () => session.signedIn,
  (signedIn) => {
    if (signedIn && route.name === 'login') void router.replace(redirectPath.value)
  },
  { immediate: true },
)
</script>

<template>
  <div class="flex min-h-full flex-1 items-center justify-center py-4">
    <div
      class="grid w-full max-w-[880px] grid-cols-[minmax(0,1fr)_400px] overflow-hidden rounded-2xl border border-default bg-elevated/40 shadow-sm">
      <div
        class="relative flex flex-col justify-between overflow-hidden bg-[#0b1220] p-8 text-slate-100">
        <div
          class="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-primary/25 blur-3xl" />
        <div
          class="pointer-events-none absolute -bottom-24 -left-12 size-64 rounded-full bg-sky-500/15 blur-3xl" />
        <div class="relative">
          <div class="flex items-center gap-3">
            <img src="/logo.svg" alt="" class="size-10" />
            <div>
              <div class="text-lg font-semibold tracking-wide">{{ t('app.name') }}</div>
              <div class="text-[10px] tracking-[0.24em] text-slate-400">{{ t('app.latin') }}</div>
            </div>
          </div>
          <h2 class="mt-10 text-2xl font-semibold leading-snug">{{ t('auth.loginTitle') }}</h2>
          <p class="mt-2 max-w-xs text-sm leading-relaxed text-slate-400">
            {{ t('auth.loginSubtitle') }}
          </p>
        </div>
        <div class="relative mt-8 flex flex-col gap-2 text-xs text-slate-400">
          <div class="flex items-center gap-2">
            <UIcon name="i-tabler-activity" class="size-4 text-sky-400" />
            {{ t('home.cardLive') }}
          </div>
          <div class="flex items-center gap-2">
            <UIcon name="i-tabler-scan-eye" class="size-4 text-sky-400" />
            {{ t('home.cardAssistant') }}
          </div>
          <div class="flex items-center gap-2">
            <UIcon name="i-tabler-checklist" class="size-4 text-sky-400" />
            {{ t('home.cardPlanning') }}
          </div>
        </div>
      </div>

      <div class="flex flex-col justify-center p-7">
        <template v-if="twoFactorToken">
          <h2 class="text-lg font-semibold">{{ t('auth.twoFactorTitle') }}</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted">{{ t('auth.twoFactorSubtitle') }}</p>
          <form class="mt-5 flex flex-col gap-3" @submit.prevent="submitTwoFactor">
            <UFormField :label="useBackupCode ? t('auth.backupCode') : t('auth.twoFactorCode')">
              <UInput
                v-model="code"
                class="w-full"
                autocomplete="one-time-code"
                :placeholder="useBackupCode ? 'XXXX-XXXX' : '000000'"
                autofocus />
            </UFormField>
            <p v-if="error" class="text-xs text-error">{{ error }}</p>
            <UButton type="submit" block :loading="loading">
              {{ loading ? t('auth.verifying') : t('auth.verify') }}
            </UButton>
            <div class="flex items-center justify-between text-xs">
              <button
                type="button"
                class="text-primary hover:underline"
                @click="useBackupCode = !useBackupCode">
                {{ useBackupCode ? t('auth.useTotp') : t('auth.useBackupCode') }}
              </button>
              <button type="button" class="text-muted hover:text-default" @click="backToLogin">
                {{ t('auth.backToLogin') }}
              </button>
            </div>
          </form>
        </template>

        <template v-else>
          <h2 class="text-lg font-semibold">{{ title }}</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted">{{ subtitle }}</p>

          <div
            v-if="info"
            class="mt-3 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs leading-relaxed text-default">
            {{ info }}
          </div>
          <div
            v-if="error"
            class="mt-3 rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-xs leading-relaxed text-error">
            {{ error }}
            <button
              v-if="unverified"
              type="button"
              class="ml-1 underline disabled:opacity-50"
              :disabled="resending"
              @click="resendVerification">
              {{ t('auth.resendEmail') }}
            </button>
          </div>

          <form
            v-if="mode === 'login'"
            class="mt-5 flex flex-col gap-3"
            @submit.prevent="submitLogin">
            <UFormField :label="t('auth.email')">
              <UInput
                v-model="email"
                type="email"
                class="w-full"
                :placeholder="t('auth.emailPlaceholder')"
                autocomplete="email"
                autofocus />
            </UFormField>
            <UFormField :label="t('auth.password')">
              <UInput
                v-model="password"
                type="password"
                class="w-full"
                :placeholder="t('auth.passwordPlaceholder')"
                autocomplete="current-password" />
            </UFormField>
            <UButton type="submit" block :loading="loading">
              {{ loading ? t('auth.signingIn') : t('auth.signIn') }}
            </UButton>
            <div class="flex items-center justify-between text-xs">
              <button
                type="button"
                class="text-primary hover:underline"
                @click="switchMode('forgot')">
                {{ t('auth.forgot') }}
              </button>
              <span class="text-muted">
                {{ t('auth.noAccount') }}
                <button
                  type="button"
                  class="ml-1 text-primary hover:underline"
                  @click="switchMode('register')">
                  {{ t('auth.registerLink') }}
                </button>
              </span>
            </div>
          </form>

          <form
            v-else-if="mode === 'register'"
            class="mt-5 flex flex-col gap-3"
            @submit.prevent="submitRegister">
            <UFormField :label="t('auth.name')">
              <UInput v-model="name" class="w-full" autocomplete="nickname" autofocus />
            </UFormField>
            <UFormField :label="t('auth.email')">
              <UInput
                v-model="email"
                type="email"
                class="w-full"
                :placeholder="t('auth.emailPlaceholder')"
                autocomplete="email" />
            </UFormField>
            <UFormField :label="t('auth.password')">
              <UInput
                v-model="password"
                type="password"
                class="w-full"
                :placeholder="t('auth.passwordPlaceholder')"
                autocomplete="new-password" />
            </UFormField>
            <UFormField :label="t('auth.confirmPassword')">
              <UInput
                v-model="confirmPassword"
                type="password"
                class="w-full"
                :placeholder="t('auth.passwordPlaceholder')"
                autocomplete="new-password" />
            </UFormField>
            <UButton type="submit" block :loading="loading">
              {{ loading ? t('auth.signingUp') : t('auth.signUp') }}
            </UButton>
            <div class="text-center text-xs text-muted">
              {{ t('auth.hasAccount') }}
              <button
                type="button"
                class="ml-1 text-primary hover:underline"
                @click="switchMode('login')">
                {{ t('auth.loginLink') }}
              </button>
            </div>
          </form>

          <form v-else class="mt-5 flex flex-col gap-3" @submit.prevent="submitForgot">
            <UFormField :label="t('auth.email')">
              <UInput
                v-model="email"
                type="email"
                class="w-full"
                :placeholder="t('auth.emailPlaceholder')"
                autocomplete="email"
                autofocus />
            </UFormField>
            <UButton type="submit" block :loading="loading">{{ t('auth.sendReset') }}</UButton>
            <button
              type="button"
              class="text-center text-xs text-primary hover:underline"
              @click="switchMode('login')">
              {{ t('auth.backToLogin') }}
            </button>
          </form>
        </template>
      </div>
    </div>
  </div>
</template>
