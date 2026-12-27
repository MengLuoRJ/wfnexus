import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ARBITRATION_SCHEDULE_URL,
  INCURSIONS_SCHEDULE_URL,
  OVERRIDES_DIR,
  RAW_EXPORT_VERSION,
  WFCD_DROPS_VERSION,
} from '../config.js'
import { loadPublicExport, loadWfcdDrops } from '../sources/load.js'
import { arbitrationScheduleCachePath, incursionsScheduleCachePath } from '../fetch.js'
import type {
  AnyJsonObject,
  CatalogSnapshot,
  SourceRef,
  WorldstateDropRow,
  WorldstateHelpersSnapshot,
  WorldstateRewards,
  WorldstateSchedules,
} from '../types.js'
import { readJsonFile } from '../util/fs.js'
import { sha256Hex } from '../util/hash.js'

type AnyRecord = Record<string, any>

const MANUAL_ZH: Record<string, string> = {
  Forma: 'Forma',
  'Orokin Reactor Blueprint': 'Orokin 反应堆蓝图',
  'Orokin Catalyst Blueprint': 'Orokin 催化剂蓝图',
  'Legendary Core': '传说核心',
  'Affinity Booster': '经验加成器',
  'Resource Drop Chance Booster': '资源掉落几率加成器',
  'Mod Drop Chance Booster': 'Mod 掉落几率加成器',
  'Ayatan Anasa Sculpture': 'Ayatan 阿纳萨雕像',
  'Exilus Warframe Adapter': 'Exilus 战甲适配器',
  'Narmer Isoplast': '纳尔迈·伊索质',
  'Encrypted Journal Fragment': '加密日志碎片',
  'Eidolon Lens Blueprint': '夜灵晶体蓝图',
  'Nitain Extract': '尼尔泰因提取物',
  Neurodes: '神经元',
  "Archon Amar's Shard": '欺谋狼主执政官源力石',
  "Archon Boreal's Shard": '博雷尔执政官源力石',
  "Archon Nira's Shard": '妮拉执政官源力石',
  "Amar's Anguish": '阿玛尔的痛楚',
  "Amar's Contempt": '阿玛尔的蔑视',
  "Amar's Hatred": '阿玛尔的憎恨',
  "Boreal's Anguish": '博雷尔的痛楚',
  "Boreal's Contempt": '博雷尔的蔑视',
  "Boreal's Hatred": '博雷尔的憎恨',
  "Nira's Anguish": '妮拉的痛楚',
  "Nira's Contempt": '妮拉的蔑视',
  "Nira's Hatred": '妮拉的憎恨',
}

const RELIC_PREFIX: Record<string, string> = {
  Lith: '古纪',
  Meso: '中纪',
  Neo: '前纪',
  Axi: '后纪',
  Requiem: '安魂',
}

const HUB_PLACES: Record<string, RegExp> = {
  cetus: /Earth\/Cetus \(<b>Level ([\d ]+?) - ([\d ]+?) Cetus Bounty<\/b>\), Rotation ([ABC])/,
  solaris:
    /Venus\/Orb Vallis \(<b>Level ([\d ]+?) - ([\d ]+?) Orb Vallis Bounty<\/b>\), Rotation ([ABC])/,
  entrati:
    /Deimos\/Cambion Drift \(<b>Level ([\d ]+?) - ([\d ]+?) Cambion Drift Bounty<\/b>\), Rotation ([ABC])/,
  entratiVault:
    /Deimos\/Cambion Drift \(<b>Level ([\d ]+?) - ([\d ]+?) Isolation Vault<\/b>\), Rotation ([ABC])/,
  zariman:
    /Zariman Ten Zero \(<b>Level\s+([\d ]+?) - ([\d ]+?) Zariman Bounty<\/b>\), Rotation ([ABC])/,
  entratiLab:
    /Deimos\/Albrecht's Laboratories \(<b>Level\s+([\d ]+?) - ([\d ]+?) Entrati Lab Bounty<\/b>\), Rotation ([ABC])/,
  hex: /Höllvania \(<b>Level\s+([\d ]+?) - ([\d ]+?) WF1999 Bounty<\/b>\), Rotation ([ABC])/,
}

function translateItem(name: string, map: Map<string, string>): string {
  if (MANUAL_ZH[name]) return MANUAL_ZH[name]!
  const direct = map.get(name)
  if (direct && direct !== name) return direct
  const creditsCache = /^(\d+)X ([\d,]+) Credits Cache$/.exec(name)
  if (creditsCache) return `${creditsCache[1]} × ${creditsCache[2]} 星币缓存`
  const creditCache = /^([\d,]+) Credits Cache$/.exec(name)
  if (creditCache) return `${creditCache[1]} 星币缓存`
  const credits = /^([\d,]+) Credits$/.exec(name)
  if (credits) return `${credits[1]} 星币`
  const endo = /^([\d,]+) Endo$/.exec(name)
  if (endo) return `${endo[1]} 内融核心`
  const höllars = /^([\d,]+) Höllars Cache$/.exec(name)
  if (höllars) return `${höllars[1]} 霍拉币缓存`
  const relic = /^(Lith|Meso|Neo|Axi|Requiem) ([A-Z0-9]+) Relic$/.exec(name)
  if (relic) return `${RELIC_PREFIX[relic[1]!]} ${relic[2]} 遗物`
  const quantity = /^(\d+)X (.+)$/.exec(name)
  if (quantity) {
    const rest = translateItem(quantity[2]!, map)
    return rest !== quantity[2] ? `${quantity[1]} × ${rest}` : name
  }
  return name
}

function toDrop(row: AnyRecord, map: Map<string, string>): WorldstateDropRow {
  const item = String(row.item ?? '')
  const zh = translateItem(item, map)
  const chance = Number(row.chance)
  return {
    item,
    zh,
    rarity: String(row.rarity ?? 'Common'),
    chance: Number.isFinite(chance) ? chance : 0,
  }
}

function baseRows(rows: AnyRecord[]): AnyRecord[] {
  return rows.filter((row) => !row.stage)
}

function buildBounty(rows: AnyRecord[], map: Map<string, string>) {
  const rotations: Record<string, WorldstateDropRow[]> = {}
  for (const rotation of ['A', 'B', 'C']) {
    const list = baseRows(rows.filter((row) => row.rotation === rotation))
    if (list.length > 0) rotations[rotation] = list.map((row) => toDrop(row, map))
  }
  return { rotations }
}

function buildRewards(catalog: CatalogSnapshot, drops: AnyRecord[]): WorldstateRewards {
  const map = new Map<string, string>()
  for (const entry of catalog.dropNames ?? []) {
    if (entry.en && entry.zh) map.set(entry.en, entry.zh)
  }
  const sortieRows = baseRows(drops.filter((row) => row.place === 'Sorties'))
  const sortie = sortieRows
    .map((row) => toDrop(row, map))
    .sort((a, b) => b.chance - a.chance)

  const bountyRows = new Map<string, Map<string, AnyRecord[]>>()
  for (const [hubId, pattern] of Object.entries(HUB_PLACES)) {
    for (const row of drops) {
      const place = String(row.place ?? '')
      const match = pattern.exec(place)
      if (!match) continue
      const min = match[1]!.trim().replace(/\s+/g, '')
      const max = match[2]!.trim().replace(/\s+/g, '')
      const rotation = match[3]!
      const key = `${min}-${max}`
      let byKey = bountyRows.get(hubId)
      if (!byKey) {
        byKey = new Map()
        bountyRows.set(hubId, byKey)
      }
      let list = byKey.get(key)
      if (!list) {
        list = []
        byKey.set(key, list)
      }
      list.push({ ...row, rotation })
    }
  }
  const bounties: WorldstateRewards['bounties'] = {}
  for (const [hubId, byKey] of bountyRows) {
    bounties[hubId] = {}
    const sortedKeys = [...byKey.entries()].sort((a, b) => {
      const aMin = Number(a[0].split('-')[0])
      const bMin = Number(b[0].split('-')[0])
      return aMin - bMin
    })
    for (const [key, rows] of sortedKeys) bounties[hubId]![key] = buildBounty(rows, map)
  }
  return {
    sortie,
    archonShards: {
      amar: { en: "Archon Amar's Shard", zh: MANUAL_ZH["Archon Amar's Shard"]! },
      boreal: { en: "Archon Boreal's Shard", zh: MANUAL_ZH["Archon Boreal's Shard"]! },
      nira: { en: "Archon Nira's Shard", zh: MANUAL_ZH["Archon Nira's Shard"]! },
    },
    bounties,
  }
}

function parseArbitration(text: string): { startSeconds: number; nodeKey: string }[] {
  const entries: { startSeconds: number; nodeKey: string }[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^(\d+),([^,\s]+)$/.exec(line)
    if (!match) continue
    entries.push({ startSeconds: Number(match[1]), nodeKey: match[2]! })
  }
  return entries.sort((a, b) => a.startSeconds - b.startSeconds)
}

function parseIncursions(text: string): { startSeconds: number; nodes: string[] }[] {
  const entries: { startSeconds: number; nodes: string[] }[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const parts = line.split(/[;,]/).map((part) => part.trim())
    if (parts.length < 2) continue
    const startSeconds = Number(parts[0])
    if (!Number.isFinite(startSeconds)) continue
    entries.push({ startSeconds, nodes: parts.slice(1).filter(Boolean) })
  }
  return entries.sort((a, b) => a.startSeconds - b.startSeconds)
}

export interface WorldstateBuildResult {
  snapshot: WorldstateHelpersSnapshot
  sources: SourceRef[]
  stats: {
    nodeLevels: number
    nodeNamesCn: number
    nodeNamesGlobal: number
    hubs: number
    marketZh: number
    sortieRewards: number
    bountyHubs: number
    arbitrationEntries: number
    incursionEntries: number
  }
  warnings: string[]
}

export async function buildWorldstateHelpers(options: {
  catalog: CatalogSnapshot
  dataVersion: string
  generatedAt: string
}): Promise<WorldstateBuildResult> {
  const warnings: string[] = []
  const [regionsPayload, nodeNames, hubs, marketZh, drops, arbitrationTextValue, incursionsTextValue] =
    await Promise.all([
      loadPublicExport<{ ExportRegions?: AnyRecord[] }>('ExportRegions', 'en'),
      readJsonFile<AnyJsonObject>(join(OVERRIDES_DIR, 'worldstate', 'node-names.json')),
      readJsonFile<AnyJsonObject>(join(OVERRIDES_DIR, 'worldstate', 'hubs.json')),
      readJsonFile<Record<string, string>>(join(OVERRIDES_DIR, 'worldstate', 'market-zh.json')),
      loadWfcdDrops<AnyRecord[]>(),
      readFile(arbitrationScheduleCachePath(), 'utf8'),
      readFile(incursionsScheduleCachePath(), 'utf8'),
    ])

  const nodeLevels: Record<string, [number, number]> = {}
  for (const entry of regionsPayload?.ExportRegions ?? []) {
    if (!entry || typeof entry.uniqueName !== 'string') continue
    const min = Number(entry.minEnemyLevel)
    const max = Number(entry.maxEnemyLevel)
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue
    nodeLevels[entry.uniqueName] = [min, max]
  }

  const rewards = buildRewards(options.catalog, Array.isArray(drops) ? drops : [])
  const schedules: WorldstateSchedules = {
    arbitration: {
      sourceUrl: ARBITRATION_SCHEDULE_URL,
      sha256: sha256Hex(arbitrationTextValue),
      entries: parseArbitration(arbitrationTextValue),
    },
    incursions: {
      sourceUrl: INCURSIONS_SCHEDULE_URL,
      sha256: sha256Hex(incursionsTextValue),
      entries: parseIncursions(incursionsTextValue),
    },
  }
  if (schedules.arbitration.entries.length === 0) warnings.push('Arbitration schedule is empty')
  if (schedules.incursions.entries.length === 0) warnings.push('Incursions schedule is empty')

  const sources: SourceRef[] = [
    { id: 'public-export', version: 'ExportRegions (en)' },
    { id: 'raw-export-plus', version: RAW_EXPORT_VERSION },
    { id: 'wfcd-drops', version: WFCD_DROPS_VERSION },
    { id: 'browse-wf-schedules', version: 'browse.wf arbys/sp-incursions' },
    { id: 'overrides', version: 'wfnexus self-maintained worldstate helpers' },
  ]
  const snapshot: WorldstateHelpersSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    nodeLevels,
    nodeNames,
    hubs,
    marketZh,
    rewards,
    schedules,
  }
  const stats = {
    nodeLevels: Object.keys(nodeLevels).length,
    nodeNamesCn: Object.keys(nodeNames?.cnByKey ?? {}).length,
    nodeNamesGlobal: Object.keys(nodeNames?.globalByEnglish ?? {}).length,
    hubs: Object.keys(hubs?.generated ?? {}).length,
    marketZh: Object.keys(marketZh ?? {}).length,
    sortieRewards: rewards.sortie.length,
    bountyHubs: Object.keys(rewards.bounties).length,
    arbitrationEntries: schedules.arbitration.entries.length,
    incursionEntries: schedules.incursions.entries.length,
  }
  return { snapshot, sources, stats, warnings }
}
