import { createI18n } from 'vue-i18n'
import { readInitialLocale } from '@/lib/locale'
import enUS from './messages/en-US'
import zhCN from './messages/zh-CN'
import zhHans from './messages/zh-Hans'

export const i18n = createI18n({
  legacy: false,
  locale: readInitialLocale(),
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
    'zh-Hans': zhHans,
  },
})
