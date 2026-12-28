import axios from 'axios'
import { API_BASE_URL, CLIENT_HEADER, WEB_APP_URL } from '@/lib/env'

let authToken: string | null = null

export function setHttpAuthToken(token: string | null): void {
  authToken = token
}

export function getHttpAuthToken(): string | null {
  return authToken
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  timeout: 20_000,
  headers: {
    Accept: 'application/json',
    'X-WFN-Client': CLIENT_HEADER,
  },
})

const IMAGE_PATH_PATTERN = /^\/[A-Za-z0-9_./-]+\.(?:webp|png|jpe?g|svg|gif)$/i
const BUNDLED_ASSET_PREFIXES = ['/codex/', '/worldstate/']

function rewriteAssetPath(value: string): string {
  if (!IMAGE_PATH_PATTERN.test(value)) return value
  // Game icons and images are bundled with the desktop app so they work offline
  // and under app:// without reaching the Web origin.
  if (BUNDLED_ASSET_PREFIXES.some((prefix) => value.startsWith(prefix))) return value
  return `${WEB_APP_URL}${value}`
}

function rewriteAssetUrls(value: unknown): unknown {
  if (typeof value === 'string') {
    return rewriteAssetPath(value)
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const item = value[index]
      if (typeof item === 'string' && IMAGE_PATH_PATTERN.test(item)) {
        value[index] = rewriteAssetPath(item)
      } else if (item && typeof item === 'object') {
        rewriteAssetUrls(item)
      }
    }
    return value
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of Object.keys(record)) {
      record[key] = rewriteAssetUrls(record[key])
    }
  }
  return value
}

http.interceptors.request.use((config) => {
  if (authToken) config.headers.Authorization = `Bearer ${authToken}`
  config.headers['X-WFN-Client'] = CLIENT_HEADER
  return config
})

http.interceptors.response.use((response) => {
  if (response.data && typeof response.data === 'object' && !(response.data instanceof Blob)) {
    rewriteAssetUrls(response.data)
  }
  return response
})

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function getHttpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error)
    ? error.response?.status
    : error instanceof ApiError
      ? error.status
      : undefined
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.code
  if (!axios.isAxiosError(error)) return undefined
  const data = error.response?.data as { error?: { code?: unknown }; code?: unknown } | undefined
  return typeof data?.error?.code === 'string'
    ? data.error.code
    : typeof data?.code === 'string'
      ? data.code
      : undefined
}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: { message?: unknown }; message?: unknown }
      | undefined
    if (typeof data?.error?.message === 'string') return data.error.message
    if (typeof data?.message === 'string') return data.message
    return error.message
  }
  return typeof error === 'string' ? error : ''
}

export function isUnauthorized(error: unknown): boolean {
  return getHttpStatus(error) === 401
}
