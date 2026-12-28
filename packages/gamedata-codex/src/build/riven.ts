import { join } from 'node:path'
import { OVERRIDES_DIR, WFCD_ITEMS_VERSION } from '../config.js'
import type { CatalogItem, CatalogSnapshot, RivenShape, RivenSnapshot, RivenStat, RivenWeapon, SourceRef } from '../types.js'
import { readJsonFile } from '../util/fs.js'
import { sha1Hex } from '../util/hash.js'
import { cnNameForEn } from '../localization/cn.js'
import { buildRivenLoadout, buildWeaponBaseStats, RIVEN_SCORE_RULES } from './riven-scoring.js'

export const RIVEN_RULES_VERSION = 'riven@u45-2026-12-27'
export const RIVEN_DISPOSITION = 1.2
export const RIVEN_MAX_RANK = 8

const CLASSES = ['rifle', 'shotgun', 'pistol', 'archgun', 'melee']

type ClassKey = 'rifle' | 'shotgun' | 'pistol' | 'archgun' | 'melee'
type Row5 = [number | null, number | null, number | null, number | null, number | null]

const SHAPES: RivenShape[] = [
  { key: '++', positives: 2, negatives: 0, bonus: 0.99, malus: null },
  { key: '++-', positives: 2, negatives: 1, bonus: 1.2375, malus: -0.495 },
  { key: '+++', positives: 3, negatives: 0, bonus: 0.75, malus: null },
  { key: '+++-', positives: 3, negatives: 1, bonus: 0.9375, malus: -0.75 },
]

const _ = null

function perClass(row: Row5): Record<string, number> {
  const b: Record<string, number> = {}
  CLASSES.forEach((cls, index) => {
    const value = row[index]
    if (value !== null && value !== undefined) b[cls] = value
  })
  return b
}

const ALL5 = (x: number): Row5 => [x, x, x, x, x]
const ELEMENT: Row5 = [0.01, 0.01, 0.01, 0.0133, 0.01]
const IPS_U45_VALUES: Row5 = [0.02, 0.02, 0.02, 0.015, 0.02]

const SECTION_BASE_ELEMENTS = new Set(['cold', 'electricity', 'heat', 'toxin'])
const SECTION_DAMAGE = new Set(['damage', ...SECTION_BASE_ELEMENTS, 'impact', 'puncture', 'slash'])
const SECTION_FACTION = new Set(['corpus', 'grineer', 'infested'])

function sectionOf(
  id: string,
  spliced: boolean,
  unit: string,
  from?: string[][],
): string {
  if (!spliced) {
    if (SECTION_DAMAGE.has(id)) return 'damage'
    if (SECTION_FACTION.has(id)) return 'faction'
    return 'other'
  }
  if (unit === 'mult') return 'splicedFaction'
  if (from?.[0]?.every((parent) => SECTION_BASE_ELEMENTS.has(parent))) return 'splicedElement'
  return 'spliced'
}

type StatExtra = { pre45Row?: Row5; meleeNameEn?: string; meleeNameZh?: string; meleePolarity?: string }

function stat(
  id: string,
  nameEn: string,
  nameZh: string,
  prefix: string | null,
  suffix: string | null,
  row: Row5,
  unit: string,
  polarity: string,
  extra: StatExtra = {},
): Record<string, any> {
  const { pre45Row, ...rest } = extra
  const entry: Record<string, any> = {
    id,
    nameEn,
    nameZh,
    prefix,
    suffix,
    b: perClass(row),
    unit,
    polarity,
    spliced: false,
    ...rest,
  }
  if (pre45Row) entry.pre45 = perClass(pre45Row)
  return entry
}

function ips(
  id: string,
  nameEn: string,
  nameZh: string,
  prefix: string | null,
  suffix: string | null,
  row: Row5,
): Record<string, any> {
  return stat(id, nameEn, nameZh, prefix, suffix, IPS_U45_VALUES, 'pct', 'both', { pre45Row: row })
}

const ORDINARY = [
  stat('damage', 'Damage', '伤害', 'Visi', 'Ata', [0.0183333, 0.0183, 0.0244, 0.0111, 0.0183], 'pct', 'both', {
    meleeNameEn: 'Melee Damage',
    meleeNameZh: '近战伤害',
    meleePolarity: 'posOnly',
  }),
  stat('cold', 'Cold', '冰冻', 'Geli', 'Do', ELEMENT, 'pct', 'posOnly'),
  stat('electricity', 'Electricity', '电击', 'Vexi', 'Tio', ELEMENT, 'pct', 'posOnly'),
  stat('heat', 'Heat', '火焰', 'Igni', 'Pha', ELEMENT, 'pct', 'posOnly'),
  stat('toxin', 'Toxin', '毒素', 'Toxi', 'Tox', ELEMENT, 'pct', 'posOnly'),
  ips('impact', 'Impact', '冲击', 'Magna', 'Ton', [0.013333, 0.013333, 0.013333, 0.01, 0.0133]),
  ips('puncture', 'Puncture', '穿刺', 'Insi', 'Cak', [0.01333, 0.01333, 0.01333, 0.01, 0.0133]),
  ips('slash', 'Slash', '切割', 'Sci', 'Sus', [0.013333, 0.013333, 0.013333, 0.01, 0.0133]),
  stat('corpus', 'Damage to Corpus', '对科普斯伤害', 'Manti', 'Tron', ALL5(0.005), 'mult', 'both'),
  stat('grineer', 'Damage to Grineer', '对克隆尼伤害', 'Argi', 'Con', ALL5(0.005), 'mult', 'both'),
  stat('infested', 'Damage to Infested', '对感染体伤害', 'Pura', 'Ada', ALL5(0.005), 'mult', 'both'),
  stat('additionalCombo', 'Additional Combo Count Chance', '额外连击计数几率', 'Laci', 'Nus', [_, _, _, _, 0.00653], 'pct', 'posOnly'),
  stat('ammoMax', 'Ammo Maximum', '弹药上限', 'Ampi', 'Bin', [0.00555, 0.01, 0.01, 0.0111, _], 'pct', 'both'),
  stat('chanceToGainCombo', 'Chance to Gain Combo Count', '获得连击计数几率', null, null, [_, _, _, _, -0.01165], 'pctNeg', 'negOnly'),
  stat('comboDuration', 'Combo Duration', '连击持续时间', 'Tempi', 'Nem', [_, _, _, _, 0.09], 'sec', 'both'),
  stat('critChance', 'Critical Chance', '暴击几率', 'Crita', 'Cron', [0.016666, 0.01, 0.016666, 0.0111, 0.02], 'pct', 'both'),
  stat('slideCrit', 'Critical Chance for Slide Attack', '滑行攻击暴击几率', 'Pleci', 'Nent', [_, _, _, _, 0.013334], 'pct', 'both'),
  stat('critDamage', 'Critical Damage', '暴击伤害', 'Acri', 'Tis', [0.013333, 0.01, 0.01, 0.0089, 0.01], 'pct', 'both'),
  stat('finisher', 'Finisher Damage', '处决伤害', 'Exi', 'Cta', [_, _, _, _, 0.0133], 'pct', 'both'),
  stat('fireRate', 'Fire Rate', '射速', 'Croni', 'Dra', [0.00667, 0.01, 0.0083, 0.00667, 0.0061], 'pct', 'both', {
    meleeNameEn: 'Attack Speed',
    meleeNameZh: '攻击速度',
  }),
  stat('heavyEfficiency', 'Heavy Attack Efficiency', '重击效率', 'Forti', 'Us', [_, _, _, _, 0.00816], 'pct', 'both'),
  stat('initialCombo', 'Initial Combo', '初始连击', 'Para', 'Um', [_, _, _, _, 0.27224], 'flat', 'posOnly'),
  stat('magazine', 'Magazine Capacity', '弹匣容量', 'Arma', 'Tin', [0.005555, 0.005555, 0.005555, 0.0067, _], 'pct', 'both'),
  stat('multishot', 'Multishot', '多重射击', 'Sati', 'Can', [0.01, 0.0133, 0.0133, 0.0067, _], 'pct', 'both'),
  stat('projectileSpeed', 'Projectile Speed', '弹道速度', 'Conci', 'Nak', [0.01, 0.01, 0.01, _, _], 'pct', 'both'),
  stat('punchThrough', 'Punch Through', '穿透', 'Lexi', 'Nok', [0.03, 0.03, 0.03, 0.03, _], 'm', 'posOnly'),
  stat('range', 'Range', '攻击范围', 'Locti', 'Tor', [_, _, _, _, 0.02158], 'm', 'both'),
  stat('reloadSpeed', 'Reload Speed', '装填速度', 'Feva', 'Tak', [0.005555, 0.005555, 0.005555, 0.0111, _], 'pct', 'both'),
  stat('statusChance', 'Status Chance', '触发几率', 'Hexa', 'Dex', [0.01, 0.01, 0.01, 0.0067, 0.01], 'pct', 'both'),
  stat('statusDuration', 'Status Duration', '触发持续时间', 'Deci', 'Des', ALL5(0.01111), 'pct', 'both'),
  stat('recoil', 'Weapon Recoil', '武器后坐力', 'Zeti', 'Mag', [-0.01, -0.01, -0.01, -0.01, _], 'pct', 'both'),
  stat('zoom', 'Zoom', '变焦', 'Hera', 'Lis', [0.006666, 0.004666, 0.0089, 0.006666, _], 'pct', 'both'),
]

const MELEE_ONLY = (x: number): Row5 => [_, _, _, _, x]
const RANGED = (x: number): Row5 => [x, x, x, x, _]

function spliced(
  id: string,
  nameEn: string,
  nameZh: string,
  prefix: string,
  suffix: string,
  row: Row5,
  unit: string,
  from: string[][],
): Record<string, any> {
  return {
    ...stat(id, nameEn, nameZh, prefix, suffix, row, unit, 'posOnly'),
    spliced: true,
    from,
  }
}

const SPLICED = [
  spliced('ammoEfficiency', 'Ammo Efficiency', '弹药效率', 'Parci', 'Pia', RANGED(-0.005), 'pctNeg', [['magazine', 'reloadSpeed'], ['recoil', 'ammoMax']]),
  spliced('heavyWindup', 'Heavy Attack Wind Up Speed', '重击蓄力速度', 'Veri', 'Lus', MELEE_ONLY(0.0133), 'pct', [['heavyEfficiency', 'comboDuration']]),
  spliced('meleeDamageOnHeavy', 'Melee Damage On Heavy Attack', '重击近战伤害', 'Robi', 'Ndo', MELEE_ONLY(0.0133), 'pct', [['heavyEfficiency', 'additionalCombo']]),
  spliced('parryAngle', 'Parry Angle', '招架角度', 'Laci', 'So', MELEE_ONLY(0.009), 'pct', [['fireRate', 'range']]),
  spliced('reloadWhileHolstered', 'Reload While Holstered', '收起时装填', 'Auxi', 'Rro', [0.01, 0.01, 0.01, _, _], 'pct', [['ammoMax', 'reloadSpeed'], ['ammoMax', 'magazine']]),
  spliced('slamDamage', 'Slam Attack Damage', '震地攻击伤害', 'Proci', 'Lam', MELEE_ONLY(0.0133), 'pct', [['damage', 'fireRate']]),
  spliced('statusDamage', 'Status Damage', '触发伤害', 'Plaga', 'Mna', ALL5(0.01), 'pct', [['damage', 'statusChance']]),
  spliced('weakpointDamage', 'Weakpoint Damage', '弱点伤害', 'Eni', 'Vo', RANGED(0.025), 'pct', [['damage', 'zoom'], ['damage', 'multishot']]),
  spliced('weakpointCrit', 'Weakpoint Critical Chance', '弱点暴击几率', 'Exiti', 'Eus', RANGED(0.0275), 'pct', [['critChance', 'zoom'], ['critChance', 'multishot']]),
  spliced('blast', 'Blast', '爆炸', 'Fraga', 'Tus', ALL5(0.01), 'pct', [['heat', 'cold']]),
  spliced('corrosive', 'Corrosive', '腐蚀', 'Cori', 'Or', ALL5(0.01), 'pct', [['toxin', 'electricity']]),
  spliced('gas', 'Gas', '毒气', 'Cali', 'Fel', ALL5(0.01), 'pct', [['toxin', 'heat']]),
  spliced('magnetic', 'Magnetic', '磁力', 'Magni', 'Bra', ALL5(0.01), 'pct', [['electricity', 'cold']]),
  spliced('radiation', 'Radiation', '辐射', 'Radi', 'Lo', ALL5(0.01), 'pct', [['heat', 'electricity']]),
  spliced('viral', 'Viral', '病毒', 'Cari', 'Sco', ALL5(0.01), 'pct', [['toxin', 'cold']]),
  spliced('orokin', 'Damage to Orokin', '对奥罗金伤害', 'Effi', 'Tas', ALL5(0.005), 'mult', [['grineer', 'corpus']]),
  spliced('scaldra', 'Damage to Scaldra', '对斯卡德拉伤害', 'Exsi', 'Llo', ALL5(0.005), 'mult', [['infested', 'grineer']]),
  spliced('techrot', 'Damage to Techrot', '对科技感染体伤害', 'Muti', 'Gia', ALL5(0.005), 'mult', [['corpus', 'infested']]),
]

const STATS = [...ORDINARY, ...SPLICED].map((entry) => ({
  ...entry,
  section: sectionOf(String(entry.id), Boolean(entry.spliced), String(entry.unit), entry.from),
})) as RivenStat[]

const SYNTHETIC: Record<string, { nameEn: string; nameZh: string; category: string; catalogName?: string }> = {
  'Catchmoon (Kitgun)': { nameEn: 'Catchmoon (Kitgun)', nameZh: '捕月（组合枪）', category: 'secondary' },
  'Gaze (Kitgun)': { nameEn: 'Gaze (Kitgun)', nameZh: '凝视（组合枪）', category: 'secondary' },
  'Rattleguts (Kitgun)': { nameEn: 'Rattleguts (Kitgun)', nameZh: '响腹（组合枪）', category: 'secondary' },
  'Tombfinger (Kitgun)': { nameEn: 'Tombfinger (Kitgun)', nameZh: '墓指（组合枪）', category: 'secondary' },
  'Sporelacer (Kitgun)': { nameEn: 'Sporelacer (Kitgun)', nameZh: '孢裂（组合枪）', category: 'secondary' },
  'Vermisplicer (Kitgun)': { nameEn: 'Vermisplicer (Kitgun)', nameZh: '虫置（组合枪）', category: 'secondary' },
  'Vinquibus (melee)': {
    nameEn: 'Vinquibus (Melee)',
    nameZh: '制胜者（近战）',
    category: 'melee',
    catalogName: 'Vinquibus',
  },
}

const ROBOTIC_COMPANION_WEAPONS = new Set([
  'Akaten',
  'Artax',
  'Batoten',
  'Burst Laser',
  'Cryotra',
  'Deconstructor',
  'Deth Machine Rifle',
  'Helstrum',
  'Lacerten',
  'Laser Rifle',
  'Multron',
  'Stinger',
  'Sweeper',
  'Tazicor',
  'Verglas',
  'Vulcax',
  'Vulklok',
])

interface RivenSeed {
  source?: string
  weapons: { name: string; class: string; isBow: boolean; ips: string }[]
}

function catalogCategoryFor(item: CatalogItem): string {
  if (item.category === 'companions') return 'companion'
  return item.category
}

function normalizeSeedName(name: string): string {
  return name.trim().toLowerCase().replace(/ \(zaw\)$/, '')
}

function syntheticId(name: string): string {
  return `riven-${sha1Hex(name, 8)}`
}

export interface RivenBuildResult {
  snapshot: RivenSnapshot
  sources: SourceRef[]
  stats: {
    weapons: number
    stats: number
    classes: number
    shapes: number
    rulesVersion: string
  }
  warnings: string[]
}

export async function buildRivenSnapshot(options: {
  catalog: CatalogSnapshot
  dataVersion: string
  generatedAt: string
}): Promise<RivenBuildResult> {
  const warnings: string[] = []
  const seed = await readJsonFile<RivenSeed>(join(OVERRIDES_DIR, 'riven', 'riven-weapons.json'))
  if (!Array.isArray(seed.weapons)) throw new Error('Unexpected riven weapons seed payload')
  const catalogWeapons = new Map<string, CatalogItem[]>()
  for (const item of options.catalog.items) {
    if (!['primary', 'secondary', 'melee', 'archwing', 'companions'].includes(item.category)) continue
    const key = item.nameEn.trim().toLowerCase()
    const list = catalogWeapons.get(key) ?? []
    list.push(item)
    catalogWeapons.set(key, list)
  }

  const weapons: RivenWeapon[] = []
  const seen = new Set<string>()
  for (const entry of seed.weapons) {
    const synthetic = SYNTHETIC[entry.name]
    if (synthetic) {
      const lookupName = synthetic.catalogName ?? synthetic.nameEn
      const candidates = catalogWeapons.get(lookupName.toLowerCase()) ?? []
      const item = candidates.find((candidate) => !candidate.uniqueName.includes('PvPVariant')) ?? candidates[0]
      const baseStats = buildWeaponBaseStats(item, synthetic.category)
      weapons.push({
        id: syntheticId(entry.name),
        uniqueName: null,
        nameEn: synthetic.nameEn,
        nameZh: synthetic.nameZh,
        nameCn: cnNameForEn(synthetic.nameEn, synthetic.nameZh) ?? synthetic.nameZh,
        category: synthetic.category,
        rivenClass: entry.class,
        isBow: entry.isBow,
        ips: entry.ips,
        imageName: item?.imageName ?? null,
        imageUrl: item?.imageUrl ?? null,
        baseStats,
        scoreSupported: Boolean(baseStats),
        scoreUnsupportedReason: baseStats ? null : 'no-base-stats',
      })
      continue
    }
    const candidates = catalogWeapons.get(normalizeSeedName(entry.name))
    if (!candidates || candidates.length === 0) {
      throw new Error(`Riven weapon seed entry has no catalog match: ${entry.name}`)
    }
    const item = candidates.find((candidate) => !candidate.uniqueName.includes('PvPVariant')) ?? candidates[0]!
    const key = item.nameEn.toLowerCase()
    if (seen.has(key)) throw new Error(`Duplicate riven weapon: ${entry.name}`)
    seen.add(key)
    const category = catalogCategoryFor(item)
    if (
      item.category === 'companions' &&
      !ROBOTIC_COMPANION_WEAPONS.has(item.nameEn.replace(/ (Prime|Prisma)$/, '').replace(/^(Prime|Prisma) /, ''))
    ) {
      throw new Error(`Companion entry is not a robotic weapon: ${item.nameEn}`)
    }
    if (category === 'archwing' && item.type === 'Arch-Melee') {
      throw new Error(`Arch-Melee cannot take rivens: ${item.nameEn}`)
    }
    if (item.nameEn === 'Sirocco') throw new Error('Sirocco cannot take rivens')
    const baseStats = buildWeaponBaseStats(item)
    weapons.push({
      id: item.id,
      uniqueName: item.uniqueName,
      nameEn: item.nameEn,
      nameZh: item.nameZh || item.nameEn,
      nameCn: cnNameForEn(item.nameEn, item.nameZh || item.nameEn) ?? item.nameZh ?? item.nameEn,
      category,
      rivenClass: entry.class,
      isBow: entry.isBow,
      ips: entry.ips,
      imageName: item.imageName ?? null,
      imageUrl: item.imageUrl ?? null,
      baseStats,
      scoreSupported: Boolean(baseStats),
      scoreUnsupportedReason: baseStats ? null : 'no-base-stats',
    })
  }
  weapons.sort((a, b) => a.nameEn.localeCompare(b.nameEn))
  if (weapons.length !== seed.weapons.length) {
    throw new Error(`Expected ${seed.weapons.length} riven weapons, built ${weapons.length}`)
  }

  const sources: SourceRef[] = [
    { id: 'overrides-riven-rules', version: RIVEN_RULES_VERSION },
    {
      id: 'overrides-riven-seed',
      version: seed.source ?? 'riven-weapons seed',
    },
    { id: 'catalog', version: options.dataVersion },
    { id: 'wfcd-items', version: WFCD_ITEMS_VERSION },
  ]
  const snapshot: RivenSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    imageBaseUrl: '',
    rulesVersion: RIVEN_RULES_VERSION,
    disposition: RIVEN_DISPOSITION,
    maxRank: RIVEN_MAX_RANK,
    classes: CLASSES,
    shapes: SHAPES,
    stats: STATS,
    weapons,
    loadout: buildRivenLoadout(options.catalog),
    rules: RIVEN_SCORE_RULES,
  }
  return {
    snapshot,
    sources,
    stats: {
      weapons: weapons.length,
      stats: STATS.length,
      classes: CLASSES.length,
      shapes: SHAPES.length,
      rulesVersion: RIVEN_RULES_VERSION,
    },
    warnings,
  }
}
