<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { authClient, isInvalidTokenError } from '@/api/auth'
import { resolveAuthErrorMessage } from '@/lib/authErrorMessage'
import { validatePassword, validatePasswordConfirmation } from '@/lib/validation'

const { t } = useI18n()
const route = useRoute()

useHead({ title: computed(() => t('meta.resetTitle')) })

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const linkError = computed(() => route.query.error)
const invalidLink = ref(false)
const success = ref(false)
const formError = ref('')
const submitting = ref(false)

const form = reactive({
  password: '',
  confirmPassword: '',
})
const fieldErrors = reactive<{ password?: string; confirmPassword?: string }>({})

const showInvalid = computed(() => invalidLink.value || Boolean(linkError.value) || !token.value)
const errorCode = computed(() => (typeof linkError.value === 'string' ? linkError.value : ''))

function validate(): boolean {
  fieldErrors.password = undefined
  fieldErrors.confirmPassword = undefined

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

  return !fieldErrors.password && !fieldErrors.confirmPassword
}

async function handleSubmit() {
  formError.value = ''
  if (!validate() || !token.value) return

  submitting.value = true
  try {
    const { error } = await authClient.resetPassword({
      newPassword: form.password,
      token: token.value,
    })
    if (error) {
      if (isInvalidTokenError(error)) {
        invalidLink.value = true
      }
      formError.value = isInvalidTokenError(error)
        ? t('auth.errors.invalidToken')
        : resolveAuthErrorMessage(error, t)
      return
    }
    success.value = true
    form.password = ''
    form.confirmPassword = ''
  } catch (error) {
    formError.value = resolveAuthErrorMessage(error, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-md">
    <UCard>
      <template #header>
        <h1 class="text-xl font-semibold text-highlighted">
          {{ t('auth.resetTitle') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('auth.resetSubtitle') }}
        </p>
      </template>

      <div v-if="success" class="space-y-4">
        <UAlert
          color="success"
          variant="subtle"
          icon="i-lucide-circle-check"
          :title="t('auth.resetSuccessTitle')"
          :description="t('auth.resetSuccessDescription')"
        />
        <UButton :to="{ name: 'login' }" block>
          {{ t('auth.goLogin') }}
        </UButton>
      </div>

      <div v-else-if="showInvalid" class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-link-2-off"
          :title="t('auth.resetInvalidTitle')"
          :description="t('auth.resetInvalidDescription')"
        />
        <p v-if="errorCode && !token" class="text-center text-xs text-muted">
          {{ errorCode }}
        </p>
        <UButton :to="{ name: 'forgot-password' }" block>
          {{ t('auth.requestNewReset') }}
        </UButton>
        <p class="text-center text-sm text-muted">
          <UButton :to="{ name: 'login' }" variant="link" color="primary" size="sm">
            {{ t('auth.backToLogin') }}
          </UButton>
        </p>
      </div>

      <form v-else class="space-y-4" novalidate @submit.prevent="handleSubmit">
        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          :description="formError"
          icon="i-lucide-circle-alert"
        />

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
          {{ t('auth.resetButton') }}
        </UButton>
      </form>
    </UCard>
  </div>
</template>
