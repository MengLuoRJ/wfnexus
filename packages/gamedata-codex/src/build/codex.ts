import { CATEGORIES } from '../sources/load.js'
import {
  loadPublicExportOrNull,
  loadRawExport,
  loadWfcdItem,
} from '../sources/load.js'
import type {
  CatalogSnapshot,
  CodexDrop,
  CodexEntry,
  CodexMeta,
  CodexResistance,
  CodexSnapshot,
  SourceRef,
} from '../types.js'
import { hashId, sha1Hex } from '../util/hash.js'
import { cnNameForEn, localizeCnText } from '../localization/cn.js'
import {
  cleanOfficialZhName,
  cleanText,
  finiteNumber,
  humanizeVariant,
  normalizeName,
  round,
} from '../util/text.js'

type AnyRecord = Record<string, any>

const FACTION_ALIASES: Record<string, string> = {
  OrokinEmpire: 'Orokin Empire',
  Infested: 'Infestation',
  Tenno: 'TENNO',
  NEUTRAL: 'Neutral',
  NarmerVeil: 'Narmer',
  ENEMY: 'Other',
}

const FACTION_LABELS: Record<string, { en: string; zh: string }> = {
  Corpus: { en: 'Corpus', zh: 'Corpus' },
  Grineer: { en: 'Grineer', zh: 'Grineer' },
  Narmer: { en: 'Narmer', zh: '合一众' },
  Infestation: { en: 'Infestation', zh: 'Infestation' },
  Sentient: { en: 'Sentient', zh: 'Sentient' },
  Orokin: { en: 'Orokin', zh: '奥罗金' },
  'Orokin Empire': { en: 'Orokin Empire', zh: '奥罗金帝国' },
  MITW: { en: 'The Murmur', zh: '低语者' },
  Duviri: { en: 'Duviri', zh: '双衍王境' },
  TENNO: { en: 'Tenno', zh: 'Tenno' },
  Anarch: { en: 'Anarch', zh: '无政府' },
  Techrot: { en: 'Techrot', zh: '科腐者' },
  Scaldra: { en: 'Scaldra', zh: '炽蛇军' },
  Stalker: { en: 'Stalker', zh: '追猎者' },
  'Red Veil': { en: 'Red Veil', zh: '血色面纱' },
  Prey: { en: 'Prey', zh: '猎物' },
  Special: { en: 'Special', zh: '特殊' },
  Neutral: { en: 'Neutral', zh: '中立' },
  None: { en: 'None', zh: '无' },
  Other: { en: 'Other', zh: '其他' },
  Dummy: { en: 'Dummy', zh: '训练假人' },
  Ash: { en: 'Ash', zh: 'Ash' },
  Garuda: { en: 'Garuda', zh: 'Garuda' },
}

const CYPHER_CATEGORIES: { key: string; en: string; zh: string }[] = [
  { key: 'enemies', en: 'Enemies', zh: '敌人' },
  { key: 'fish', en: 'Fish', zh: '鱼类' },
  { key: 'conservation', en: 'Conservation', zh: '保育' },
  { key: 'objects', en: 'Objects', zh: '物件' },
  { key: 'lore', en: 'Lore', zh: '传说碎片' },
  { key: 'quests', en: 'Quests', zh: '任务' },
]

const GROUPS: Record<string, { en: string; zh: string }> = {
  enemies: { en: 'Enemies', zh: '敌人' },
  fish: { en: 'Fish', zh: '鱼类' },
  conservation: { en: 'Conservation', zh: '保育' },
  objects: { en: 'Objects', zh: '物件' },
  loreFragments: { en: 'Fragments', zh: '碎片' },
  songs: { en: 'Songs', zh: '歌曲' },
  fighterFrames: { en: 'Warframe Profiles', zh: '战甲资料' },
  quests: { en: 'Quests', zh: '任务' },
}

const RARITY_FALLBACK = ['Common', 'Uncommon', 'Rare', 'Legendary']

function localizeLookup(dict: AnyRecord | null | undefined, key: string): string {
  if (!key || !dict) return ''
  const value = dict[key]
  return typeof value === 'string' ? value : ''
}

function normalizeFaction(raw: unknown): string {
  const key = cleanText(String(raw ?? '')) || 'Other'
  return FACTION_ALIASES[key] ?? key
}

function normalizeRarity(value: unknown): string {
  const rarity = cleanText(String(value ?? '')) || 'Common'
  return RARITY_FALLBACK.includes(rarity) ? rarity : 'Common'
}

function localizedPair(nameEnRaw: unknown, nameZhRaw: unknown) {
  const nameEn = cleanText(nameEnRaw)
  const nameZh = cleanOfficialZhName(String(nameZhRaw ?? '')) || cleanText(nameZhRaw) || nameEn
  return { nameEn: nameEn || nameZh, nameZh }
}

function descriptionPair(en: unknown, zh: unknown) {
  return { descriptionEn: cleanText(en), descriptionZh: cleanText(zh) }
}

function codexIconPath(iconSource: string): string {
  return `/codex/enemies/${sha1Hex(iconSource, 12)}.webp`
}

function buildEntityResolver(catalog: CatalogSnapshot | null) {
  const maps: Record<'mod' | 'item' | 'resource', Map<string, string>> = {
    mod: new Map(),
    item: new Map(),
    resource: new Map(),
  }
  for (const [kind, list] of [
    ['mod', catalog?.mods],
    ['item', catalog?.items],
    ['resource', catalog?.resources],
  ] as const) {
    for (const entry of list ?? []) {
      const key = normalizeName(entry.nameEn)
      if (key && !maps[kind].has(key)) maps[kind].set(key, entry.id)
    }
  }
  return (name: string): { kind: string; id: string } | null => {
    const key = normalizeName(name)
    if (!key) return null
    for (const kind of ['mod', 'item', 'resource'] as const) {
      const id = maps[kind].get(key)
      if (id) return { kind, id }
    }
    return null
  }
}

function compactDrops(
  rawDrops: AnyRecord[],
  resolveEntity: (name: string) => { kind: string; id: string } | null,
): CodexDrop[] {
  const seen = new Set<string>()
  const drops: CodexDrop[] = []
  for (const raw of rawDrops) {
    const name = cleanText(String(raw?.name ?? ''))
    if (!name) continue
    const chance = finiteNumber(raw.chance)
    if (chance === null || chance <= 0) continue
    const rarityKey = normalizeRarity(raw.rarity)
    const source = cleanText(String(raw.source ?? '')) || undefined
    const value = round(chance)
    const key = `${name}|${source ?? ''}|${rarityKey}|${value}`
    if (seen.has(key)) continue
    seen.add(key)
    drops.push({
      name,
      ...(source ? { source } : {}),
      rarityKey,
      chance: value,
      entity: resolveEntity(name),
    })
  }
  drops.sort((a, b) => b.chance - a.chance || a.name.localeCompare(b.name))
  return drops
}

function compactResistances(rawResistances: unknown): CodexResistance[] {
  const list: CodexResistance[] = []
  for (const raw of Array.isArray(rawResistances) ? rawResistances : []) {
    const type = cleanText(String(raw?.type ?? ''))
    if (!type) continue
    const affectors: { element: string; modifier: number }[] = []
    const seen = new Set<string>()
    for (const affector of Array.isArray(raw?.affectors) ? raw.affectors : []) {
      const element = cleanText(String(affector?.element ?? ''))
      const modifier = finiteNumber(affector?.modifier)
      if (!element || element.toLowerCase() === 'none' || modifier === null) continue
      if (seen.has(element)) continue
      seen.add(element)
      affectors.push({ element, modifier: round(modifier, 4) })
    }
    if (affectors.length === 0) continue
    const amount = finiteNumber(raw.amount)
    list.push({ type, ...(amount !== null ? { amount } : {}), affectors })
  }
  return list
}

function cleanDescription(value: string): string {
  return cleanText(value)
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export interface CodexBuildResult {
  snapshot: CodexSnapshot
  sources: SourceRef[]
  stats: {
    entries: number
    counts: Record<string, number>
    official: { enemies: number; conservation: number; objects: number; lore: number; quests: number; fish: number }
  }
  warnings: string[]
}

export async function buildCodexSnapshot(options: {
  dataVersion: string
  generatedAt: string
  catalog?: CatalogSnapshot | null
}): Promise<CodexBuildResult> {
  const warnings: string[] = []
  const [
    wfcdEnemy,
    wfcdFish,
    wfcdQuests,
    wfcdZh,
    exportEnemies,
    exportAnimals,
    exportCodex,
    dictEn,
    dictZh,
    webResourcesEn,
    webResourcesZh,
    webKeysEn,
    webKeysZh,
  ] = await Promise.all([
    loadWfcdItem<AnyRecord[]>('Enemy.json'),
    loadWfcdItem<AnyRecord[]>('Fish.json'),
    loadWfcdItem<AnyRecord[]>('Quests.json'),
    loadWfcdItem<AnyRecord>('i18n/zh.json'),
    loadRawExport<AnyRecord>('ExportEnemies.json'),
    loadRawExport<AnyRecord>('ExportAnimals.json'),
    loadRawExport<AnyRecord>('ExportCodex.json'),
    loadRawExport<AnyRecord>('dict.en.json'),
    loadRawExport<AnyRecord>('dict.zh.json'),
    loadPublicExportOrNull<AnyRecord>('ExportResources', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportResources', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportKeys', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportKeys', 'zh'),
  ])
  for (const [label, value] of [
    ['WFCD Enemy.json', wfcdEnemy],
    ['WFCD Fish.json', wfcdFish],
    ['WFCD Quests.json', wfcdQuests],
  ] as const) {
    if (!Array.isArray(value)) throw new Error(`Unexpected ${label} payload`)
  }
  if (!wfcdZh || typeof wfcdZh !== 'object') throw new Error('WFCD i18n/zh.json is not an object')
  if (!exportEnemies?.avatars || typeof exportEnemies.avatars !== 'object') {
    throw new Error('ExportEnemies.avatars is missing')
  }

  const resolveEntity = buildEntityResolver(options.catalog ?? null)
  const wfcdEnemyByUnique = new Map<string, AnyRecord>()
  for (const entry of wfcdEnemy ?? []) {
    if (entry && typeof entry.uniqueName === 'string') wfcdEnemyByUnique.set(entry.uniqueName, entry)
  }

  const officialResourceEn = new Map<string, AnyRecord>()
  const officialResourceZh = new Map<string, AnyRecord>()
  for (const entry of Array.isArray(webResourcesEn?.ExportResources) ? webResourcesEn.ExportResources : []) {
    if (entry?.uniqueName) officialResourceEn.set(entry.uniqueName, entry)
  }
  for (const entry of Array.isArray(webResourcesZh?.ExportResources) ? webResourcesZh.ExportResources : []) {
    if (entry?.uniqueName) officialResourceZh.set(entry.uniqueName, entry)
  }
  const officialQuestEn = new Map<string, AnyRecord>()
  const officialQuestZh = new Map<string, AnyRecord>()
  for (const entry of Array.isArray(webKeysEn?.ExportKeys) ? webKeysEn.ExportKeys : []) {
    if (entry?.uniqueName) officialQuestEn.set(entry.uniqueName, entry)
  }
  for (const entry of Array.isArray(webKeysZh?.ExportKeys) ? webKeysZh.ExportKeys : []) {
    if (entry?.uniqueName) officialQuestZh.set(entry.uniqueName, entry)
  }

  const entries: CodexEntry[] = []
  const official = { enemies: 0, conservation: 0, objects: 0, lore: 0, quests: 0, fish: 0 }

  for (const [uniqueName, raw] of Object.entries(exportEnemies.avatars as Record<string, AnyRecord>)) {
    if (!raw || typeof raw !== 'object') continue
    const wfcd = wfcdEnemyByUnique.get(uniqueName)
    const pair = localizedPair(
      localizeLookup(dictEn, raw.name) || humanizeVariant(uniqueName),
      localizeLookup(dictZh, raw.name),
    )
    const description = descriptionPair(
      localizeLookup(dictEn, raw.description),
      localizeLookup(dictZh, raw.description),
    )
    const faction = normalizeFaction(raw.faction)
    const health = finiteNumber(raw.health) ?? finiteNumber(wfcd?.health)
    const shield = finiteNumber(wfcd?.shield)
    const armor = finiteNumber(wfcd?.armor)
    const xpReward = finiteNumber(raw.killXPReward)
    const scansRequired = finiteNumber(raw.codexScansRequired)
    const drops = compactDrops(
      (Array.isArray(wfcd?.drops) ? wfcd.drops : []).map((drop: AnyRecord) => {
        const rawChance = finiteNumber(drop.chance) ?? 0
        return {
          name: drop.location,
          source: drop.type,
          rarity: drop.rarity,
          chance: rawChance <= 1 ? rawChance * 100 : rawChance,
        }
      }),
      resolveEntity,
    )
    const resistances = compactResistances(wfcd?.resistances)
    const iconSource = cleanText(String(raw.icon ?? ''))
    entries.push({
      id: hashId('enemies', uniqueName),
      category: 'enemies',
      group: 'enemies',
      uniqueName,
      nameEn: pair.nameEn,
      nameZh: pair.nameZh,
      ...(description.descriptionEn ? { descriptionEn: cleanDescription(description.descriptionEn) } : {}),
      ...(description.descriptionZh ? { descriptionZh: cleanDescription(description.descriptionZh) } : {}),
      variant: humanizeVariant(uniqueName),
      faction,
      ...(health !== null ? { health } : {}),
      ...(shield !== null ? { shield } : {}),
      ...(armor !== null ? { armor } : {}),
      ...(xpReward !== null ? { xpReward } : {}),
      ...(scansRequired !== null ? { scansRequired } : {}),
      ...(iconSource ? { icon: codexIconPath(iconSource), iconSource } : {}),
      secret: Boolean(raw.codexSecret),
      ...(drops.length > 0 ? { drops } : {}),
      ...(resistances.length > 0 ? { resistances } : {}),
    })
    official.enemies += 1
  }

  for (const raw of wfcdFish ?? []) {
    if (!raw || typeof raw.uniqueName !== 'string') continue
    const localized = wfcdZh[raw.uniqueName] ?? {}
    const officialEn = officialResourceEn.get(raw.uniqueName)
    const officialZh = officialResourceZh.get(raw.uniqueName)
    const pair = localizedPair(
      officialEn?.name || cleanText(raw.name),
      officialZh?.name || localized.name,
    )
    const description = descriptionPair(
      officialEn?.description || raw.description,
      officialZh?.description || localized.description,
    )
    const drops = compactDrops(
      (Array.isArray(raw.drops) ? raw.drops : []).map((drop: AnyRecord) => ({
        name: drop.type,
        source: drop.location,
        rarity: drop.rarity,
        chance: finiteNumber(drop.chance),
      })),
      resolveEntity,
    )
    if (officialEn || officialZh) official.fish += 1
    entries.push({
      id: hashId('fish', raw.uniqueName),
      category: 'fish',
      group: 'fish',
      uniqueName: raw.uniqueName,
      nameEn: pair.nameEn,
      nameZh: pair.nameZh,
      ...(description.descriptionEn ? { descriptionEn: description.descriptionEn } : {}),
      ...(description.descriptionZh ? { descriptionZh: description.descriptionZh } : {}),
      variant: humanizeVariant(raw.uniqueName),
      imageName: cleanText(raw.imageName) || null,
      tradable: Boolean(raw.tradable),
      secret: Boolean(raw.codexSecret),
      ...(drops.length > 0 ? { drops } : {}),
    })
  }

  for (const [uniqueName, raw] of Object.entries(exportAnimals as Record<string, AnyRecord>)) {
    if (!raw || typeof raw !== 'object') continue
    const pair = localizedPair(
      localizeLookup(dictEn, raw.name) || humanizeVariant(uniqueName),
      localizeLookup(dictZh, raw.name),
    )
    const description = descriptionPair(
      localizeLookup(dictEn, raw.description),
      localizeLookup(dictZh, raw.description),
    )
    const health = finiteNumber(raw.health)
    const xpReward = finiteNumber(raw.killXPReward)
    const standingReward = finiteNumber(raw.conservation?.standingReward)
    entries.push({
      id: hashId('conservation', uniqueName),
      category: 'conservation',
      group: 'conservation',
      uniqueName,
      nameEn: pair.nameEn,
      nameZh: pair.nameZh,
      ...(description.descriptionEn ? { descriptionEn: description.descriptionEn } : {}),
      ...(description.descriptionZh ? { descriptionZh: description.descriptionZh } : {}),
      variant: humanizeVariant(uniqueName),
      ...(health !== null ? { health } : {}),
      ...(xpReward !== null ? { xpReward } : {}),
      ...(standingReward !== null ? { standingReward } : {}),
      secret: false,
    })
    official.conservation += 1
  }

  const exportCodexObjects = exportCodex?.objects
  if (exportCodexObjects && typeof exportCodexObjects === 'object') {
    for (const [uniqueName, raw] of Object.entries(exportCodexObjects as Record<string, AnyRecord>)) {
      if (!raw || typeof raw !== 'object') continue
      const pair = localizedPair(
        localizeLookup(dictEn, raw.name) || humanizeVariant(uniqueName),
        localizeLookup(dictZh, raw.name),
      )
      const description = descriptionPair(
        localizeLookup(dictEn, raw.description),
        localizeLookup(dictZh, raw.description),
      )
      const scansRequired = finiteNumber(raw.reqScans)
      entries.push({
        id: hashId('objects', uniqueName),
        category: 'objects',
        group: 'objects',
        uniqueName,
        nameEn: pair.nameEn,
        nameZh: pair.nameZh,
        ...(description.descriptionEn ? { descriptionEn: description.descriptionEn } : {}),
        ...(description.descriptionZh ? { descriptionZh: description.descriptionZh } : {}),
        variant: humanizeVariant(uniqueName),
        ...(scansRequired !== null ? { scansRequired } : {}),
        secret: Boolean(raw.secret),
      })
      official.objects += 1
    }
  }

  const loreGroups: [string, string, string, string][] = [
    ['loreFragments', 'fragment', 'loreFragments', 'lore'],
    ['songs', 'song', 'songs', 'lore'],
    ['fighterFrames', 'frame', 'fighterFrames', 'lore'],
  ]
  for (const [sourceKey, prefix, group] of loreGroups) {
    const source = exportCodex?.[sourceKey]
    if (!source || typeof source !== 'object') continue
    for (const [uniqueName, raw] of Object.entries(source as Record<string, AnyRecord>)) {
      if (!raw || typeof raw !== 'object') continue
      const pair = localizedPair(
        localizeLookup(dictEn, raw.name) || humanizeVariant(uniqueName),
        localizeLookup(dictZh, raw.name),
      )
      const description = descriptionPair(
        localizeLookup(dictEn, raw.description),
        localizeLookup(dictZh, raw.description),
      )
      const transmissionKey = raw.secretTransmission?.text
      const transmissionEn = cleanText(localizeLookup(dictEn, transmissionKey))
      const transmissionZh = cleanText(localizeLookup(dictZh, transmissionKey))
      const scansRequired = finiteNumber(raw.reqScans)
      const entry: CodexEntry = {
        id: hashId(prefix, uniqueName),
        category: 'lore',
        group,
        uniqueName,
        nameEn: pair.nameEn,
        nameZh: pair.nameZh,
        ...(description.descriptionEn ? { descriptionEn: description.descriptionEn } : {}),
        ...(description.descriptionZh ? { descriptionZh: description.descriptionZh } : {}),
        variant: humanizeVariant(uniqueName),
        ...(scansRequired !== null ? { scansRequired } : {}),
        ...(transmissionEn ? { transmissionEn } : {}),
        ...(transmissionZh ? { transmissionZh } : {}),
        secret: false,
      }
      entries.push(entry)
      official.lore += 1
    }
  }

  for (const raw of wfcdQuests ?? []) {
    if (!raw || typeof raw.uniqueName !== 'string') continue
    const localized = wfcdZh[raw.uniqueName] ?? {}
    const officialEn = officialQuestEn.get(raw.uniqueName)
    const officialZh = officialQuestZh.get(raw.uniqueName)
    const pair = localizedPair(
      officialEn?.name || cleanText(raw.name),
      officialZh?.name || localized.name,
    )
    const description = descriptionPair(
      officialEn?.description || raw.description,
      officialZh?.description || localized.description,
    )
    if (officialEn || officialZh) official.quests += 1
    entries.push({
      id: hashId('quests', raw.uniqueName),
      category: 'quests',
      group: 'quests',
      uniqueName: raw.uniqueName,
      nameEn: pair.nameEn,
      nameZh: pair.nameZh,
      ...(description.descriptionEn ? { descriptionEn: description.descriptionEn } : {}),
      ...(description.descriptionZh ? { descriptionZh: description.descriptionZh } : {}),
      variant: humanizeVariant(raw.uniqueName),
      imageName: cleanText(raw.imageName) || null,
      tradable: Boolean(raw.tradable),
      secret: Boolean(officialEn?.codexSecret ?? raw.codexSecret),
    })
  }

  const categoryOrder = new Map(CYPHER_CATEGORIES.map((category, index) => [category.key, index]))
  entries.sort(
    (a, b) =>
      (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99) ||
      a.nameEn.localeCompare(b.nameEn) ||
      a.uniqueName.localeCompare(b.uniqueName),
  )
  const seenIds = new Set<string>()
  for (const entry of entries) {
    if (seenIds.has(entry.id)) throw new Error(`Duplicate codex id: ${entry.id}`)
    seenIds.add(entry.id)
  }

  for (const entry of entries) {
    entry.nameCn = cnNameForEn(entry.nameEn, entry.nameZh) ?? entry.nameZh
    if (entry.descriptionZh) {
      const descriptionCn = localizeCnText(entry.descriptionZh)
      if (descriptionCn && descriptionCn !== entry.descriptionZh) entry.descriptionCn = descriptionCn
    }
    if (entry.transmissionZh) {
      const transmissionCn = localizeCnText(entry.transmissionZh)
      if (transmissionCn && transmissionCn !== entry.transmissionZh) entry.transmissionCn = transmissionCn
    }
  }
  const counts: Record<string, number> = {}
  for (const category of CYPHER_CATEGORIES) {
    counts[category.key] = entries.filter((entry) => entry.category === category.key).length
  }
  if (official.quests < (counts.quests ?? 0)) {
    warnings.push(`Quests from official ExportKeys: ${official.quests}/${counts.quests}`)
  }

  const meta: CodexMeta = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources: [
      { id: 'raw-export', version: 'warframe-public-export-plus@8ca032d0' },
      { id: 'public-export', version: 'PublicExport en/zh' },
      { id: 'wfcd-items', version: 'warframe-items@1.1269.87' },
    ],
    imageBaseUrl: '',
    categories: CYPHER_CATEGORIES,
    groups: GROUPS,
    factions: FACTION_LABELS,
  }
  return {
    snapshot: { ...meta, entries },
    sources: meta.sources,
    stats: { entries: entries.length, counts, official },
    warnings,
  }
}
