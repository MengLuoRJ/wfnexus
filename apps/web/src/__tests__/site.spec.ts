import { describe, expect, it } from 'vitest'
import { resolveFilingRecords } from '@/lib/site'

describe('filing records', () => {
  it('hides both records when env values are empty', () => {
    expect(resolveFilingRecords({})).toEqual({})
    expect(resolveFilingRecords({ VITE_ICP_NUMBER: '  ', VITE_PSB_NUMBER: '' })).toEqual({})
  })

  it('builds ICP and public security links from env values', () => {
    const records = resolveFilingRecords({
      VITE_ICP_NUMBER: ' 苏ICP备2026000000号-1 ',
      VITE_PSB_NUMBER: '苏公网安备32000002000000号',
    })

    expect(records.icp).toEqual({
      number: '苏ICP备2026000000号-1',
      href: 'https://beian.miit.gov.cn/',
    })
    expect(records.psb).toEqual({
      number: '苏公网安备32000002000000号',
      href: 'https://beian.mps.gov.cn/#/query/webSearch?code=32000002000000',
    })
  })

  it('falls back to the public security home page when no code is present', () => {
    expect(resolveFilingRecords({ VITE_PSB_NUMBER: '待补充' }).psb?.href).toBe(
      'https://beian.mps.gov.cn/',
    )
  })
})
