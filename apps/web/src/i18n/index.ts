import { createI18n } from 'vue-i18n'
import { readStoredLocale } from '@/lib/locale'
import enUS from './messages/en-US'
import zhCN from './messages/zh-CN'

export const i18n = createI18n({
  legacy: false,
  locale: readStoredLocale(),
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})
