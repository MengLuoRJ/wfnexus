<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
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
import { isValidEmail } from '@/lib/validation'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()

useHead({ title: computed(() => t('meta.loginTitle')) })

const form = reactive({ email: '', password: '' })
const fieldErrors = reactive<{ email?: string; password?: string }>({})
const formError = ref('')
const submitting = ref(false)
const unverifiedEmail = ref('')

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

function validate(): boolean {
  fieldErrors.email = undefined
  fieldErrors.password = undefined
  const email = form.email.trim()
  if (!email) {
    fieldErrors.email = t('auth.errors.emailRequired')
  } else if (!isValidEmail(email)) {
    fieldErrors.email = t('auth.errors.invalidEmail')
  }
  if (!form.password) {
    fieldErrors.password = t('auth.errors.passwordRequired')
  }
  return !fieldErrors.email && !fieldErrors.password
}

async function handleSubmit() {
  formError.value = ''
  notice.value = ''
  if (!validate()) return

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

async function handleResend() {
  await resend(unverifiedEmail.value || form.email)
}

function clearUnverified() {
  unverifiedEmail.value = ''
  formError.value = ''
}
</script>

<template>
  <div class="mx-auto w-full max-w-md">
    <UCard>
      <template #header>
        <h1 class="text-xl font-semibold text-highlighted">
          {{ t('auth.loginTitle') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('auth.loginSubtitle') }}
        </p>
      </template>

      <div class="space-y-4">
        <UAlert
          v-if="verified"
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

          <UFormField :label="t('auth.passwordLabel')" :error="fieldErrors.password">
            <UInput
              v-model="form.password"
              type="password"
              autocomplete="current-password"
              class="w-full"
              :placeholder="t('auth.passwordPlaceholder')"
              :color="fieldErrors.password ? 'error' : undefined"
            />
          </UFormField>

          <div class="flex justify-end">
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
            v-if="showUnverifiedPanel"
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
            {{ t('auth.loginButton') }}
          </UButton>
        </form>

        <p class="text-center text-sm text-muted">
          {{ t('auth.noAccount') }}
          <UButton :to="{ name: 'register' }" variant="link" color="primary" size="sm" class="px-1">
            {{ t('auth.goRegister') }}
          </UButton>
        </p>
      </div>
    </UCard>
  </div>
</template>
