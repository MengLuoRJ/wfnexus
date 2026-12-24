<script setup lang="ts">
import { computed, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { authClient } from '@/api/auth'
import { resolveAuthErrorMessage } from '@/lib/authErrorMessage'
import { isValidEmail } from '@/lib/validation'

const { t } = useI18n()

useHead({ title: computed(() => t('meta.forgotTitle')) })

const email = ref('')
const fieldError = ref('')
const formError = ref('')
const submitting = ref(false)
const sent = ref(false)

async function handleSubmit() {
  fieldError.value = ''
  formError.value = ''
  const trimmed = email.value.trim()
  if (!trimmed) {
    fieldError.value = t('auth.errors.emailRequired')
    return
  }
  if (!isValidEmail(trimmed)) {
    fieldError.value = t('auth.errors.invalidEmail')
    return
  }

  submitting.value = true
  try {
    const { error } = await authClient.requestPasswordReset({
      email: trimmed,
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      formError.value = resolveAuthErrorMessage(error, t)
      return
    }
    sent.value = true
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
          {{ t('auth.forgotTitle') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('auth.forgotSubtitle') }}
        </p>
      </template>

      <div v-if="sent" class="space-y-4">
        <UAlert
          color="success"
          variant="subtle"
          icon="i-tabler-mail-check"
          :title="t('auth.resetSentTitle')"
          :description="t('auth.resetSentDescription')"
        />
        <UButton :to="{ name: 'login' }" block>
          {{ t('auth.backToLogin') }}
        </UButton>
      </div>

      <form v-else class="space-y-4" novalidate @submit.prevent="handleSubmit">
        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          :description="formError"
          icon="i-tabler-alert-circle"
        />

        <UFormField :label="t('auth.emailLabel')" :error="fieldError">
          <UInput
            v-model="email"
            type="email"
            autocomplete="email"
            class="w-full"
            :placeholder="t('auth.emailPlaceholder')"
            :color="fieldError ? 'error' : undefined"
          />
        </UFormField>

        <UButton type="submit" block size="lg" :loading="submitting">
          {{ t('auth.sendResetButton') }}
        </UButton>

        <p class="text-center text-sm text-muted">
          <UButton :to="{ name: 'login' }" variant="link" color="primary" size="sm">
            {{ t('auth.backToLogin') }}
          </UButton>
        </p>
      </form>
    </UCard>
  </div>
</template>
