import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { readStoredLocale, storeLocale, type AppLocale } from '@/lib/locale'

export const usePreferencesStore = defineStore('preferences', () => {
  const locale = ref<AppLocale>(readStoredLocale())

  function setLocale(value: AppLocale) {
    locale.value = value
  }

  function toggleLocale() {
    locale.value = locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'
  }

  watch(locale, (value) => {
    storeLocale(value)
    document.documentElement.lang = value
  })

  return { locale, setLocale, toggleLocale }
})
