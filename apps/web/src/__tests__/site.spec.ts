import { describe, expect, it } from 'vitest'
import { resolveFilingRecords } from '@/lib/site'

describe('filing records', () => {
  it('shows the default ICP record and hides PSB when env values are empty', () => {
    expect(resolveFilingRecords({})).toEqual({
      icp: {
        number: '蜀ICP备17022112号-6',
        href: 'https://beian.miit.gov.cn/',
      },
    })
    expect(resolveFilingRecords({ VITE_ICP_NUMBER: '  ', VITE_PSB_NUMBER: '' })).toEqual({
      icp: {
        number: '蜀ICP备17022112号-6',
        href: 'https://beian.miit.gov.cn/',
      },
    })
  })

  it('allows overriding ICP and builds the public security link', () => {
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
