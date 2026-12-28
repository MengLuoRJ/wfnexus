import { describe, expect, it } from 'vitest'
import zhCN from '@/i18n/messages/zh-CN'
import enUS from '@/i18n/messages/en-US'

function flatten(
  value: unknown,
  prefix = '',
  output: Record<string, string> = {},
): Record<string, string> {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output)
    }
  } else if (typeof value === 'string') {
    output[prefix] = value
  }
  return output
}

describe('renderer translations', () => {
  const zh = flatten(zhCN)
  const en = flatten(enUS)

  it('keeps the Chinese and English key sets identical', () => {
    expect(Object.keys(en).filter((key) => !(key in zh))).toEqual([])
    expect(Object.keys(zh).filter((key) => !(key in en))).toEqual([])
  })

  it('does not contain Vue-style mustache placeholders or unescaped literal braces', () => {
    for (const [key, value] of [...Object.entries(zh), ...Object.entries(en)]) {
      expect(value).not.toMatch(/\{\{[^}]+\}\}/)
      expect(value).not.toContain('{}')
      void key
    }
  })

  it('keeps the navigation and assistant copy available in both languages', () => {
    expect(zh['nav.home']).toBeTruthy()
    expect(en['nav.home']).toBeTruthy()
    expect(zh['assistant.hotkeyTitle']).toBeTruthy()
    expect(en['assistant.hotkeyTitle']).toBeTruthy()
  })
})
