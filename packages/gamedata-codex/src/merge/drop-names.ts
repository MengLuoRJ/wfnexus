const RELIC_ERA_ZH: Record<string, string> = {
  Lith: '古纪',
  Meso: '前纪',
  Neo: '中纪',
  Axi: '后纪',
  Requiem: '安魂',
  Vanguard: '先锋',
}

const REFINEMENT_ZH: Record<string, string> = {
  Intact: '完好',
  Exceptional: '卓越',
  Flawless: '无瑕',
  Radiant: '光辉',
}

const BASE_REWARD_ZH: Record<string, string> = {
  Kuva: '赤毒',
  Neurodes: '神经元',
  'Nitain Extract': '尼尔泰因提取物',
  'Legendary Core': '传说核心',
  Forma: 'Forma',
  'Omni Forma': '全能 Forma',
  'Forma Bundle': 'Forma 组合包',
  'Exilus Warframe Adapter': 'Exilus 战甲适配器',
  'Exilus Weapon Adapter': 'Exilus 武器适配器',
  'Primary Arcane Adapter': '主武器赋能连接器',
  'Secondary Arcane Adapter': '副武器赋能连接器',
  'Eidolon Lens': '夜灵晶体',
  'Lua Lens': '月球晶体',
  'Affinity Booster': '经验加成器',
  'Resource Drop Chance Booster': '资源掉落几率加成器',
  'Mod Drop Chance Booster': 'Mod 掉落几率加成器',
  'Resource Booster': '资源加成器',
  'Credit Booster': '星币加成器',
  'Veiled Riven Cipher': '未揭秘裂罅密码',
  'Ayatan Anasa Sculpture': 'Ayatan 阿纳萨雕像',
}

/**
 * Rule-based Chinese localization for common drop reward names that have no
 * catalog entity (currencies, caches, relics, boosters, adapters, ...).
 * Returns null when no rule applies.
 */
export function localizeUnlinkedDropNameZh(raw: string): string | null {
  const en = raw.trim()
  if (!en) return null
  if (BASE_REWARD_ZH[en]) return BASE_REWARD_ZH[en]!

  const creditsCache = /^(\d+)X ([\d,]+) Credits Cache$/.exec(en)
  if (creditsCache) return `${creditsCache[1]} × ${creditsCache[2]} 星币缓存`
  const creditCache = /^([\d,]+) Credits Cache$/.exec(en)
  if (creditCache) return `${creditCache[1]} 星币缓存`
  const credits = /^([\d,]+) Credits$/.exec(en)
  if (credits) return `${credits[1]} 星币`

  const endo = /^([\d,]+) Endo$/.exec(en)
  if (endo) return `${endo[1]} 内融核心`

  const höllars = /^([\d,]+) Höllars Cache$/.exec(en)
  if (höllars) return `${höllars[1]} 霍拉币缓存`

  const relic = /^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+)?)\s+Relic(?:\s*\((\w+)\))?$/.exec(en)
  if (relic) {
    const era = RELIC_ERA_ZH[relic[1]!]
    const refinement = relic[3] ? REFINEMENT_ZH[relic[3]] : undefined
    if (era && (!relic[3] || refinement)) {
      return `${era} ${relic[2]} 遗物${refinement ? `（${refinement}）` : ''}`
    }
  }

  const threeDay = /^3 Day (.+)$/.exec(en)
  if (threeDay) {
    const base = localizeUnlinkedDropNameZh(threeDay[1]!)
    if (base) return `3 天 ${base}`
  }

  const blueprint = /^(.+) Blueprint$/.exec(en)
  if (blueprint) {
    const base = localizeUnlinkedDropNameZh(blueprint[1]!)
    if (base) return `${base} 蓝图`
    if (BASE_REWARD_ZH[blueprint[1]!]) return `${BASE_REWARD_ZH[blueprint[1]!]} 蓝图`
  }

  const quantity = /^(\d+)X (.+)$/.exec(en)
  if (quantity) {
    const base = localizeUnlinkedDropNameZh(quantity[2]!)
    if (base) return `${quantity[1]} × ${base}`
  }
  return null
}
