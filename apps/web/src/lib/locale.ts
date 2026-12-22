export type AppLocale = 'zh-CN' | 'en-US'

export const DEFAULT_LOCALE: AppLocale = 'zh-CN'

const STORAGE_KEY = 'wfnexus.locale'

function isAppLocale(value: unknown): value is AppLocale {
  return value === 'zh-CN' || value === 'en-US'
}

export function readStoredLocale(): AppLocale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isAppLocale(stored)) {
      return stored
    }
  } catch {
    // Storage may be unavailable (private mode); fall back to the default locale.
  }
  return DEFAULT_LOCALE
}

export function storeLocale(locale: AppLocale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // Ignore storage failures; locale still applies for the current session.
  }
}
