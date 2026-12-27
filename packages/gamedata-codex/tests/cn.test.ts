import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATA_DIR } from '../src/config.js'
import {
  cnCoverageStats,
  cnNameForEn,
  explicitCnName,
  applyCnTermReplacements,
} from '../src/localization/cn.js'

function readData<T>(relativePath: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, relativePath), 'utf8')) as T
}

describe('CN name matching table', () => {
  it('has expanded frames, quests, Prime and Incarnon explicit entries', () => {
    const stats = cnCoverageStats()
    expect(stats.entries).toBeGreaterThanOrEqual(1298)
    expect(stats.frameCn).toBeGreaterThanOrEqual(193)
    expect(stats.questCn).toBe(50)

    const items = readData<{ nameEn: string; nameZh: string }[]>('catalog/items.json')
    const resources = readData<{ nameEn: string }[]>('catalog/resources.json')
    const primes = items.filter((item) => / Prime$/i.test(item.nameEn))
    expect(primes.length).toBeGreaterThan(150)
    for (const prime of primes) {
      expect(explicitCnName(prime.nameEn, prime.nameZh), prime.nameEn).not.toBeNull()
    }
    const incarnon = resources.filter((resource) => / Incarnon Genesis$/i.test(resource.nameEn))
    expect(incarnon.length).toBe(45)
    for (const resource of incarnon) {
      expect(explicitCnName(resource.nameEn), resource.nameEn).not.toBeNull()
    }
  })

  it('prefers explicit rows over prefix/suffix rules and falls back to rules last', () => {
    expect(cnNameForEn('Caliban Prime', 'Caliban Prime')).toBe('圣装卡利班')
    expect(cnNameForEn('Quassus Prime', '威震武扇 Prime')).toBe('圣装威震战扇')
    expect(cnNameForEn('Ack & Brunt Incarnon Genesis', '认知 & 冲击灵化之源')).toBe(
      '认知&冲击灵化之源',
    )
    expect(cnNameForEn('Bonewidow', '骨骸寡妇')).toBe('骨骸寡妇')
    expect(cnNameForEn('Voidrig', '虚空锐将')).toBe('虚空锐将')
    expect(cnNameForEn('Brysko', 'Brysko')).toBe('幽都暗探')
    expect(cnNameForEn('Tau', 'Tau')).toBe('陶星系')
    expect(cnNameForEn('Sentient Vitalizer', 'Sentient 活化剂')).toBe('灵煞活化剂')
    expect(cnNameForEn('Fornax Alliance Ace Card', '熔城联盟 A 牌')).toBe('熔城联盟波陶 A 牌')
    expect(cnNameForEn('Sensate Claws', '感知利爪')).toBe('感知之爪')
    expect(cnNameForEn('A MAN OF FEW WORDS', '沉默寡言的男人')).toBe('沉默寡言的男人')
    // Rule fallback for a Prime item whose base is known but which is not in the explicit table.
    expect(cnNameForEn('Caliban Prime (Test)', 'Caliban Prime (Test)')).toBe(
      '圣装卡利班 (Test)',
    )
    expect(cnNameForEn('Unknown Future Thing', '未知未来物品')).toBe('未知未来物品')
  })

  it('applies CN relic era and faction term replacements', () => {
    expect(applyCnTermReplacements('古纪 A1 遗物')).toBe('丽斯 A1 遗物')
    expect(applyCnTermReplacements('前纪 A2 遗物')).toBe('美索 A2 遗物')
    expect(applyCnTermReplacements('中纪 A3 遗物')).toBe('尼奥 A3 遗物')
    expect(applyCnTermReplacements('后纪 A4 遗物')).toBe('亚希 A4 遗物')
    expect(cnNameForEn('Axi A1', '后纪 A1 遗物')).toBe('亚希 A1 遗物')
  })

  it('covers every current star-chart node with a CN name', () => {
    const levels = readData<Record<string, [number, number]>>('worldstate/node-levels.json')
    const nodeNames = JSON.parse(
      readFileSync(join(process.cwd(), 'overrides', 'worldstate', 'node-names.json'), 'utf8'),
    ) as { cnByKey: Record<string, string> }
    const missing = Object.keys(levels).filter((key) => !nodeNames.cnByKey[key])
    expect(missing).toEqual([])
  })
})
