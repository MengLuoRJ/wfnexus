<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import {
  authClient,
  isEmailNotVerifiedError,
  sessionQueryOptions,
} from '@/api/auth'
import { useResendVerification } from '@/composables/useResendVerification'
import { resolveAuthErrorMessage } from '@/lib/authErrorMessage'
import {
  isValidEmail,
  validateDisplayName,
  validatePassword,
  validatePasswordConfirmation,
} from '@/lib/validation'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()

const isRegister = computed(() => route.name === 'register')
const pageTitle = computed(() =>
  isRegister.value ? t('meta.registerTitle') : t('meta.loginTitle'),
)
useHead({ title: pageTitle })

const form = reactive({
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
})
const fieldErrors = reactive<{
  name?: string
  email?: string
  password?: string
  confirmPassword?: string
}>({})
const formError = ref('')
const submitting = ref(false)
const unverifiedEmail = ref('')
const sentEmail = ref('')

const { resending, notice, resendError, resend } = useResendVerification()

const verified = computed(() => {
  const value = route.query.verified
  return value === '1' || value === 'true'
})

const showUnverifiedPanel = computed(() => Boolean(unverifiedEmail.value))

const redirectTarget = computed(() => {
  const value = route.query.redirect
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/settings/account'
})

function clearErrors() {
  fieldErrors.name = undefined
  fieldErrors.email = undefined
  fieldErrors.password = undefined
  fieldErrors.confirmPassword = undefined
  formError.value = ''
  notice.value = ''
  resendError.value = ''
}

watch(
  () => route.name,
  () => {
    clearErrors()
    unverifiedEmail.value = ''
    sentEmail.value = ''
  },
)

async function switchMode(mode: 'login' | 'register') {
  if ((mode === 'register') === isRegister.value) return
  const query: Record<string, string> = {}
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect) query.redirect = redirect
  await router.replace({
    name: mode === 'register' ? 'register' : 'login',
    query,
  })
}

function validateEmail(): boolean {
  fieldErrors.email = undefined
  const email = form.email.trim()
  if (!email) {
    fieldErrors.email = t('auth.errors.emailRequired')
  } else if (!isValidEmail(email)) {
    fieldErrors.email = t('auth.errors.invalidEmail')
  }
  return !fieldErrors.email
}

function validateLogin(): boolean {
  fieldErrors.name = undefined
  fieldErrors.confirmPassword = undefined
  return validateEmail() && validateLoginPassword()
}

function validateLoginPassword(): boolean {
  fieldErrors.password = undefined
  if (!form.password) {
    fieldErrors.password = t('auth.errors.passwordRequired')
  }
  return !fieldErrors.password
}

function validateRegister(): boolean {
  fieldErrors.name = undefined
  fieldErrors.confirmPassword = undefined

  if (validateDisplayName(form.name)) {
    fieldErrors.name = t('auth.errors.nameRequired')
  }

  const emailOk = validateEmail()
  fieldErrors.password = undefined
  const passwordIssue = validatePassword(form.password)
  if (passwordIssue === 'required') {
    fieldErrors.password = t('auth.errors.passwordRequired')
  } else if (passwordIssue === 'too_short') {
    fieldErrors.password = t('auth.errors.passwordTooShort')
  }

  fieldErrors.confirmPassword = undefined
  const confirmationIssue = validatePasswordConfirmation(form.password, form.confirmPassword)
  if (confirmationIssue === 'required') {
    fieldErrors.confirmPassword = t('auth.errors.confirmPasswordRequired')
  } else if (confirmationIssue === 'mismatch') {
    fieldErrors.confirmPassword = t('auth.errors.passwordMismatch')
  }

  return (
    emailOk &&
    !fieldErrors.name &&
    !fieldErrors.password &&
    !fieldErrors.confirmPassword
  )
}

async function handleLogin() {
  if (!validateLogin()) return

  submitting.value = true
  try {
    const email = form.email.trim()
    const { error } = await authClient.signIn.email({
      email,
      password: form.password,
      callbackURL: `${window.location.origin}/login?verified=1`,
    })
    if (error) {
      if (isEmailNotVerifiedError(error)) {
        unverifiedEmail.value = email
      }
      formError.value = resolveAuthErrorMessage(error, t)
      return
    }
    unverifiedEmail.value = ''
    queryClient.removeQueries({ queryKey: ['me'] })
    await queryClient.fetchQuery({ ...sessionQueryOptions, staleTime: 0 })
    await router.push(redirectTarget.value)
  } catch (error) {
    formError.value = resolveAuthErrorMessage(error, t)
  } finally {
    submitting.value = false
  }
}

async function handleRegister() {
  if (!validateRegister()) return

  submitting.value = true
  try {
    const email = form.email.trim()
    const { error } = await authClient.signUp.email({
      name: form.name.trim(),
      email,
      password: form.password,
      callbackURL: `${window.location.origin}/login?verified=1`,
    })
    if (error) {
      formError.value = resolveAuthErrorMessage(error, t)
      return
    }
    sentEmail.value = email
  } catch (error) {
    formError.value = resolveAuthErrorMessage(error, t)
  } finally {
    submitting.value = false
  }
}

async function handleSubmit() {
  formError.value = ''
  notice.value = ''
  if (isRegister.value) {
    await handleRegister()
  } else {
    await handleLogin()
  }
}

async function handleResend() {
  await resend(unverifiedEmail.value || sentEmail.value || form.email)
}

function clearUnverified() {
  unverifiedEmail.value = ''
  formError.value = ''
}

async function backToLogin() {
  if (sentEmail.value) form.email = sentEmail.value
  await switchMode('login')
}
</script>

<template>
  <div class="mx-auto w-full max-w-md">
    <UCard v-if="sentEmail">
      <template #header>
        <h1 class="text-xl font-semibold text-highlighted">
          {{ t('auth.verifySentTitle') }}
        </h1>
      </template>

      <div class="space-y-4">
        <UAlert
          color="info"
          variant="subtle"
          icon="i-lucide-mail-check"
          :description="t('auth.verifySentDescription', { email: sentEmail })"
        />

        <p class="text-sm text-muted">
          {{ t('auth.resendHint') }}
        </p>

        <UAlert v-if="notice" color="success" variant="subtle" :description="notice" />
        <UAlert v-if="resendError" color="error" variant="subtle" :description="resendError" />

        <div class="flex flex-col gap-2">
          <UButton
            variant="outline"
            color="neutral"
            block
            :loading="resending"
            @click="handleResend"
          >
            {{ resending ? t('auth.resending') : t('auth.resendVerification') }}
          </UButton>
          <UButton block @click="backToLogin">
            {{ t('auth.backToLogin') }}
          </UButton>
        </div>
      </div>
    </UCard>

    <UCard v-else>
      <template #header>
        <div class="space-y-4">
          <div
            class="grid grid-cols-2 gap-1 rounded-full border border-default bg-elevated/60 p-1"
            role="tablist"
            :aria-label="t('nav.login')"
            data-testid="auth-mode-switch"
          >
            <button
              type="button"
              role="tab"
              class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
              :class="
                !isRegister
                  ? 'bg-primary text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              :aria-selected="!isRegister"
              data-testid="auth-mode-login"
              @click="switchMode('login')"
            >
              {{ t('auth.modeLogin') }}
            </button>
            <button
              type="button"
              role="tab"
              class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
              :class="
                isRegister
                  ? 'bg-primary text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              :aria-selected="isRegister"
              data-testid="auth-mode-register"
              @click="switchMode('register')"
            >
              {{ t('auth.modeRegister') }}
            </button>
          </div>

          <div>
            <h1 class="text-xl font-semibold text-highlighted">
              {{ isRegister ? t('auth.registerTitle') : t('auth.loginTitle') }}
            </h1>
            <p class="mt-1 text-sm text-muted">
              {{ isRegister ? t('auth.registerSubtitle') : t('auth.loginSubtitle') }}
            </p>
          </div>
        </div>
      </template>

      <div class="space-y-4">
        <UAlert
          v-if="verified && !isRegister"
          color="success"
          variant="subtle"
          :title="t('auth.verifiedTitle')"
          :description="t('auth.verifiedDescription')"
          icon="i-lucide-circle-check"
        />

        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          :title="unverifiedEmail ? t('auth.notVerifiedTitle') : t('auth.loginFailedTitle')"
          :description="formError"
          icon="i-lucide-circle-alert"
        />

        <form class="space-y-4" novalidate @submit.prevent="handleSubmit">
          <UFormField
            v-if="isRegister"
            :label="t('auth.nameLabel')"
            :error="fieldErrors.name"
          >
            <UInput
              v-model="form.name"
              type="text"
              autocomplete="nickname"
              class="w-full"
              :placeholder="t('auth.namePlaceholder')"
              :color="fieldErrors.name ? 'error' : undefined"
            />
          </UFormField>

          <UFormField :label="t('auth.emailLabel')" :error="fieldErrors.email">
            <UInput
              v-model="form.email"
              type="email"
              autocomplete="email"
              class="w-full"
              :placeholder="t('auth.emailPlaceholder')"
              :color="fieldErrors.email ? 'error' : undefined"
              @update:model-value="clearUnverified"
            />
          </UFormField>

          <UFormField
            :label="t('auth.passwordLabel')"
            :error="fieldErrors.password"
            :hint="isRegister ? t('auth.passwordHint') : undefined"
          >
            <UInput
              v-model="form.password"
              type="password"
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              class="w-full"
              :placeholder="t('auth.passwordPlaceholder')"
              :color="fieldErrors.password ? 'error' : undefined"
            />
          </UFormField>

          <UFormField
            v-if="isRegister"
            :label="t('auth.confirmPasswordLabel')"
            :error="fieldErrors.confirmPassword"
          >
            <UInput
              v-model="form.confirmPassword"
              type="password"
              autocomplete="new-password"
              class="w-full"
              :placeholder="t('auth.confirmPasswordPlaceholder')"
              :color="fieldErrors.confirmPassword ? 'error' : undefined"
            />
          </UFormField>

          <div v-if="!isRegister" class="flex justify-end">
            <UButton
              :to="{ name: 'forgot-password' }"
              variant="link"
              color="primary"
              size="xs"
              class="px-0"
            >
              {{ t('auth.forgotLink') }}
            </UButton>
          </div>

          <div
            v-if="!isRegister && showUnverifiedPanel"
            class="rounded-xl border border-default bg-elevated/50 p-4"
          >
            <p class="text-sm text-muted">
              {{ t('auth.resendHint') }}
            </p>
            <UButton
              class="mt-3"
              variant="outline"
              color="neutral"
              :loading="resending"
              @click="handleResend"
            >
              {{ resending ? t('auth.resending') : t('auth.resendVerification') }}
            </UButton>
          </div>

          <UAlert
            v-if="notice"
            color="success"
            variant="subtle"
            :description="notice"
          />
          <UAlert
            v-if="resendError"
            color="error"
            variant="subtle"
            :description="resendError"
          />

          <UButton type="submit" block size="lg" :loading="submitting">
            {{ isRegister ? t('auth.registerButton') : t('auth.loginButton') }}
          </UButton>
        </form>

        <p v-if="!isRegister" class="text-center text-sm text-muted">
          {{ t('auth.noAccount') }}
          <UButton
            variant="link"
            color="primary"
            size="sm"
            class="px-1"
            data-testid="auth-go-register"
            @click="switchMode('register')"
          >
            {{ t('auth.goRegister') }}
          </UButton>
        </p>
        <p v-else class="text-center text-sm text-muted">
          {{ t('auth.hasAccount') }}
          <UButton
            variant="link"
            color="primary"
            size="sm"
            class="px-1"
            data-testid="auth-go-login"
            @click="switchMode('login')"
          >
            {{ t('auth.goLogin') }}
          </UButton>
        </p>
      </div>
    </UCard>
  </div>
</template>
