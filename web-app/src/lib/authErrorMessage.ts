import {
  getAuthErrorInfo,
  isEmailNotVerifiedError,
  isInvalidCredentialsError,
  isTooManyRequestsError,
} from '@/api/auth'
import type { ComposerTranslation } from 'vue-i18n'

export function resolveAuthErrorMessage(error: unknown, t: ComposerTranslation): string {
  if (getAuthErrorInfo(error).code === 'PASSWORD_TOO_WEAK') {
    return t('auth.errors.passwordPolicy')
  }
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
