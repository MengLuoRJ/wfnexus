import { createI18n } from 'vue-i18n'
import { readInitialLocale } from '@/lib/locale'
import enUS from './messages/en-US'
import zhCN from './messages/zh-CN'

export const i18n = createI18n({
  legacy: false,
  locale: readInitialLocale(),
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})
