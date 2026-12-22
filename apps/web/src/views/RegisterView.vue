<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { authClient } from '@/api/auth'
import { useResendVerification } from '@/composables/useResendVerification'
import { resolveAuthErrorMessage } from '@/lib/authErrorMessage'
import {
  isValidEmail,
  validateDisplayName,
  validatePassword,
  validatePasswordConfirmation,
} from '@/lib/validation'

const { t } = useI18n()

useHead({ title: computed(() => t('meta.registerTitle')) })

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
const sentEmail = ref('')

const { resending, notice, resendError, resend } = useResendVerification()

function validate(): boolean {
  fieldErrors.name = undefined
  fieldErrors.email = undefined
  fieldErrors.password = undefined
  fieldErrors.confirmPassword = undefined

  if (validateDisplayName(form.name)) {
    fieldErrors.name = t('auth.errors.nameRequired')
  }
  const email = form.email.trim()
  if (!email) {
    fieldErrors.email = t('auth.errors.emailRequired')
  } else if (!isValidEmail(email)) {
    fieldErrors.email = t('auth.errors.invalidEmail')
  }

  const passwordIssue = validatePassword(form.password)
  if (passwordIssue === 'required') {
    fieldErrors.password = t('auth.errors.passwordRequired')
  } else if (passwordIssue === 'too_short') {
    fieldErrors.password = t('auth.errors.passwordTooShort')
  }

  const confirmationIssue = validatePasswordConfirmation(form.password, form.confirmPassword)
  if (confirmationIssue === 'required') {
    fieldErrors.confirmPassword = t('auth.errors.confirmPasswordRequired')
  } else if (confirmationIssue === 'mismatch') {
    fieldErrors.confirmPassword = t('auth.errors.passwordMismatch')
  }

  return !fieldErrors.name && !fieldErrors.email && !fieldErrors.password && !fieldErrors.confirmPassword
}

async function handleSubmit() {
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    const { error } = await authClient.signUp.email({
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      callbackURL: `${window.location.origin}/login?verified=1`,
    })
    if (error) {
      formError.value = resolveAuthErrorMessage(error, t)
      return
    }
    sentEmail.value = form.email.trim()
  } catch (error) {
    formError.value = resolveAuthErrorMessage(error, t)
  } finally {
    submitting.value = false
  }
}

async function handleResend() {
  await resend(sentEmail.value)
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
          <UButton :to="{ name: 'login' }" block>
            {{ t('auth.backToLogin') }}
          </UButton>
        </div>
      </div>
    </UCard>

    <UCard v-else>
      <template #header>
        <h1 class="text-xl font-semibold text-highlighted">
          {{ t('auth.registerTitle') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('auth.registerSubtitle') }}
        </p>
      </template>

      <form class="space-y-4" novalidate @submit.prevent="handleSubmit">
        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          :description="formError"
          icon="i-lucide-circle-alert"
        />

        <UFormField :label="t('auth.nameLabel')" :error="fieldErrors.name">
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
          />
        </UFormField>

        <UFormField
          :label="t('auth.passwordLabel')"
          :error="fieldErrors.password"
          :hint="t('auth.passwordHint')"
        >
          <UInput
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            class="w-full"
            :placeholder="t('auth.passwordPlaceholder')"
            :color="fieldErrors.password ? 'error' : undefined"
          />
        </UFormField>

        <UFormField :label="t('auth.confirmPasswordLabel')" :error="fieldErrors.confirmPassword">
          <UInput
            v-model="form.confirmPassword"
            type="password"
            autocomplete="new-password"
            class="w-full"
            :placeholder="t('auth.confirmPasswordPlaceholder')"
            :color="fieldErrors.confirmPassword ? 'error' : undefined"
          />
        </UFormField>

        <UButton type="submit" block size="lg" :loading="submitting">
          {{ t('auth.registerButton') }}
        </UButton>
      </form>

      <template #footer>
        <p class="text-center text-sm text-muted">
          {{ t('auth.hasAccount') }}
          <UButton :to="{ name: 'login' }" variant="link" color="primary" size="sm" class="px-1">
            {{ t('auth.goLogin') }}
          </UButton>
        </p>
      </template>
    </UCard>
  </div>
</template>
