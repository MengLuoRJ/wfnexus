export type GlobalLocale = 'zh-CN' | 'en-US'
export type AppLocale = GlobalLocale | 'zh-Hans'
export type AppRealm = 'global' | 'cn'
export type ThemePreference = 'system' | 'dark' | 'light'

export const DEFAULT_LOCALE: GlobalLocale = 'zh-CN'
export const DEFAULT_REALM: AppRealm = 'global'
export const CN_LOCALE: AppLocale = 'zh-Hans'

const STORAGE_KEY = 'wfnexus.locale'
const REALM_STORAGE_KEY = 'wfnexus.realm'
const THEME_STORAGE_KEY = 'wfnexus.theme'

function isGlobalLocale(value: unknown): value is GlobalLocale {
  return value === 'zh-CN' || value === 'en-US'
}

function isRealm(value: unknown): value is AppRealm {
  return value === 'global' || value === 'cn'
}

function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'dark' || value === 'light'
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage failures still keep the value in memory for this session.
  }
}

export function readStoredLocale(): GlobalLocale {
  const stored = readStorage(STORAGE_KEY)
  return isGlobalLocale(stored) ? stored : DEFAULT_LOCALE
}

export function storeLocale(locale: GlobalLocale): void {
  writeStorage(STORAGE_KEY, locale)
}

export function readStoredRealm(): AppRealm {
  const stored = readStorage(REALM_STORAGE_KEY)
  return isRealm(stored) ? stored : DEFAULT_REALM
}

export function storeRealm(realm: AppRealm): void {
  writeStorage(REALM_STORAGE_KEY, realm)
}

export function readStoredTheme(): ThemePreference {
  const stored = readStorage(THEME_STORAGE_KEY)
  return isTheme(stored) ? stored : 'system'
}

export function storeTheme(theme: ThemePreference): void {
  writeStorage(THEME_STORAGE_KEY, theme)
}

export function effectiveLocaleFor(realm: AppRealm, preferredLocale: GlobalLocale): AppLocale {
  return realm === 'cn' ? CN_LOCALE : preferredLocale
}

export function htmlLangFor(locale: AppLocale): string {
  return locale === 'en-US' ? 'en-US' : 'zh-CN'
}

export function readInitialLocale(): AppLocale {
  return effectiveLocaleFor(readStoredRealm(), readStoredLocale())
}

export function effectiveTheme(theme: ThemePreference): 'dark' | 'light' {
  if (theme !== 'system') return theme
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'dark'
  }
}
