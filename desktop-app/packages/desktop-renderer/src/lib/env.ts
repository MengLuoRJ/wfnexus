function trimSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

export const API_BASE_URL = trimSlash(
  import.meta.env.VITE_API_URL?.trim() ||
    (import.meta.env.DEV ? 'http://localhost:3000' : 'https://api.wfnexus.net'),
)

export const WEB_APP_URL = trimSlash(
  import.meta.env.VITE_WEB_URL?.trim() ||
    (import.meta.env.DEV ? 'http://localhost:5173' : 'https://wfnexus.net'),
)

export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '0.1.0'

export const CLIENT_HEADER = 'app-desktop'
