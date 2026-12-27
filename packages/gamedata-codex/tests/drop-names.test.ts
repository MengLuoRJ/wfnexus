import { describe, expect, it } from 'vitest'
import { localizeUnlinkedDropNameZh } from '../src/merge/drop-names.js'

describe('unlinked drop name localization', () => {
  it('localizes common currencies, relics and boosters', () => {
    expect(localizeUnlinkedDropNameZh('2,000 Credits Cache')).toBe('2,000 星币缓存')
    expect(localizeUnlinkedDropNameZh('100 Endo')).toBe('100 内融核心')
    expect(localizeUnlinkedDropNameZh('2X 10,000 Credits Cache')).toBe('2 × 10,000 星币缓存')
    expect(localizeUnlinkedDropNameZh('Lith P10 Relic')).toBe('古纪 P10 遗物')
    expect(localizeUnlinkedDropNameZh('Lith P10 Relic (Radiant)')).toBe('古纪 P10 遗物（光辉）')
    expect(localizeUnlinkedDropNameZh('Forma Blueprint')).toBe('Forma 蓝图')
    expect(localizeUnlinkedDropNameZh('2X Forma Blueprint')).toBe('2 × Forma 蓝图')
    expect(localizeUnlinkedDropNameZh('3 Day Affinity Booster')).toBe('3 天 经验加成器')
    expect(localizeUnlinkedDropNameZh('10,000 Höllars Cache')).toBe('10,000 霍拉币缓存')
    expect(localizeUnlinkedDropNameZh('Ayatan Anasa Sculpture')).toBe('Ayatan 阿纳萨雕像')
  })

  it('returns null for unknown names', () => {
    expect(localizeUnlinkedDropNameZh('Some Unknown Reward')).toBeNull()
    expect(localizeUnlinkedDropNameZh('')).toBeNull()
  })
})
