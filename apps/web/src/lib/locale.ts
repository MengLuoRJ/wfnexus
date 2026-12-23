export type AppLocale = 'zh-CN' | 'en-US'
export type AppRealm = 'global' | 'cn'

export const DEFAULT_LOCALE: AppLocale = 'zh-CN'
export const DEFAULT_REALM: AppRealm = 'global'

const STORAGE_KEY = 'wfnexus.locale'
const REALM_STORAGE_KEY = 'wfnexus.realm'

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

export function readStoredRealm(): AppRealm {
  try {
    const stored = localStorage.getItem(REALM_STORAGE_KEY)
    if (stored === 'global' || stored === 'cn') {
      return stored
    }
  } catch {
    // Storage may be unavailable; fall back to the global realm.
  }
  return DEFAULT_REALM
}

export function storeRealm(realm: AppRealm): void {
  try {
    localStorage.setItem(REALM_STORAGE_KEY, realm)
  } catch {
    // Ignore storage failures; realm still applies for the current session.
  }
}

export function effectiveLocaleFor(realm: AppRealm, preferredLocale: AppLocale): AppLocale {
  return realm === 'cn' ? 'zh-CN' : preferredLocale
}

export function readInitialLocale(): AppLocale {
  return effectiveLocaleFor(readStoredRealm(), readStoredLocale())
}
