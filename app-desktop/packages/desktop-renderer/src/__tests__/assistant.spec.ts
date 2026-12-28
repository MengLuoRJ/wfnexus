import { describe, expect, it } from 'vitest'
import { buildRelicSpans, similarity, tokenizeForRelic } from '@/lib/assistant'

describe('OCR reward matching helpers', () => {
  it('separates Latin and CJK runs that OCR glued together', () => {
    expect(tokenizeForRelic('Nova Prime系统蓝图 Forma蓝图')).toEqual([
      'Nova',
      'Prime',
      '系统',
      '蓝图',
      'Forma',
      '蓝图',
    ])
    expect(tokenizeForRelic('Braton Prime 枪管 Ash Prime 机体')).toEqual([
      'Braton',
      'Prime',
      '枪管',
      'Ash',
      'Prime',
      '机体',
    ])
  })

  it('builds spans for each reward inside a merged OCR row', () => {
    const queries = buildRelicSpans(tokenizeForRelic('Nova Prime系统蓝图 Forma蓝图')).map(
      (span) => span.query,
    )
    expect(queries).toContain('Nova Prime 系统 蓝图')
    expect(queries).toContain('Forma 蓝图')
    const merged = buildRelicSpans(tokenizeForRelic('Braton Prime 枪管 Ash Prime 机体')).map(
      (span) => span.query,
    )
    expect(merged).toContain('Braton Prime 枪管')
    expect(merged).toContain('Ash Prime 机体')
  })

  it('does not treat a short substring as a matching item name', () => {
    expect(similarity('Forma 蓝图', 'Forma 蓝图')).toBeGreaterThan(0.95)
    expect(similarity('Forma 蓝图', 'Valence Formation')).toBeLessThan(0.5)
    expect(similarity('Nova Prime 系统 蓝图', 'Nova Prime 系统 蓝图')).toBe(1)
  })
})
