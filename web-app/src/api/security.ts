import { http, getHttpStatus } from './http'

export interface PasswordCodeRequestResponse {
  sent: true
  expiresInSeconds: number
  cooldownSeconds: number
}

export interface AccountSession {
  id: string
  current: boolean
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  lastActiveAt: string
  expiresAt: string
}

export interface AccountSessionsResponse {
  items: AccountSession[]
  maxDevices: number
  serverTime: string
}

export interface LoginRecord {
  id: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface LoginHistoryResponse {
  items: LoginRecord[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  serverTime: string
}

export async function fetchAccountSessions(): Promise<AccountSessionsResponse> {
  const { data } = await http.get<AccountSessionsResponse>('/api/v1/account/sessions')
  return data
}

export async function fetchLoginHistory(page = 1): Promise<LoginHistoryResponse> {
  const { data } = await http.get<LoginHistoryResponse>('/api/v1/account/login-history', {
    params: { page },
  })
  return data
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
