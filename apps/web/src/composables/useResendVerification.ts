import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { authClient, isTooManyRequestsError } from '@/api/auth'
import { isValidEmail } from '@/lib/validation'

export function useResendVerification() {
  const { t } = useI18n()
  const resending = ref(false)
  const notice = ref('')
  const resendError = ref('')

  async function resend(email: string): Promise<boolean> {
    notice.value = ''
    resendError.value = ''
    const trimmed = email.trim()
    if (!isValidEmail(trimmed)) {
      resendError.value = t('auth.errors.invalidEmail')
      return false
    }

    resending.value = true
    try {
      const { error } = await authClient.sendVerificationEmail({
        email: trimmed,
        callbackURL: `${window.location.origin}/login?verified=1`,
      })
      if (error) {
        resendError.value = isTooManyRequestsError(error)
          ? t('auth.errors.tooManyRequests')
          : t('auth.errors.generic')
        return false
      }
      notice.value = t('auth.verificationResent')
      return true
    } catch {
      resendError.value = t('auth.errors.generic')
      return false
    } finally {
      resending.value = false
    }
  }

  return { resending, notice, resendError, resend }
}
