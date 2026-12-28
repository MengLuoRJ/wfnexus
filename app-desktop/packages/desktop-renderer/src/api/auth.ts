import { API_BASE_URL, CLIENT_HEADER, WEB_APP_URL } from '@/lib/env'

export interface AuthUser {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
}

export interface SignUpResponse {
  token?: string | null
  user?: AuthUser
}

export interface SignInResponse {
  token?: string | null
  twoFactorRedirect?: boolean
  twoFactorMethods?: string[]
  twoFactorToken?: string
  user?: AuthUser
}

export class AuthRequestError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'AuthRequestError'
    this.status = status
    this.code = code
  }
}

interface ErrorPayload {
  message?: string
  code?: string
  error?: { message?: string; code?: string }
}

const verifyCallbackUrl = `${WEB_APP_URL}/login?verified=1`
const resetRedirectUrl = `${WEB_APP_URL}/reset-password`

async function authRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<{ data: T; token?: string }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-WFN-Client': CLIENT_HEADER,
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'omit',
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    throw new AuthRequestError(
      0,
      error instanceof Error ? error.message : 'Network error',
      'NETWORK_ERROR',
    )
  }
  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }
  if (!response.ok) {
    const error = payload as ErrorPayload | null
    throw new AuthRequestError(
      response.status,
      error?.error?.message ?? error?.message ?? response.statusText,
      error?.error?.code ?? error?.code,
    )
  }
  const data = payload as T
  const headerToken = response.headers.get('set-auth-token') ?? undefined
  const bodyToken =
    payload &&
    typeof payload === 'object' &&
    typeof (payload as { token?: unknown }).token === 'string'
      ? (payload as { token: string }).token
      : undefined
  return { data, token: headerToken ?? bodyToken }
}

export async function signUpWithEmail(input: {
  name: string
  email: string
  password: string
}): Promise<SignUpResponse> {
  const { data, token } = await authRequest<SignUpResponse>('/api/auth/sign-up/email', {
    method: 'POST',
    body: { ...input, callbackURL: verifyCallbackUrl },
  })
  return { ...data, token: token ?? data.token ?? null }
}

export async function signInWithEmail(input: {
  email: string
  password: string
}): Promise<SignInResponse> {
  const { data, token } = await authRequest<SignInResponse>('/api/auth/sign-in/email', {
    method: 'POST',
    body: { ...input, callbackURL: verifyCallbackUrl },
  })
  if (!token && !data.token && !data.twoFactorRedirect) {
    throw new AuthRequestError(500, 'Sign-in response did not include a token', 'MISSING_TOKEN')
  }
  return { ...data, token: token ?? data.token ?? null }
}

export async function verifyTwoFactorLogin(input: {
  code: string
  twoFactorToken: string
  method: 'totp' | 'backup'
}): Promise<SignInResponse> {
  const path =
    input.method === 'backup'
      ? '/api/auth/two-factor/verify-backup-code'
      : '/api/auth/two-factor/verify-totp'
  const { data, token } = await authRequest<SignInResponse>(path, {
    method: 'POST',
    body: { code: input.code, twoFactorToken: input.twoFactorToken },
  })
  return { ...data, token: token ?? data.token ?? null }
}

export async function signOutWithToken(token: string): Promise<void> {
  await authRequest('/api/auth/sign-out', { method: 'POST', body: {}, token })
}

export async function sendVerificationEmail(email: string): Promise<void> {
  await authRequest('/api/auth/send-verification-email', {
    method: 'POST',
    body: { email, callbackURL: verifyCallbackUrl },
  })
}

export async function requestPasswordReset(email: string): Promise<void> {
  await authRequest('/api/auth/request-password-reset', {
    method: 'POST',
    body: { email, redirectTo: resetRedirectUrl },
  })
}

export function isEmailNotVerifiedError(error: unknown): boolean {
  return (
    error instanceof AuthRequestError &&
    (error.code === 'EMAIL_NOT_VERIFIED' || /verif/i.test(error.message))
  )
}

export function isInvalidCredentialsError(error: unknown): boolean {
  return (
    error instanceof AuthRequestError &&
    (error.status === 401 ||
      error.code === 'INVALID_EMAIL_OR_PASSWORD' ||
      error.code === 'INVALID_PASSWORD' ||
      error.code === 'USER_NOT_FOUND')
  )
}

export function isTooManyRequestsError(error: unknown): boolean {
  return error instanceof AuthRequestError && error.status === 429
}
