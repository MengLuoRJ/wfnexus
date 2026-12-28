import {
  effectiveLocaleFor,
  readStoredLocale,
  readStoredRealm,
  type AppLocale,
  type AppRealm,
  type GlobalLocale,
} from './locale'

let activeRealm: AppRealm = readStoredRealm()
let activeLocale: AppLocale = effectiveLocaleFor(activeRealm, readStoredLocale())

export function syncAppContext(realm: AppRealm, preferredLocale: GlobalLocale): void {
  activeRealm = realm
  activeLocale = effectiveLocaleFor(realm, preferredLocale)
}

export function getActiveRealm(): AppRealm {
  return activeRealm
}

export function getActiveLocale(): AppLocale {
  return activeLocale
}

export function getActiveContentLang(): 'zh-CN' | 'en' {
  return activeLocale === 'en-US' ? 'en' : 'zh-CN'
}
