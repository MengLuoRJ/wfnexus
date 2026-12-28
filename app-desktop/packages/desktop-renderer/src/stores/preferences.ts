import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { AppSettings } from '@wfnexus/desktop-shared/types/desktop.type'
import {
  ipcSettingsGetSnapshot,
  ipcSettingsOnChanged,
  ipcSettingsUpdate,
  ipcWindowSetTitleBarTheme,
} from '@/ipcs'
import { syncAppContext } from '@/lib/app-context'
import {
  effectiveLocaleFor,
  effectiveTheme,
  htmlLangFor,
  readStoredLocale,
  readStoredRealm,
  readStoredTheme,
  storeLocale,
  storeRealm,
  storeTheme,
  type AppLocale,
  type AppRealm,
  type GlobalLocale,
  type ThemePreference,
} from '@/lib/locale'
import { queryClient } from '@/lib/query'

function applyThemeClass(theme: ThemePreference): void {
  const resolved = effectiveTheme(theme)
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.classList.toggle('light', resolved === 'light')
  root.style.colorScheme = resolved
}

export type PlanningDisplayMode = 'both' | 'tabs' | 'todos' | 'plan'

const PLANNING_DISPLAY_MODE_KEY = 'wfnexus.planningDisplayMode'
const PLANNING_DISPLAY_MODES: PlanningDisplayMode[] = ['both', 'tabs', 'todos', 'plan']

function isPlanningDisplayMode(value: unknown): value is PlanningDisplayMode {
  return typeof value === 'string' && (PLANNING_DISPLAY_MODES as string[]).includes(value)
}

function defaultPlanningDisplayMode(): PlanningDisplayMode {
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
    return 'tabs'
  }
  return 'both'
}

function readPlanningDisplayMode(): PlanningDisplayMode {
  try {
    const stored = localStorage.getItem(PLANNING_DISPLAY_MODE_KEY)
    return isPlanningDisplayMode(stored) ? stored : defaultPlanningDisplayMode()
  } catch {
    return defaultPlanningDisplayMode()
  }
}

function storePlanningDisplayMode(value: PlanningDisplayMode): void {
  try {
    localStorage.setItem(PLANNING_DISPLAY_MODE_KEY, value)
  } catch {
    // Storage may be unavailable; keep the in-memory preference.
  }
}

export const usePreferencesStore = defineStore('preferences', () => {
  const realm = ref<AppRealm>(readStoredRealm())
  const preferredGlobalLocale = ref<GlobalLocale>(readStoredLocale())
  const theme = ref<ThemePreference>(readStoredTheme())
  const resolvedTheme = ref<'dark' | 'light'>(effectiveTheme(theme.value))
  const locale = computed<AppLocale>(() =>
    effectiveLocaleFor(realm.value, preferredGlobalLocale.value),
  )
  const htmlLang = computed(() => htmlLangFor(locale.value))
  const isChinese = computed(() => locale.value !== 'en-US')
  const planningDisplayMode = ref<PlanningDisplayMode>(readPlanningDisplayMode())

  let applyingRemote = false
  let mediaQuery: MediaQueryList | null = null
  let mediaHandler: (() => void) | null = null
  let initialized = false

  syncAppContext(realm.value, preferredGlobalLocale.value)

  function refreshResolvedTheme() {
    resolvedTheme.value = effectiveTheme(theme.value)
    applyThemeClass(theme.value)
    if (window.wfnexus) void ipcWindowSetTitleBarTheme(resolvedTheme.value === 'dark')
  }

  function writeSettings(patch: Partial<AppSettings>) {
    if (applyingRemote || !window.wfnexus) return
    void ipcSettingsUpdate(patch).then((result) => {
      if (!result.ok) console.error('[settings] update failed', result.error)
    })
  }

  function applyRemote(settings: AppSettings) {
    applyingRemote = true
    const realmChanged = settings.realm !== realm.value
    realm.value = settings.realm
    preferredGlobalLocale.value = settings.locale
    theme.value = settings.theme
    storeRealm(settings.realm)
    storeLocale(settings.locale)
    storeTheme(settings.theme)
    syncAppContext(realm.value, preferredGlobalLocale.value)
    refreshResolvedTheme()
    applyingRemote = false
    if (realmChanged) void queryClient.invalidateQueries()
  }

  function setRealm(value: AppRealm) {
    if (value !== 'global' && value !== 'cn') return
    if (realm.value === value) return
    realm.value = value
    storeRealm(value)
    syncAppContext(realm.value, preferredGlobalLocale.value)
    writeSettings({ realm: value })
    void queryClient.invalidateQueries()
  }

  function setLocale(value: GlobalLocale) {
    if (realm.value === 'cn') return
    if (preferredGlobalLocale.value === value) return
    preferredGlobalLocale.value = value
    storeLocale(value)
    syncAppContext(realm.value, value)
    writeSettings({ locale: value })
    void queryClient.invalidateQueries()
  }

  function toggleLocale() {
    if (realm.value === 'cn') return
    setLocale(preferredGlobalLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
  }

  function setTheme(value: ThemePreference) {
    if (theme.value === value) return
    theme.value = value
    storeTheme(value)
    refreshResolvedTheme()
    writeSettings({ theme: value })
  }

  function setPlanningDisplayMode(value: PlanningDisplayMode) {
    if (!isPlanningDisplayMode(value)) return
    planningDisplayMode.value = value
    storePlanningDisplayMode(value)
  }

  async function initialize() {
    if (initialized) return
    initialized = true
    if (window.wfnexus) {
      const result = await ipcSettingsGetSnapshot()
      if (result.ok) applyRemote(result.data)
      ipcSettingsOnChanged((settings) => applyRemote(settings))
    }
    refreshResolvedTheme()
    if (typeof window !== 'undefined' && window.matchMedia) {
      mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      mediaHandler = () => refreshResolvedTheme()
      mediaQuery.addEventListener('change', mediaHandler)
    }
  }

  watch(theme, refreshResolvedTheme)

  return {
    realm,
    preferredGlobalLocale,
    locale,
    htmlLang,
    isChinese,
    theme,
    planningDisplayMode,
    resolvedTheme,
    initialize,
    setRealm,
    setLocale,
    toggleLocale,
    setTheme,
    setPlanningDisplayMode,
  }
})
