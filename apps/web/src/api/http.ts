import axios from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  withCredentials: true,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'X-WFN-Client': 'web',
  },
})

export function getHttpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined
  const data = error.response?.data as { error?: { code?: unknown } } | undefined
  return typeof data?.error?.code === 'string' ? data.error.code : undefined
}
