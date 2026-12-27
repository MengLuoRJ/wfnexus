import { join } from 'node:path'
import { OVERRIDES_DIR, RAW_EXPORT_VERSION, SCHEMA_VERSION } from '../config.js'
import { loadRawExport } from '../sources/load.js'
import type {
  CatalogItem,
  CatalogSnapshot,
  InvigorationBuff,
  InvigorationPoolEntry,
  InvigorationSnapshot,
} from '../types.js'
import { readJsonFile } from '../util/fs.js'
import { sha256Hex } from '../util/hash.js'

type RawSuit = {
  name?: string
  parentName?: string
  productCategory?: string
}

const EXCLUDED_PARENT = '/Lotus/Powersuits/Excalibur/DarkExcalibur'

const NO_ENERGY_BASE_SUITS = new Set([
  '/Lotus/Powersuits/IronFrame/IronFrameBaseSuit',
  '/Lotus/Powersuits/Alchemist/AlchemistBaseSuit',
])

const OFFENSIVE_PREFIX = '/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigoration'
const UTILITY_PREFIX = '/Lotus/Upgrades/Invigorations/Utility/UtilityInvigoration'

export const INVIGORATION_BUFFS: InvigorationBuff[] = [
  { uniqueName: `${OFFENSIVE_PREFIX}PowerStrength`, kind: 'offensive', effectEn: '+200% Ability Strength', effectZh: '技能强度 +200%' },
  { uniqueName: `${OFFENSIVE_PREFIX}PowerRange`, kind: 'offensive', effectEn: '+100% Ability Range', effectZh: '技能范围 +100%' },
  { uniqueName: `${OFFENSIVE_PREFIX}PowerDuration`, kind: 'offensive', effectEn: '+100% Ability Duration', effectZh: '技能持续时间 +100%' },
  { uniqueName: `${OFFENSIVE_PREFIX}MeleeDamage`, kind: 'offensive', effectEn: '+250% Melee Damage', effectZh: '近战伤害 +250%' },
  { uniqueName: `${OFFENSIVE_PREFIX}PrimaryDamage`, kind: 'offensive', effectEn: '+250% Primary Damage', effectZh: '主武器伤害 +250%' },
  { uniqueName: `${OFFENSIVE_PREFIX}SecondaryDamage`, kind: 'offensive', effectEn: '+250% Secondary Damage', effectZh: '副武器伤害 +250%' },
  { uniqueName: `${OFFENSIVE_PREFIX}PrimaryCritChance`, kind: 'offensive', effectEn: '+200% Primary Critical Chance', effectZh: '主武器暴击几率 +200%' },
  { uniqueName: `${OFFENSIVE_PREFIX}SecondaryCritChance`, kind: 'offensive', effectEn: '+200% Secondary Critical Chance', effectZh: '副武器暴击几率 +200%' },
  { uniqueName: `${OFFENSIVE_PREFIX}MeleeCritChance`, kind: 'offensive', effectEn: '+200% Melee Critical Chance', effectZh: '近战暴击几率 +200%' },
  { uniqueName: `${UTILITY_PREFIX}PowerEfficiency`, kind: 'utility', effectEn: '+75% Ability Efficiency', effectZh: '技能效率 +75%' },
  { uniqueName: `${UTILITY_PREFIX}MovementSpeed`, kind: 'utility', effectEn: '+75% Sprint Speed', effectZh: '冲刺速度 +75%' },
  { uniqueName: `${UTILITY_PREFIX}ParkourSpeed`, kind: 'utility', effectEn: '+75% Parkour Velocity', effectZh: '跑酷速度 +75%' },
  { uniqueName: `${UTILITY_PREFIX}Health`, kind: 'utility', effectEn: '+1000 Health', effectZh: '生命值 +1000' },
  { uniqueName: `${UTILITY_PREFIX}Energy`, kind: 'utility', effectEn: '+200% Energy Max', effectZh: '最大能量 +200%', energyBased: true },
  { uniqueName: `${UTILITY_PREFIX}StatusResistance`, kind: 'utility', effectEn: 'Status Immunity', effectZh: '免疫异常状态' },
  { uniqueName: `${UTILITY_PREFIX}ReloadSpeed`, kind: 'utility', effectEn: '+75% Reload Speed', effectZh: '装填速度 +75%' },
  { uniqueName: `${UTILITY_PREFIX}HealthRegen`, kind: 'utility', effectEn: '+25 Health Regen/s', effectZh: '每秒生命回复 +25' },
  { uniqueName: `${UTILITY_PREFIX}Armor`, kind: 'utility', effectEn: '+1000 Armor', effectZh: '护甲 +1000' },
  { uniqueName: `${UTILITY_PREFIX}Jumps`, kind: 'utility', effectEn: '5 Jump Resets', effectZh: '跳跃重置 5 次' },
  { uniqueName: `${UTILITY_PREFIX}EnergyRegen`, kind: 'utility', effectEn: '+2 Energy Regen', effectZh: '能量回复 +2', energyBased: true },
]

function baseSuitList(raw: Record<string, RawSuit>): string[] {
  const pool: string[] = []
  for (const key of Object.keys(raw)) {
    const suit = raw[key]
    if (!suit || suit.productCategory !== 'Suits') continue
    if (suit.parentName === EXCLUDED_PARENT) continue
    if (!suit.parentName || pool.includes(suit.parentName)) continue
    // Mirror the game script: insertion at index 1 while iterating the export map.
    pool.unshift(suit.parentName)
  }
  return pool
}

function pickDisplaySuit(raw: Record<string, RawSuit>, baseSuit: string): string {
  const candidates = Object.keys(raw).filter(
    (key) => raw[key]?.parentName === baseSuit && raw[key]?.productCategory === 'Suits',
  )
  const baseName = baseSuit.split('/').pop()!.replace(/BaseSuit$/, '')
  const exact = candidates.find((key) => key.split('/').pop() === baseName)
  if (exact) return exact
  const fallback = candidates.find(
    (key) => !/Prime$/.test(key) && !/Umbra|DarkExcalibur/i.test(key),
  )
  if (fallback) return fallback
  if (candidates.length > 0) return candidates[0]!
  throw new Error(`Invigoration pool base suit has no export entry: ${baseSuit}`)
}

// The roll depends on the exact pool order. The upstream export ordering has
// differed from the order the live game rolls with, so a verified order override
// wins as long as its suit set still matches the upstream export.
async function resolvePoolOrder(rawPool: string[]): Promise<string[]> {
  const override = await readJsonFile<string[]>(
    join(OVERRIDES_DIR, 'invigoration', 'invigoration-pool-order.json'),
  ).catch(() => null)
  if (!Array.isArray(override) || override.length === 0) return rawPool
  const rawSet = new Set(rawPool)
  const overrideSet = new Set(override)
  const sameSet =
    override.length === rawPool.length && rawPool.every((suit) => overrideSet.has(suit))
  if (!sameSet) {
    throw new Error(
      'invigoration-pool-order override does not match the upstream ExportWarframes suit set; re-verify the game pool order and update overrides/invigoration/invigoration-pool-order.json',
    )
  }
  return override
}

export async function buildInvigorationSnapshot(options: {
  catalog: CatalogSnapshot
  dataVersion: string
  generatedAt: string
}): Promise<InvigorationSnapshot> {
  const raw = await loadRawExport<Record<string, RawSuit>>('ExportWarframes.json')
  const dictEn = await loadRawExport<Record<string, string>>('dict.en.json')
  const dictZh = await loadRawExport<Record<string, string>>('dict.zh.json')
  const catalogByUniqueName = new Map<string, CatalogItem>(
    options.catalog.items.map((item) => [item.uniqueName, item]),
  )

  const rawPool = baseSuitList(raw)
  const poolOrder = await resolvePoolOrder(rawPool)

  const pool: InvigorationPoolEntry[] = []
  for (const baseSuit of poolOrder) {
    const displayKey = pickDisplaySuit(raw, baseSuit)
    const rawEntry = raw[displayKey]!
    const catalogItem = catalogByUniqueName.get(displayKey)
    const languageKey = rawEntry.name ?? ''
    const nameEn = catalogItem?.nameEn ?? dictEn[languageKey]
    const nameZh = catalogItem?.nameZh ?? dictZh[languageKey]
    if (!nameEn || !nameZh) {
      throw new Error(`Invigoration pool entry is missing localized names: ${displayKey}`)
    }
    const entry: InvigorationPoolEntry = {
      uniqueName: baseSuit,
      codename: displayKey.split('/').pop()!,
      nameEn,
      nameZh,
      imageUrl: catalogItem?.imageUrl ?? null,
    }
    const nameCn = (catalogItem as { nameCn?: string } | undefined)?.nameCn
    if (nameCn) entry.nameCn = nameCn
    if (catalogItem?.imageUrl && catalogItem.imageSource) {
      entry.imageSource = catalogItem.imageSource
    }
    if (NO_ENERGY_BASE_SUITS.has(baseSuit)) entry.suppressesEnergyBuffs = true
    pool.push(entry)
  }

  const poolHash = sha256Hex(pool.map((entry) => entry.uniqueName).join('\n'))
  return {
    schemaVersion: SCHEMA_VERSION,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources: [
      { id: 'raw-export-plus', version: RAW_EXPORT_VERSION },
      { id: 'overrides-invigoration-pool-order', version: 'wfnexus verified 2026-12-27' },
      { id: 'catalog', version: options.dataVersion },
    ],
    sourceVersion: RAW_EXPORT_VERSION,
    poolHash,
    pool,
    buffs: INVIGORATION_BUFFS.map((buff) => ({
      ...buff,
      ...(buff.energyBased ? { energyBased: true } : {}),
    })),
  }
}
