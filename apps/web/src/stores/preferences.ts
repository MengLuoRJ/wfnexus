import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { syncAppContext } from '@/lib/app-context'
import {
  effectiveLocaleFor,
  htmlLangFor,
  readStoredLocale,
  readStoredRealm,
  storeLocale,
  storeRealm,
  type AppLocale,
  type AppRealm,
  type GlobalLocale,
} from '@/lib/locale'
import { queryClient } from '@/lib/query'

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
  if (typeof localStorage === 'undefined') return 'both'
  try {
    const stored = localStorage.getItem(PLANNING_DISPLAY_MODE_KEY)
    return isPlanningDisplayMode(stored) ? stored : defaultPlanningDisplayMode()
  } catch {
    return defaultPlanningDisplayMode()
  }
}

function storePlanningDisplayMode(value: PlanningDisplayMode) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(PLANNING_DISPLAY_MODE_KEY, value)
  } catch {
    // Storage may be unavailable; keep the in-memory preference.
  }
}

export const usePreferencesStore = defineStore('preferences', () => {
  const realm = ref<AppRealm>(readStoredRealm())
  const preferredGlobalLocale = ref<GlobalLocale>(readStoredLocale())
  const locale = computed<AppLocale>(() =>
    effectiveLocaleFor(realm.value, preferredGlobalLocale.value),
  )
  const htmlLang = computed(() => htmlLangFor(locale.value))
  const planningDisplayMode = ref<PlanningDisplayMode>(readPlanningDisplayMode())

  syncAppContext(realm.value, preferredGlobalLocale.value)

  function setRealm(value: AppRealm) {
    if (value !== 'global' && value !== 'cn') return
    if (realm.value === value) return
    realm.value = value
    storeRealm(value)
    syncAppContext(realm.value, preferredGlobalLocale.value)
  }

  function setLocale(value: GlobalLocale) {
    if (realm.value === 'cn') return
    preferredGlobalLocale.value = value
    storeLocale(value)
    syncAppContext(realm.value, value)
  }

  function toggleLocale() {
    if (realm.value === 'cn') return
    setLocale(preferredGlobalLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
  }

  function setPlanningDisplayMode(value: PlanningDisplayMode) {
    if (!isPlanningDisplayMode(value)) return
    planningDisplayMode.value = value
  }

  watch(htmlLang, (value) => {
    document.documentElement.lang = value
  })

  watch(realm, () => {
    void queryClient.invalidateQueries()
  })

  watch(planningDisplayMode, (value) => {
    storePlanningDisplayMode(value)
  })

  return {
    realm,
    locale,
    htmlLang,
    planningDisplayMode,
    setRealm,
    setLocale,
    toggleLocale,
    setPlanningDisplayMode,
  }
})
