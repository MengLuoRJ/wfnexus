export type GlobalLocale = 'zh-CN' | 'en-US'
export type AppLocale = GlobalLocale | 'zh-Hans'
export type AppRealm = 'global' | 'cn'

export const DEFAULT_LOCALE: GlobalLocale = 'zh-CN'
export const DEFAULT_REALM: AppRealm = 'global'
export const CN_LOCALE: AppLocale = 'zh-Hans'

const STORAGE_KEY = 'wfnexus.locale'
const REALM_STORAGE_KEY = 'wfnexus.realm'

function isGlobalLocale(value: unknown): value is GlobalLocale {
  return value === 'zh-CN' || value === 'en-US'
}

export function readStoredLocale(): GlobalLocale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isGlobalLocale(stored)) {
      return stored
    }
  } catch {
    // Storage may be unavailable (private mode); fall back to the default locale.
  }
  return DEFAULT_LOCALE
}

export function storeLocale(locale: GlobalLocale): void {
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

export function effectiveLocaleFor(
  realm: AppRealm,
  preferredLocale: GlobalLocale,
): AppLocale {
  return realm === 'cn' ? CN_LOCALE : preferredLocale
}

export function htmlLangFor(locale: AppLocale): string {
  return locale === 'en-US' ? 'en-US' : 'zh-CN'
}

export function readInitialLocale(): AppLocale {
  return effectiveLocaleFor(readStoredRealm(), readStoredLocale())
}
