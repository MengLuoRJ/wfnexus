import {
  parseDroptables,
  parseRelicLocations,
  relicBlocksFromSections,
  type DroptableRelicRewardRow,
  type RefinementState,
} from '../sources/droptables.js'
import {
  loadDroptablesHtml,
  loadPublicExportOrNull,
  loadRawExport,
  loadWfcdItem,
} from '../sources/load.js'
import type {
  RelicEntry,
  RelicLocation,
  RelicReward,
  RelicRewardItem,
  RelicsSnapshot,
  SourceRef,
} from '../types.js'
import { buildIdMap } from '../merge/ids.js'
import { cnNameForEn } from '../localization/cn.js'
import { hashId } from '../util/hash.js'
import {
  cleanOfficialZhName,
  cleanText,
  finiteNumber,
  normalizeName,
} from '../util/text.js'

type AnyRecord = Record<string, any>

const REFINEMENTS = [
  { key: 'intact', state: 'Intact', en: 'Intact', zh: '完好' },
  { key: 'exceptional', state: 'Exceptional', en: 'Exceptional', zh: '卓越' },
  { key: 'flawless', state: 'Flawless', en: 'Flawless', zh: '无瑕' },
  { key: 'radiant', state: 'Radiant', en: 'Radiant', zh: '光辉' },
] as const

const ERAS = [
  { key: 'lith', en: 'Lith', zh: '古纪' },
  { key: 'meso', en: 'Meso', zh: '前纪' },
  { key: 'neo', en: 'Neo', zh: '中纪' },
  { key: 'axi', en: 'Axi', zh: '后纪' },
  { key: 'requiem', en: 'Requiem', zh: '安魂' },
  { key: 'vanguard', en: 'Vanguard', zh: '先锋' },
]

const PARENT_FILES = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Sentinels',
  'SentinelWeapons',
  'Pets',
  'Archwing',
  'Arch-Gun',
  'Arch-Melee',
]

const MANUAL_ZH_REWARDS: Record<string, string> = {
  '/Lotus/Types/Recipes/Components/FormaBlueprint': 'Forma 蓝图',
  '/Lotus/Types/Recipes/Kubrow/Collars/PrimeKubrowCollarABlueprint': '喀婆萨 Prime 项圈',
  '/Lotus/Types/Recipes/ArchwingRecipes/PrimeArchwing/PrimeArchwingChassisBlueprint': 'Odonata Prime 外甲',
  '/Lotus/Types/Recipes/ArchwingRecipes/PrimeArchwing/PrimeArchwingWingsBlueprint': 'Odonata Prime 机翼',
  '/Lotus/Types/Recipes/Components/WeaponUtilityUnlockerBlueprint': '武器特殊功能槽连接器蓝图',
}

function naturalCodeCompare(a: string, b: string): number {
  const ma = /^([A-Za-z]*)(\d+)/.exec(a)
  const mb = /^([A-Za-z]*)(\d+)/.exec(b)
  if (ma && mb) {
    const letter = ma[1].localeCompare(mb[1])
    if (letter !== 0) return letter
    const number = Number(ma[2]) - Number(mb[2])
    if (number !== 0) return number
  }
  return a.localeCompare(b)
}

function splitState(name: string): { base: string; state: string } | null {
  for (const refinement of REFINEMENTS) {
    const suffix = ` ${refinement.state}`
    if (name.endsWith(suffix)) return { base: name.slice(0, -suffix.length), state: refinement.state }
  }
  return null
}

function buildParentIndex(files: AnyRecord[][]): Map<string, AnyRecord> {
  const byName = new Map<string, AnyRecord>()
  for (const items of files) {
    if (!Array.isArray(items)) continue
    for (const item of items) {
      if (!item || typeof item.name !== 'string' || typeof item.uniqueName !== 'string') continue
      if (!byName.has(item.name)) byName.set(item.name, item)
    }
  }
  return byName
}

function createRewardLocalizer(zh: AnyRecord, parentByName: Map<string, AnyRecord>) {
  const suffixes = [
    ' Systems Blueprint',
    ' Chassis Blueprint',
    ' Neuroptics Blueprint',
    ' Helmet Blueprint',
    ' Blueprint',
    ' Barrel',
    ' Receiver',
    ' Stock',
    ' Blade',
    ' Handle',
    ' Gauntlet',
    ' Hilt',
    ' Upper Limb',
    ' Lower Limb',
    ' Guard',
    ' Link',
    ' Carapace',
    ' Cerebrum',
    ' Systems',
    ' Chassis',
  ]
  const blueprintParts = new Set(['Systems', 'Chassis', 'Neuroptics', 'Helmet'])
  const partSuffixes = new Set(
    suffixes.filter((entry) => !entry.endsWith(' Blueprint')).map((entry) => entry.trim()),
  )

  return function localizeReward(uniqueName: string, englishName: string): string | null {
    const manual = MANUAL_ZH_REWARDS[uniqueName]
    if (manual) return manual
    const direct = zh[uniqueName]?.name
    const directName = typeof direct === 'string' && direct.trim() ? cleanOfficialZhName(direct.trim()) : null

    let parentName: string | null = null
    let suffix: string | null = null
    for (const candidate of suffixes) {
      if (englishName.endsWith(candidate)) {
        parentName = englishName.slice(0, -candidate.length)
        suffix = candidate.trim()
        break
      }
    }
    if (parentName && suffix) {
      const parent = parentByName.get(parentName)
      const parentZh = parent ? zh[parent.uniqueName]?.name : null
      if (typeof parentZh === 'string' && parentZh.trim()) {
        if (suffix === 'Blueprint') return `${parentZh.trim()} 蓝图`
        if (englishName.endsWith(' Blueprint')) {
          const component = zh[uniqueName.replace(/Blueprint$/, 'Component')]?.name
          if (typeof component === 'string' && component.trim()) {
            return `${parentZh.trim()} ${cleanOfficialZhName(component.trim())}`
          }
        }
        const suffixText = suffix
        const basePart = suffixText.replace(' Blueprint', '')
        if (partSuffixes.has(suffixText) || blueprintParts.has(basePart)) {
          const compName = zh[uniqueName.replace(/Blueprint$/, 'Component')]?.name
          const partName =
            directName ??
            (typeof compName === 'string' && compName.trim()
              ? cleanOfficialZhName(compName.trim())
              : null)
          if (partName) return `${parentZh.trim()} ${partName}`
        }
      }
    }
    return directName
  }
}

function eraKeyOf(baseName: string): { era: string; code: string } | null {
  const [eraName, ...rest] = baseName.split(' ')
  const era = ERAS.find((entry) => entry.en === eraName)
  if (!era) return null
  return { era: era.key, code: rest.join(' ') }
}

function sortLocations(entries: [string, number[]][]): RelicLocation[] {
  return entries
    .map(([location, chances]) => ({
      location,
      chances: [...new Set(chances)].sort((a, b) => b - a),
    }))
    .sort(
      (a, b) =>
        (b.chances[0] ?? 0) - (a.chances[0] ?? 0) || a.location.localeCompare(b.location),
    )
}

export interface RelicsBuildResult {
  snapshot: RelicsSnapshot
  sources: SourceRef[]
  stats: {
    relics: number
    rewardItems: number
    refinementBlocksParsed: number
    officialRewardRelics: number
    officialMetadataRelics: number
    officialLocationRelics: number
    legacyIdsMapped: number
  }
  warnings: string[]
  ids: ReturnType<typeof buildIdMap>
}

export async function buildRelicsSnapshot(options: {
  dataVersion: string
  generatedAt: string
}): Promise<RelicsBuildResult> {
  const warnings: string[] = []
  const [relicStates, zh, components, rawRelics, droptablesHtml, webRelicArcane, ...parentFiles] = await Promise.all([
    loadWfcdItem<AnyRecord[]>('Relics.json'),
    loadWfcdItem<AnyRecord>('i18n/zh.json'),
    loadWfcdItem<AnyRecord[]>('Components.json'),
    loadRawExport<Record<string, AnyRecord>>('ExportRelics.json'),
    loadDroptablesHtml(),
    loadPublicExportOrNull<AnyRecord>('ExportRelicArcane', 'en'),
    ...PARENT_FILES.map((file) => loadWfcdItem<AnyRecord[]>(`${file}.json`)),
  ])
  if (!Array.isArray(relicStates)) throw new Error('WFCD Relics.json is not an array')
  if (!zh || typeof zh !== 'object') throw new Error('WFCD i18n/zh.json is not an object')
  if (!Array.isArray(components)) throw new Error('WFCD Components.json is not an array')

  const droptableSections = parseDroptables(droptablesHtml)
  const parsedBlocks = relicBlocksFromSections(droptableSections)
  const officialBlocks = new Map<string, Partial<Record<RefinementState, DroptableRelicRewardRow[]>>>()
  for (const block of parsedBlocks) {
    const key = normalizeName(block.baseName)
    const entry = officialBlocks.get(key) ?? {}
    entry[block.state] = block.rewards
    officialBlocks.set(key, entry)
  }
  const refinementBlocksParsed = parsedBlocks.length
  const officialLocations = parseRelicLocations(droptableSections)
  const webRelicUniqueNames = new Set<string>()
  for (const entry of Array.isArray(webRelicArcane?.ExportRelicArcane) ? webRelicArcane.ExportRelicArcane : []) {
    if (entry && typeof entry.uniqueName === 'string') webRelicUniqueNames.add(entry.uniqueName)
  }

  const ducatsByUniqueName = new Map<string, number>()
  for (const component of components) {
    if (
      component &&
      typeof component.uniqueName === 'string' &&
      typeof component.ducats === 'number'
    ) {
      ducatsByUniqueName.set(component.uniqueName, component.ducats)
    }
  }
  function ducatsFor(uniqueName: string): number | null {
    const direct = ducatsByUniqueName.get(uniqueName)
    if (typeof direct === 'number') return direct
    if (uniqueName.endsWith('Blueprint')) {
      const componentDucats = ducatsByUniqueName.get(uniqueName.replace(/Blueprint$/, 'Component'))
      if (typeof componentDucats === 'number') return componentDucats
    }
    return null
  }

  const parentByName = buildParentIndex(parentFiles)
  const localizeReward = createRewardLocalizer(zh, parentByName)

  const grouped = new Map<string, Partial<Record<RefinementState, AnyRecord>>>()
  for (const entry of relicStates) {
    if (!entry || typeof entry.name !== 'string') continue
    const split = splitState(entry.name)
    if (!split) continue
    let bucket = grouped.get(split.base)
    if (!bucket) {
      bucket = {}
      grouped.set(split.base, bucket)
    }
    bucket[split.state as RefinementState] = entry
  }

  const items: Record<string, RelicRewardItem> = {}
  const itemKeyByUniqueName = new Map<string, { id: string; item: RelicRewardItem }>()
  const itemKeyByNormalizedName = new Map<string, { id: string; item: RelicRewardItem }>()
  const relics: RelicEntry[] = []
  const unresolvedRewards = new Set<string>()
  let officialRewardRelics = 0
  let officialLocationRelics = 0
  let legacyCount = 0
  let officialMetadataRelics = 0
  const relicIdInputs: { id: string; uniqueName?: string | null; legacyIds?: string[] }[] = []

  function registerReward(uniqueName: string, englishName: string): { id: string; item: RelicRewardItem } {
    const key = `${uniqueName}\u0000${englishName}`
    const existing = itemKeyByUniqueName.get(key)
    if (existing) return existing
    const quantity = /^(\d+)X\s+(.+)$/.exec(englishName)
    const baseName = quantity
      ? localizeReward(uniqueName, quantity[2].trim()) ?? quantity[2].trim()
      : localizeReward(uniqueName, englishName)
    const zhName = baseName ? (quantity ? `${baseName} ×${quantity[1]}` : baseName) : null
    if (!zhName) unresolvedRewards.add(`${englishName} (${uniqueName})`)
    const id = hashId('item', uniqueName)
    const item: RelicRewardItem = {
      en: englishName,
      zh: zhName ?? englishName,
      cn: cnNameForEn(englishName, zhName ?? englishName) ?? zhName ?? englishName,
      ducats: ducatsFor(uniqueName),
      uniqueName,
    }
    items[id] = item
    const entry = { id, item }
    itemKeyByUniqueName.set(key, entry)
    const normalized = normalizeName(englishName)
    if (!itemKeyByNormalizedName.has(normalized)) itemKeyByNormalizedName.set(normalized, entry)
    return entry
  }

  function fallbackRewardFromName(name: string): { id: string; item: RelicRewardItem } {
    const normalized = normalizeName(name)
    const existing = itemKeyByNormalizedName.get(normalized)
    if (existing) return existing
    const id = hashId('relic-reward', normalized)
    const item: RelicRewardItem = {
      en: name,
      zh: name,
      cn: cnNameForEn(name, name) ?? name,
      ducats: null,
      uniqueName: null,
    }
    items[id] = item
    const entry = { id, item }
    itemKeyByNormalizedName.set(normalized, entry)
    return entry
  }

  for (const [baseName, states] of grouped) {
    const intact = states.Intact
    if (!intact) {
      warnings.push(`Relic "${baseName}" is missing Intact state; skipped`)
      continue
    }
    let missingState = false
    for (const refinement of REFINEMENTS) {
      if (!states[refinement.state]) {
        warnings.push(`Relic "${baseName}" is missing ${refinement.state} state; skipped`)
        missingState = true
        break
      }
    }
    if (missingState) continue

    const parsedEra = eraKeyOf(baseName)
    if (!parsedEra) {
      warnings.push(`Unknown relic era in "${baseName}"; skipped`)
      continue
    }
    const { era, code } = parsedEra
    const legacyKey = `${era}-${code.toLowerCase().replace(/\s+/g, '-')}`
    const uniqueName = typeof intact.uniqueName === 'string' ? intact.uniqueName : null
    const officialRaw = uniqueName ? rawRelics[uniqueName] : undefined
    if (officialRaw || (uniqueName && webRelicUniqueNames.has(uniqueName))) officialMetadataRelics += 1
    const id = hashId('relic', uniqueName ?? baseName)
    legacyCount += 1
    relicIdInputs.push({ id, uniqueName, legacyIds: [legacyKey] })

    const nameZhRaw = uniqueName ? zh[uniqueName]?.name : undefined
    const nameZh =
      typeof nameZhRaw === 'string' && nameZhRaw.trim() ? cleanText(nameZhRaw) : baseName
    if (nameZh === baseName) warnings.push(`Missing zh relic name for "${baseName}"`)

    const intactRewards: AnyRecord[] = Array.isArray(intact.rewards) ? intact.rewards : []
    // Build a local map of WFCD reward names for this relic.
    const wfcdByName = new Map<string, { uniqueName: string; englishName: string }>()
    for (const reward of intactRewards) {
      const item = reward?.item
      if (typeof item?.uniqueName === 'string' && typeof item?.name === 'string') {
        const normalized = normalizeName(item.name)
        if (!wfcdByName.has(normalized)) {
          wfcdByName.set(normalized, { uniqueName: item.uniqueName, englishName: item.name })
        }
      }
    }
    for (const refinement of REFINEMENTS) {
      const stateRewards = states[refinement.state]?.rewards
      if (!Array.isArray(stateRewards)) continue
      for (const reward of stateRewards) {
        const item = reward?.item
        if (typeof item?.uniqueName === 'string' && typeof item?.name === 'string') {
          const normalized = normalizeName(item.name)
          if (!wfcdByName.has(normalized)) {
            wfcdByName.set(normalized, { uniqueName: item.uniqueName, englishName: item.name })
          }
        }
      }
    }

    const official = officialBlocks.get(normalizeName(baseName))
    const rewardRows: RelicReward[] = []
    const usedNames = new Set<string>()

    if (official?.Intact && official.Intact.length > 0) {
      officialRewardRelics += 1
      const seenOccurrences = new Map<string, number>()
      for (const intactRow of official.Intact) {
        const normalized = normalizeName(intactRow.name)
        const occurrence = seenOccurrences.get(normalized) ?? 0
        seenOccurrences.set(normalized, occurrence + 1)
        const wfcd = wfcdByName.get(normalized)
        const registered = wfcd
          ? registerReward(wfcd.uniqueName, wfcd.englishName)
          : fallbackRewardFromName(intactRow.name)
        const chances = REFINEMENTS.map((refinement) => {
          const rows = official[refinement.state]
          const matches = rows?.filter((row) => normalizeName(row.name) === normalized) ?? []
          return matches[occurrence]?.chance ?? matches[0]?.chance ?? 0
        })
        const fallbackRarity =
          intactRewards.filter((reward) => normalizeName(reward?.item?.name ?? '') === normalized)[
            occurrence
          ]?.rarity ?? intactRow.rarity
        rewardRows.push({
          itemId: registered.id,
          uniqueName: registered.item.uniqueName ?? null,
          rarity: cleanText(fallbackRarity) || 'Common',
          chances,
        })
      }
    } else {
      // Fallback: legacy WFCD state matching.
      for (const [intactIndex, baseReward] of intactRewards.entries()) {
        const item = baseReward?.item
        const itemUniqueName = item?.uniqueName
        const englishName = item?.name
        if (typeof itemUniqueName !== 'string' || typeof englishName !== 'string') continue
        const normalized = normalizeName(englishName)
        if (usedNames.has(normalized)) continue
        usedNames.add(normalized)
        const registered = registerReward(itemUniqueName, englishName)
        const chances = REFINEMENTS.map((refinement) => {
          const stateRewards: AnyRecord[] = Array.isArray(states[refinement.state]?.rewards)
            ? states[refinement.state]!.rewards
            : []
          const match = stateRewards.find(
            (reward) => reward?.item?.uniqueName === itemUniqueName,
          )
          if (match) return finiteNumber(match.chance) ?? 0
          const positional = stateRewards[intactIndex]
          if (positional?.item?.uniqueName === itemUniqueName) {
            return finiteNumber(positional.chance) ?? 0
          }
          return 0
        })
        rewardRows.push({
          itemId: registered.id,
          uniqueName: registered.item.uniqueName ?? null,
          rarity: cleanText(baseReward.rarity) || 'Common',
          chances,
        })
      }
    }

    const locationFlat = new Map<string, number[]>()
    const officialRelicLocations = officialLocations.get(normalizeName(baseName)) ?? []
    if (officialRelicLocations.length > 0) officialLocationRelics += 1
    for (const location of officialRelicLocations) {
      let list = locationFlat.get(location.location)
      if (!list) {
        list = []
        locationFlat.set(location.location, list)
      }
      list.push(location.chance)
    }
    for (const location of Array.isArray(intact.locations) ? intact.locations : []) {
      if (!location || typeof location.location !== 'string') continue
      const chance = finiteNumber(location.chance)
      if (chance === null) continue
      let list = locationFlat.get(location.location)
      if (!list) {
        list = []
        locationFlat.set(location.location, list)
      }
      list.push(chance)
    }
    const locations = sortLocations([...locationFlat.entries()])

    relics.push({
      id,
      uniqueName,
      legacyId: legacyKey,
      era,
      code,
      nameEn: baseName,
      nameZh,
      nameCn: cnNameForEn(baseName, nameZh) ?? nameZh,
      vaulted: Boolean(intact.vaulted),
      rewards: rewardRows,
      locations,
    })
  }

  const eraOrder = new Map(ERAS.map((era, index) => [era.key, index]))
  relics.sort(
    (a, b) =>
      (eraOrder.get(a.era) ?? 999) - (eraOrder.get(b.era) ?? 999) ||
      naturalCodeCompare(a.code, b.code),
  )
  if (unresolvedRewards.size > 0) {
    warnings.push(`Reward names falling back to English: ${unresolvedRewards.size}`)
  }

  const meta = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources: [
      { id: 'droptables', version: 'warframe.com/droptables' },
      { id: 'raw-export', version: 'warframe-public-export-plus@8ca032d0' },
      { id: 'wfcd-items', version: 'warframe-items@1.1269.87' },
    ],
    refinements: REFINEMENTS.map(({ key, en, zh: zhName }) => ({ key, en, zh: zhName })),
    eras: ERAS.map(({ key, en, zh: zhName }) => ({ key, en, zh: zhName })),
  }
  const snapshot: RelicsSnapshot = { ...meta, items, relics }
  return {
    snapshot,
    sources: meta.sources,
    ids: buildIdMap(relicIdInputs, options.generatedAt),
    stats: {
      relics: relics.length,
      rewardItems: Object.keys(items).length,
      refinementBlocksParsed,
      officialRewardRelics,
      officialMetadataRelics,
      officialLocationRelics,
      legacyIdsMapped: legacyCount,
    },
    warnings,
  }
}
