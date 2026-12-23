import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { readStoredLocale, storeLocale, type AppLocale } from '@/lib/locale'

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
  const locale = ref<AppLocale>(readStoredLocale())
  const planningDisplayMode = ref<PlanningDisplayMode>(readPlanningDisplayMode())

  function setLocale(value: AppLocale) {
    locale.value = value
  }

  function toggleLocale() {
    locale.value = locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'
  }

  function setPlanningDisplayMode(value: PlanningDisplayMode) {
    if (!isPlanningDisplayMode(value)) return
    planningDisplayMode.value = value
  }

  watch(locale, (value) => {
    storeLocale(value)
    document.documentElement.lang = value
  })

  watch(planningDisplayMode, (value) => {
    storePlanningDisplayMode(value)
  })

  return {
    locale,
    planningDisplayMode,
    setLocale,
    toggleLocale,
    setPlanningDisplayMode,
  }
})
