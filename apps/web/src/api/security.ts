import { http, getHttpStatus } from './http'

export interface PasswordCodeRequestResponse {
  sent: true
  expiresInSeconds: number
  cooldownSeconds: number
}

export async function requestPasswordChangeCode(): Promise<PasswordCodeRequestResponse> {
  const { data } = await http.post<PasswordCodeRequestResponse>(
    '/api/v1/account/password/request-code',
  )
  return data
}

export async function changePasswordWithCode(input: {
  code: string
  newPassword: string
}): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/api/v1/account/password/change', input)
  return data
}

export interface ApiErrorBody {
  error?: {
    code?: string
    message?: string
    details?: { retryAfterSeconds?: number }
  }
}

export function getApiErrorCode(error: unknown): string | undefined {
  return (error as { response?: { data?: ApiErrorBody } })?.response?.data?.error?.code
}

export function getRetryAfterSeconds(error: unknown): number | null {
  const seconds = (error as { response?: { data?: ApiErrorBody } })?.response?.data?.error?.details
    ?.retryAfterSeconds
  return typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : null
}

export { getHttpStatus }
