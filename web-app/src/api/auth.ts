import { queryOptions } from '@tanstack/vue-query'
import { createAuthClient } from 'better-auth/vue'
import { twoFactorClient } from 'better-auth/client/plugins'
import { offlineAuthSessionFallback, recordOnlineIdentity } from '@/lib/offline/session'

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL || undefined,
  disableDefaultFetchPlugins: true,
  plugins: [twoFactorClient()],
  fetchOptions: {
    credentials: 'include',
    headers: {
      'X-WFN-Client': 'web',
    },
  },
})

export const sessionQueryKey = ['auth', 'session'] as const

type SessionData = NonNullable<Awaited<ReturnType<typeof authClient.getSession>>['data']>

async function fetchSession(): Promise<SessionData | null> {
  try {
    const { data, error } = await authClient.getSession()
    if (error) {
      if (error.status === 401) return null
      throw error
    }
    if (data?.user) {
      recordOnlineIdentity(data.user as Parameters<typeof recordOnlineIdentity>[0])
    }
    return data ?? null
  } catch (error) {
    const status = (error as { status?: number } | null)?.status
    if (status === 401) return null
    const fallback = offlineAuthSessionFallback()
    return fallback ? (fallback as unknown as SessionData) : null
  }
}

export type AuthSession = NonNullable<Awaited<ReturnType<typeof fetchSession>>>

export const sessionQueryOptions = queryOptions({
  queryKey: sessionQueryKey,
  queryFn: fetchSession,
  staleTime: 15_000,
  retry: false,
})

type BetterAuthErrorLike = {
  status?: number
  statusText?: string
  message?: string
  code?: string
  error?: {
    code?: string
    message?: string
  }
}

export type AuthErrorInfo = {
  status?: number
  code?: string
  message: string
}

export function getAuthErrorInfo(error: unknown): AuthErrorInfo {
  if (!error || typeof error !== 'object') {
    return { message: '' }
  }
  const value = error as BetterAuthErrorLike
  return {
    status: value.status,
    code: value.code ?? value.error?.code,
    message: value.error?.message ?? value.message ?? value.statusText ?? '',
  }
}

export function isEmailNotVerifiedError(error: unknown): boolean {
  const info = getAuthErrorInfo(error)
  return (
    info.code === 'EMAIL_NOT_VERIFIED' ||
    /verif/i.test(info.message)
  )
}

export function isInvalidCredentialsError(error: unknown): boolean {
  const info = getAuthErrorInfo(error)
  return info.status === 401 || info.code === 'INVALID_EMAIL_OR_PASSWORD'
}

export function isTooManyRequestsError(error: unknown): boolean {
  return getAuthErrorInfo(error).status === 429
}

export function isInvalidTokenError(error: unknown): boolean {
  const info = getAuthErrorInfo(error)
  return info.code === 'INVALID_TOKEN' || /token/i.test(info.message)
}
