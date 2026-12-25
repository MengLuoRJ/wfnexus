import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import enUS from '@/i18n/messages/en-US'
import zhCN from '@/i18n/messages/zh-CN'
import zhHans from '@/i18n/messages/zh-Hans'

const locales = {
  'zh-CN': zhCN,
  'en-US': enUS,
  'zh-Hans': zhHans,
} as const

function flattenMessages(
  value: unknown,
  prefix = '',
): Array<[string, string]> {
  if (typeof value === 'string') return [[prefix, value]]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flattenMessages(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('i18n messages', () => {
  it('compiles every message for all locales', () => {
    const params = new Proxy(
      {},
      { get: (_target, key) => (key === 'count' ? 1 : String(key)) },
    ) as Record<string, unknown>

    for (const [locale, messages] of Object.entries(locales)) {
      const i18n = createI18n({
        legacy: false,
        locale,
        fallbackLocale: 'en-US',
        messages: { [locale]: messages },
        missingWarn: false,
        fallbackWarn: false,
      })

      for (const [key, message] of flattenMessages(messages)) {
        expect(() => i18n.global.t(key, params), `${locale}:${key}: ${message}`).not.toThrow()
      }
    }
  })
})
