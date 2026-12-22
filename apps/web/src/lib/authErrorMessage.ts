import { isEmailNotVerifiedError, isInvalidCredentialsError, isTooManyRequestsError } from '@/api/auth'
import type { ComposerTranslation } from 'vue-i18n'

export function resolveAuthErrorMessage(error: unknown, t: ComposerTranslation): string {
  if (isEmailNotVerifiedError(error)) {
    return t('auth.errors.emailNotVerified')
  }
  if (isInvalidCredentialsError(error)) {
    return t('auth.errors.invalidCredentials')
  }
  if (isTooManyRequestsError(error)) {
    return t('auth.errors.tooManyRequests')
  }
  return t('auth.errors.generic')
}
