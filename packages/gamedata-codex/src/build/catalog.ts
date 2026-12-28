import { CATEGORIES, loadDroptablesHtml, loadOfficialManifest } from '../sources/load.js'
import { parseDroptables } from '../sources/droptables.js'
import { arcaneDisplayName, renderArcaneLevelStats } from '../sources/arcane-text.js'
import { mergeDropSources } from '../merge/drops.js'
import { localizeUnlinkedDropNameZh } from '../merge/drop-names.js'
import { applyCnTermReplacements, cnNameForEn, localizeCnText } from '../localization/cn.js'
import { cnEntityStrings } from '../localization/cn-strings.js'
import {
  loadPublicExportOrNull,
  loadRawExport,
  loadWfcdDrops,
  loadWfcdItem,
} from '../sources/load.js'
import { buildIdMap } from '../merge/ids.js'
import { ImageResolver } from '../merge/images.js'
import type {
  AbilityEntry,
  EntityRef,
  CatalogItem,
  CatalogMod,
  CatalogResource,
  CatalogSnapshot,
  DropName,
  DropRow,
  EffectEntry,
  EntityDrop,
  Recipe,
  SourceRef,
  StatValue,
} from '../types.js'
import {
  cleanOfficialName,
  cleanOfficialZhDescription,
  cleanOfficialZhName,
  cleanPlace,
  cleanText,
  finiteNumber,
  humanizeVariant,
  normalizeName,
  roundChance,
} from '../util/text.js'
import { hashId } from '../util/hash.js'

// biome-ignore lint/suspicious/noExplicitAny: upstream WFCD/official payloads are dynamic JSON
type AnyRecord = Record<string, any>

const ITEM_SOURCES = [
  { file: 'Warframes', category: 'warframes' },
  { file: 'Primary', category: 'primary' },
  { file: 'Secondary', category: 'secondary' },
  { file: 'Melee', category: 'melee' },
  { file: 'Sentinels', category: 'companions' },
  { file: 'SentinelWeapons', category: 'companions' },
  { file: 'Pets', category: 'companions' },
  { file: 'Archwing', category: 'archwing' },
  { file: 'Arch-Gun', category: 'archwing' },
  { file: 'Arch-Melee', category: 'archwing' },
  { file: 'Arcanes', category: 'arcanes' },
  { file: 'Gear', category: 'gear' },
] as const

const RESOURCE_MISC_TYPES = new Set([
  'Resource',
  'Alloy',
  'Currency',
  'Pet Resource',
  'Equipment Adapter',
  'Cut Gem',
  'Fish Part',
  'Focus Lens',
  'Conservation Tag',
  'Eidolon Shard',
  'Ayatan Star',
  'Ayatan Sculpture',
  'Medallion',
])

const RESOURCE_MANUAL_ZH: Record<string, string> = {
  '/Lotus/StoreItems/Types/Items/MiscItems/Forma': 'Forma',
  '/Lotus/StoreItems/Types/Items/MiscItems/Utilityunlocker': '武器特殊功能槽连接器',
  '/Lotus/Types/Items/MiscItems/Kuva': '赤毒',
  '/Lotus/Types/Items/MiscItems/LegendaryModFuser': '传说核心',
}

const RESOURCE_TYPE_ORDER = [
  'Resource',
  'Gem',
  'Cut Gem',
  'Plant',
  'Alloy',
  'Fish Part',
  'Pet Resource',
  'Currency',
  'Equipment Adapter',
  'Focus Lens',
  'Conservation Tag',
  'Eidolon Shard',
  'Ayatan Star',
  'Ayatan Sculpture',
  'Medallion',
]

const RARITY_FALLBACK = ['Common', 'Uncommon', 'Rare', 'Legendary']

const PSEUDO_ITEM_UNIQUE_NAMES = new Set([
  '/Lotus/Powersuits/PowersuitAbilities/Helminth',
])

const PSEUDO_RESOURCE_PATHS = [/\/Challenges\//i, /\/MuseumDogTag$/i]

function isMiscResource(raw: AnyRecord | undefined): boolean {
  if (!raw || typeof raw.uniqueName !== 'string') return false
  if (/^\/Lotus\/Types\/Items\/MiscItems\//.test(raw.uniqueName)) {
    return !/CapturaDates|SongItems|Gifts|Photobooth/i.test(raw.uniqueName)
  }
  return /^\/Lotus\/Types\/Gameplay\/TauHighMoon\/Pickups\/HMSyndicateMedallion[A-F]$/.test(
    raw.uniqueName,
  )
}

function applyDerivedCnText(entity: {
  descriptionZh?: string
  descriptionCn?: string
  passiveZh?: string
  passiveCn?: string
  abilities?: AbilityEntry[]
  effects?: EffectEntry[]
}): void {
  const derive = (zh: string | undefined, existing: string | undefined): string | undefined => {
    if (existing || !zh) return existing
    const cn = localizeCnText(zh)
    return cn && cn !== zh ? cn : undefined
  }
  entity.descriptionCn = derive(entity.descriptionZh, entity.descriptionCn)
  entity.passiveCn = derive(entity.passiveZh, entity.passiveCn)
  for (const ability of entity.abilities ?? []) {
    ability.nameCn = derive(ability.nameZh, ability.nameCn)
    ability.descriptionCn = derive(ability.descriptionZh, ability.descriptionCn)
  }
  for (const effect of entity.effects ?? []) {
    effect.cn = derive(effect.zh, effect.cn)
  }
}

function applyCnStrings(
  entity: {
    descriptionCn?: string
    passiveCn?: string
    abilities?: AbilityEntry[]
    effects?: EffectEntry[]
  },
  strings: ReturnType<typeof cnEntityStrings>,
): void {
  if (!strings) return
  if (strings.descriptionCn) entity.descriptionCn = strings.descriptionCn
  if (strings.passiveCn) entity.passiveCn = strings.passiveCn
  if (strings.abilities && entity.abilities) {
    for (const [index, override] of strings.abilities.entries()) {
      const ability = entity.abilities[index]
      if (!ability) continue
      if (override.nameCn) ability.nameCn = override.nameCn
      if (override.descriptionCn) ability.descriptionCn = override.descriptionCn
    }
  }
  if (strings.effectsCn && entity.effects) {
    for (const [index, text] of strings.effectsCn.entries()) {
      const effect = entity.effects[index]
      if (effect && text) effect.cn = text
    }
  }
}

const DAMAGE_KEYS = [
  'impact',
  'puncture',
  'slash',
  'heat',
  'cold',
  'electricity',
  'toxin',
  'blast',
  'radiation',
  'gas',
  'magnetic',
  'viral',
  'corrosive',
  'true',
  'void',
  'tau',
]

const STAT_KEYS = [
  'health',
  'shield',
  'armor',
  'power',
  'sprintSpeed',
  'fireRate',
  'magazineSize',
  'reloadTime',
  'accuracy',
  'criticalChance',
  'criticalMultiplier',
  'procChance',
  'multishot',
  'range',
  'slamAttack',
  'slamRadialDamage',
  'slamRadius',
  'slideAttack',
  'heavyAttackDamage',
  'heavySlamAttack',
  'heavySlamRadialDamage',
  'heavySlamRadius',
  'blockingAngle',
  'followThrough',
  'comboDuration',
  'windUp',
]

const OFFICIAL_POLARITY_MAP: Record<string, string> = {
  AP_ATTACK: 'madurai',
  AP_DEFENSE: 'vazarin',
  AP_TACTIC: 'naramon',
  AP_POWER: 'zenurik',
  AP_PRECEPT: 'penjaga',
  AP_WARD: 'unairu',
  AP_UNAIRU: 'unairu',
  AP_PENJAGA: 'penjaga',
  AP_UMBRA: 'umbra',
  AP_UNIVERSAL: 'universal',
  AP_ANY: 'aura',
}

const COMPONENT_ZH: Record<string, string> = {
  Blueprint: '蓝图',
  Chassis: '机体',
  Neuroptics: '头部神经光元',
  Systems: '系统',
  Helmet: '头盔',
  Barrel: '枪管',
  Receiver: '机匣',
  Stock: '枪托',
  Blade: '刀刃',
  Handle: '握柄',
  Hilt: '剑柄',
  Guard: '护手',
  Link: '连接器',
  Carapace: '甲壳',
  Cerebrum: '脑核',
  'Upper Limb': '上肢',
  'Lower Limb': '下肢',
  Gauntlet: '拳套',
  Wings: '机翼',
  Harness: '吊具',
}

function mapOfficialPolarity(code: unknown): string | null {
  const raw = cleanText(String(code ?? '')).toUpperCase()
  if (!raw) return null
  if (OFFICIAL_POLARITY_MAP[raw]) return OFFICIAL_POLARITY_MAP[raw]
  return raw.toLowerCase().replace(/^ap_/, '') || null
}

function pickStats(source: AnyRecord): Record<string, StatValue> {
  const stats: Record<string, StatValue> = {}
  for (const key of STAT_KEYS) {
    const value = finiteNumber(source?.[key])
    if (value !== null) stats[key] = value
  }
  const disposition = finiteNumber(source?.disposition)
  if (disposition !== null) stats.disposition = disposition
  return stats
}

function pickDamage(source: AnyRecord): [string, number][] {
  if (!source || typeof source !== 'object') return []
  const rows: [string, number][] = []
  for (const key of DAMAGE_KEYS) {
    const value = finiteNumber(source[key])
    if (value !== null && value > 0) rows.push([key, Math.round(value * 100) / 100])
  }
  return rows
}

function effectsFromStatsArray(
  enLevels: AnyRecord[] | undefined,
  zhLevels: AnyRecord[] | undefined,
): EffectEntry[] {
  const en = Array.isArray(enLevels) ? enLevels : []
  const zh = Array.isArray(zhLevels) ? zhLevels : []
  const max = Math.max(en.length, zh.length)
  const effects: EffectEntry[] = []
  for (let rank = 0; rank < max; rank += 1) {
    const enStats = Array.isArray(en[rank]?.stats) ? en[rank].stats : []
    const zhStats = Array.isArray(zh[rank]?.stats) ? zh[rank].stats : []
    const enText = cleanText(enStats.join('\n'))
    const zhText = cleanText(zhStats.join('\n'))
    if (!enText && !zhText) continue
    effects.push({ rank, en: enText || zhText, zh: zhText || enText })
  }
  return effects
}

function pickWfcdEffects(localized: AnyRecord, english: AnyRecord): EffectEntry[] {
  return effectsFromStatsArray(english?.levelStats, localized?.levelStats)
}

function officialAgencies(raw: AnyRecord, zh: AnyRecord): AbilityEntry[] {
  const enAbilities = Array.isArray(raw?.abilities) ? raw.abilities : []
  const zhAbilities = new Map<string, AnyRecord>()
  for (const ability of Array.isArray(zh?.abilities) ? zh.abilities : []) {
    const key =
      ability?.abilityUniqueName ?? ability?.uniqueName ?? ability?.abilityName ?? ability?.name
    if (typeof key === 'string') zhAbilities.set(key, ability)
  }
  const out: AbilityEntry[] = []
  for (const ability of enAbilities) {
    if (!ability || typeof ability !== 'object') continue
    const key = ability.abilityUniqueName ?? ability.uniqueName ?? ability.abilityName ?? ability.name
    const zhAbility = typeof key === 'string' ? zhAbilities.get(key) : undefined
    const nameEn = cleanText(ability.abilityName ?? ability.name)
    const nameZhRaw = cleanText(zhAbility?.abilityName ?? zhAbility?.name)
    const descEn = cleanText(ability.description)
    const descZhRaw = cleanText(zhAbility?.description)
    if (!nameEn && !nameZhRaw) continue
    out.push({
      nameEn: nameEn || cleanOfficialZhName(nameZhRaw),
      nameZh: cleanOfficialZhName(nameZhRaw) || nameEn,
      descriptionEn: descEn || descZhRaw,
      descriptionZh: descZhRaw || descEn,
    })
  }
  return out
}

function buildRecipeLocalizer(zh: AnyRecord, componentByUnique: Map<string, AnyRecord>) {
  return function localizeRecipeName(
    uniqueName: string,
    ownerItem: { nameZh: string; nameEn?: string },
    component?: AnyRecord,
  ): string {
    const direct = cleanText(zh?.[uniqueName]?.name)
    if (direct) return cleanOfficialZhName(direct)
    const comp = component ?? componentByUnique.get(uniqueName)
    if (comp) {
      const compZh = cleanText(zh?.[comp.uniqueName]?.name)
      if (compZh) return cleanOfficialZhName(compZh)
      if (comp.name === 'Blueprint' && ownerItem) return `${ownerItem.nameZh} 蓝图`
      if (COMPONENT_ZH[comp.name]) return COMPONENT_ZH[comp.name] ?? comp.name
      return cleanText(comp.name) || comp.name || '部件'
    }
    const fallback = uniqueName.split('/').pop() ?? ''
    if (/Blueprint$/.test(fallback) && ownerItem) {
      return `${ownerItem.nameZh} 蓝图`
    }
    return fallback || uniqueName
  }
}

export interface CatalogBuildResult {
  snapshot: CatalogSnapshot
  sources: SourceRef[]
  stats: {
    items: number
    mods: number
    resources: number
    dropNames: number
    dropRows: number
    places: number
    official: {
      itemsMatched: number
      modsMatched: number
      resourcesMatched: number
      recipesMatched: number
      iconsMatched: number
      arcanesMatched: number
    }
    drops: { mergedRows: number; officialRows: number; wfcdRows: number; localizedNames: number }
    fallbacks: {
      itemsWithoutOfficial: number
      modsWithoutOfficial: number
      resourcesWithoutOfficial: number
    }
    zhFallbacks: { items: number; mods: number; resources: number }
  }
  warnings: string[]
}

interface OfficialOverlayMaps {
  warframes: Map<string, AnyRecord>
  warframesZh: Map<string, AnyRecord>
  weapons: Map<string, AnyRecord>
  weaponsZh: Map<string, AnyRecord>
  upgrades: Map<string, AnyRecord>
  upgradesZh: Map<string, AnyRecord>
  resources: Map<string, AnyRecord>
  resourcesZh: Map<string, AnyRecord>
  sentinels: Map<string, AnyRecord>
  sentinelsZh: Map<string, AnyRecord>
  gear: Map<string, AnyRecord>
  gearZh: Map<string, AnyRecord>
  recipesByResult: Map<string, AnyRecord>
}

function toMap(entries: AnyRecord[] | undefined): Map<string, AnyRecord> {
  const map = new Map<string, AnyRecord>()
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (entry && typeof entry.uniqueName === 'string') map.set(entry.uniqueName, entry)
  }
  return map
}

async function loadOfficialMaps(): Promise<{
  maps: OfficialOverlayMaps
  sources: SourceRef[]
}> {
  const [
    warframesEn,
    warframesZh,
    weaponsEn,
    weaponsZh,
    upgradesEn,
    upgradesZh,
    resourcesEn,
    resourcesZh,
    sentinelsEn,
    sentinelsZh,
    gearEn,
    gearZh,
    recipesEn,
  ] = await Promise.all([
    loadPublicExportOrNull<AnyRecord>('ExportWarframes', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportWarframes', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportWeapons', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportWeapons', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportUpgrades', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportUpgrades', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportResources', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportResources', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportSentinels', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportSentinels', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportGear', 'en'),
    loadPublicExportOrNull<AnyRecord>('ExportGear', 'zh'),
    loadPublicExportOrNull<AnyRecord>('ExportRecipes', 'en'),
  ])

  const maps: OfficialOverlayMaps = {
    warframes: toMap(warframesEn?.ExportWarframes),
    warframesZh: toMap(warframesZh?.ExportWarframes),
    weapons: toMap(weaponsEn?.ExportWeapons),
    weaponsZh: toMap(weaponsZh?.ExportWeapons),
    upgrades: toMap(upgradesEn?.ExportUpgrades),
    upgradesZh: toMap(upgradesZh?.ExportUpgrades),
    resources: toMap(resourcesEn?.ExportResources),
    resourcesZh: toMap(resourcesZh?.ExportResources),
    sentinels: toMap(sentinelsEn?.ExportSentinels),
    sentinelsZh: toMap(sentinelsZh?.ExportSentinels),
    gear: toMap(gearEn?.ExportGear),
    gearZh: toMap(gearZh?.ExportGear),
    recipesByResult: new Map(),
  }
  for (const recipe of Array.isArray(recipesEn?.ExportRecipes) ? recipesEn.ExportRecipes : []) {
    if (recipe && typeof recipe.resultType === 'string') {
      maps.recipesByResult.set(recipe.resultType, recipe)
    }
  }
  function addResourceAliases(map: Map<string, AnyRecord>): void {
    for (const [uniqueName, entry] of [...map.entries()]) {
      if (uniqueName.startsWith('/Lotus/Types/')) {
        map.set(`/Lotus/StoreItems/Types/${uniqueName.slice('/Lotus/Types/'.length)}`, entry)
      } else if (uniqueName.startsWith('/Lotus/StoreItems/')) {
        map.set(`/Lotus/${uniqueName.slice('/Lotus/StoreItems/'.length)}`, entry)
      }
    }
  }
  addResourceAliases(maps.resources)
  addResourceAliases(maps.resourcesZh)
  const sources: SourceRef[] = [
    {
      id: 'public-export',
      version: 'PublicExport en/zh',
      url: 'https://content.warframe.com/PublicExport/index_en.txt.lzma',
    },
  ]
  return { maps, sources }
}

function overlayStats(base: Record<string, StatValue>, official: AnyRecord | undefined): void {
  if (!official) return
  for (const key of STAT_KEYS) {
    const value = finiteNumber(official[key])
    if (value !== null) base[key] = value
  }
}

function officialOverlayForItem(
  uniqueName: string,
  category: string,
  maps: OfficialOverlayMaps,
): { en?: AnyRecord; zh?: AnyRecord } {
  if (category === 'warframes') {
    return { en: maps.warframes.get(uniqueName), zh: maps.warframesZh.get(uniqueName) }
  }
  if (category === 'companions') {
    return {
      en: maps.sentinels.get(uniqueName) ?? maps.weapons.get(uniqueName),
      zh: maps.sentinelsZh.get(uniqueName) ?? maps.weaponsZh.get(uniqueName),
    }
  }
  if (category === 'archwing') {
    return {
      en: maps.weapons.get(uniqueName) ?? maps.warframes.get(uniqueName),
      zh: maps.weaponsZh.get(uniqueName) ?? maps.warframesZh.get(uniqueName),
    }
  }
  if (category === 'gear') {
    return {
      en: maps.gear.get(uniqueName) ?? maps.resources.get(uniqueName),
      zh: maps.gearZh.get(uniqueName) ?? maps.resourcesZh.get(uniqueName),
    }
  }
  return { en: maps.weapons.get(uniqueName), zh: maps.weaponsZh.get(uniqueName) }
}

export async function buildCatalogSnapshot(options: {
  dataVersion: string
  generatedAt: string
}): Promise<CatalogBuildResult> {
  const warnings: string[] = []
  const { maps, sources: officialSources } = await loadOfficialMaps()
  const manifestMap = await loadOfficialManifest()
  const imageResolver = new ImageResolver(manifestMap)

  const [zh, mods, resources, misc, components, dropsSlim, rawArcanes, dictEn, dictZh, ...itemArrays] = await Promise.all([
    loadWfcdItem<AnyRecord>('i18n/zh.json'),
    loadWfcdItem<AnyRecord[]>('Mods.json'),
    loadWfcdItem<AnyRecord[]>('Resources.json'),
    loadWfcdItem<AnyRecord[]>('Misc.json'),
    loadWfcdItem<AnyRecord[]>('Components.json'),
    loadWfcdDrops<AnyRecord[]>(),
    loadRawExport<Record<string, AnyRecord>>('ExportArcanes.json'),
    loadRawExport<Record<string, string>>('dict.en.json'),
    loadRawExport<Record<string, string>>('dict.zh.json'),
    ...ITEM_SOURCES.map((source) => loadWfcdItem<AnyRecord[]>(`${source.file}.json`)),
  ])
  if (!zh || typeof zh !== 'object') throw new Error('WFCD zh.json is not an object')
  if (!Array.isArray(mods) || !Array.isArray(resources) || !Array.isArray(misc) || !Array.isArray(components)) {
    throw new Error('Unexpected WFCD payload')
  }
  if (!Array.isArray(dropsSlim)) throw new Error('Unexpected WFCD drops payload')
  if (!rawArcanes || typeof rawArcanes !== 'object') throw new Error('Unexpected raw ExportArcanes payload')

  const componentByUnique = new Map<string, AnyRecord>()
  for (const component of components) {
    if (component && typeof component.uniqueName === 'string') {
      componentByUnique.set(component.uniqueName, component)
    }
  }

  const places: string[] = []
  const placeIndex = new Map<string, number>()
  const rarities: string[] = []
  const rarityIndex = new Map<string, number>()
  function internPlace(value: unknown): number {
    const cleaned = cleanPlace(value)
    if (!cleaned) return -1
    const existing = placeIndex.get(cleaned)
    if (existing !== undefined) return existing
    const index = places.length
    places.push(cleaned)
    placeIndex.set(cleaned, index)
    return index
  }
  function internRarity(value: unknown): number {
    const cleaned = cleanText(String(value ?? '')) || 'Common'
    const existing = rarityIndex.get(cleaned)
    if (existing !== undefined) return existing
    const index = rarities.length
    rarities.push(cleaned)
    rarityIndex.set(cleaned, index)
    return index
  }
  function compactDrops(entries: AnyRecord[], sourceIndex: number | null = null): EntityDrop[] {
    const seen = new Set<string>()
    const rows: EntityDrop[] = []
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue
      const placeIdx = internPlace(entry.location ?? entry.place)
      const chance = finiteNumber(entry.chance)
      if (placeIdx < 0 || chance === null) continue
      const rarityIdx = internRarity(entry.rarity)
      const value = roundChance(chance)
      const key = `${placeIdx}|${rarityIdx}|${value}|${sourceIndex ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push(sourceIndex === null ? [placeIdx, rarityIdx, value] : [placeIdx, rarityIdx, value, sourceIndex])
    }
    return rows
  }

  const localizeRecipeName = buildRecipeLocalizer(zh, componentByUnique)
  const itemByUnique = new Map<string, CatalogItem>()
  const items: CatalogItem[] = []
  const itemNameZhByUnique = new Map<string, string>()

  const officialItemsMatched = new Set<string>()
  const officialArcanesMatched = new Set<string>()
  const officialRecipesMatched = new Set<string>()
  let officialZhOverlayCount = 0

  for (const [sourceIndex, source] of ITEM_SOURCES.entries()) {
    const rawItems = itemArrays[sourceIndex]
    if (!Array.isArray(rawItems)) continue
    for (const raw of rawItems) {
      if (!raw || typeof raw.uniqueName !== 'string' || typeof raw.name !== 'string') continue
      if (!raw.uniqueName || !raw.name.trim()) continue
      const uniqueName = raw.uniqueName
      if (itemByUnique.has(uniqueName)) continue
      if (PSEUDO_ITEM_UNIQUE_NAMES.has(uniqueName)) continue
      const localized = zh[uniqueName] ?? {}
      const overlay = officialOverlayForItem(uniqueName, source.category, maps)
      const officialEn = overlay.en
      const officialZh = overlay.zh

      const nameEn = cleanOfficialName(officialEn?.name) || cleanText(raw.name) || raw.name
      const nameZhRaw = officialZh
        ? cleanOfficialZhName(String(officialZh.name ?? ''))
        : cleanOfficialZhName(cleanText(localized.name) || '')
      const nameZh = nameZhRaw || nameEn

      const recipeItems: { item: { uniqueName: string; nameEn: string; nameZh: string; count: number }; component?: AnyRecord }[] = []
      for (const ref of Array.isArray(raw.components) ? raw.components : []) {
        if (!ref || typeof ref.uniqueName !== 'string') continue
        const component = componentByUnique.get(ref.uniqueName)
        const componentEn = cleanText(component?.name)
        const recipeItem = {
          uniqueName: ref.uniqueName,
          nameEn:
            component && component.name === 'Blueprint'
              ? `${nameEn} Blueprint`
              : componentEn || (ref.uniqueName.split('/').pop() ?? ref.uniqueName),
          nameZh: localizeRecipeName(ref.uniqueName, { nameZh, nameEn }, component),
          count: typeof ref.itemCount === 'number' && ref.itemCount > 0 ? ref.itemCount : 1,
        }
        recipeItems.push({ item: recipeItem, component })
      }

      const officialRecipe = maps.recipesByResult.get(uniqueName)
      if (officialRecipe && Array.isArray(officialRecipe.ingredients)) {
        officialRecipesMatched.add(uniqueName)
      }
      let recipe: Recipe | null = null
      if (recipeItems.length > 0) {
        recipe = {
          credits: finiteNumber(officialRecipe?.buildPrice) ?? finiteNumber(raw.buildPrice),
          buildTime: finiteNumber(officialRecipe?.buildTime) ?? finiteNumber(raw.buildTime),
          items: recipeItems.map((entry) => entry.item),
        }
      } else if (officialRecipe && Array.isArray(officialRecipe.ingredients)) {
        const officialItems = officialRecipe.ingredients
          .filter((ing: AnyRecord) => ing && typeof ing.ItemType === 'string')
          .map((ing: AnyRecord) => {
            const itemType = ing.ItemType as string
            const comp = componentByUnique.get(itemType)
            return {
              uniqueName: itemType,
              nameEn:
                comp && comp.name === 'Blueprint'
                  ? `${nameEn} Blueprint`
                  : cleanText(comp?.name) || (itemType.split('/').pop() ?? itemType),
              nameZh: localizeRecipeName(itemType, { nameZh, nameEn }, comp),
              count:
                typeof ing.ItemCount === 'number' && ing.ItemCount > 0 ? Math.trunc(ing.ItemCount) : 1,
            }
          })
        if (officialItems.length > 0) {
          recipe = {
            credits: finiteNumber(officialRecipe.buildPrice),
            buildTime: finiteNumber(officialRecipe.buildTime),
            items: officialItems,
          }
        }
      }

      const directDrops = compactDrops(Array.isArray(raw.drops) ? raw.drops : [], null)
      const componentDrops: EntityDrop[] = []
      for (const [recipeIndex, entry] of recipeItems.entries()) {
        const comp = entry.component
        if (!comp || !Array.isArray(comp.drops)) continue
        componentDrops.push(...compactDrops(comp.drops, recipeIndex))
      }

      const damage = pickDamage(raw.damage)
      const stats = pickStats(raw)
      overlayStats(stats, officialEn)
      const triggerEn = cleanText(officialEn?.trigger) || cleanText(raw.trigger)
      const triggerZh = cleanText(officialZh?.trigger) || cleanText(localized.trigger)
      if (triggerEn || triggerZh) stats.trigger = [triggerEn || triggerZh, triggerZh || triggerEn]
      const noiseEn = cleanText(officialEn?.noise) || cleanText(raw.noise)
      if (noiseEn) stats.noise = [noiseEn, cleanText(officialZh?.noise) || cleanText(localized.noise) || noiseEn]

      const abilities = officialEn || officialZh ? officialAgencies(officialEn ?? {}, officialZh ?? {}) : []
      const fallbackAbilities: AbilityEntry[] = []
      if (abilities.length === 0) {
        const zhAbilities = new Map<string, AnyRecord>(
          (Array.isArray(localized.abilities) ? localized.abilities : [])
            .filter((ability: AnyRecord) => ability && typeof ability.abilityUniqueName === 'string')
            .map((ability: AnyRecord) => [ability.abilityUniqueName as string, ability]),
        )
        for (const ability of Array.isArray(raw.abilities) ? raw.abilities : []) {
          if (!ability || typeof ability.name !== 'string') continue
          const zhAbility = zhAbilities.get(ability.uniqueName)
          const abilityNameZh = cleanText(zhAbility?.abilityName)
          const abilityDescZh = cleanText(zhAbility?.description)
          const abilityNameEn = cleanText(ability.name)
          const abilityDescEn = cleanText(ability.description)
          if (!abilityNameEn && !abilityNameZh) continue
          fallbackAbilities.push({
            nameEn: abilityNameEn || abilityNameZh,
            nameZh: abilityNameZh || abilityNameEn,
            descriptionEn: abilityDescEn || abilityDescZh,
            descriptionZh: abilityDescZh || abilityDescEn,
          })
        }
      }

      const passiveEn = cleanText(officialEn?.passiveDescription) || cleanText(raw.passiveDescription)
      const passiveZh =
        cleanText(officialZh?.passiveDescription) ||
        cleanText(localized.passiveDescription) ||
        passiveEn

      const descriptionEn = cleanText(officialEn?.description) || cleanText(raw.description)
      const descriptionZh =
        cleanOfficialZhDescription(officialZh?.description) ||
        cleanText(localized.description) ||
        descriptionEn

      const id = hashId('item', uniqueName)
      const item: CatalogItem = {
        id,
        uniqueName,
        nameEn,
        nameZh,
        descriptionEn,
        descriptionZh,
        category: source.category,
        sourceCategory: source.file,
        type: cleanText(raw.type) || source.file,
        imageName: cleanText(raw.imageName) || null,
        masteryReq: finiteNumber(officialEn?.masteryReq) ?? finiteNumber(raw.masteryReq),
        polarities: Array.isArray(raw.polarities)
          ? raw.polarities.map((value: unknown) => cleanText(value)).filter(Boolean)
          : [],
        aura: cleanText(raw.aura) || null,
        exilusPolarity: cleanText(raw.exilusPolarity) || null,
        stancePolarity: cleanText(raw.stancePolarity) || null,
        isPrime: Boolean(raw.isPrime),
        tradable: Boolean(raw.tradable),
        releaseDate: cleanText(raw.releaseDate) || null,
        stats,
        damage,
        passiveEn,
        passiveZh,
        effects: pickWfcdEffects(localized, raw),
        abilities: abilities.length > 0 ? abilities : fallbackAbilities,
        recipe,
        drops: [...directDrops, ...componentDrops],
        dataSource: officialEn || officialZh || rawArcanes[uniqueName] ? 'official' : 'wfcd',
      }
      if (source.category === 'arcanes') {
        const rawArcane = rawArcanes[uniqueName]
        if (rawArcane) {
          const arcaneNameEn = arcaneDisplayName(rawArcane.name, dictEn)
          const arcaneNameZh = arcaneDisplayName(rawArcane.name, dictZh)
          if (arcaneNameEn) item.nameEn = arcaneNameEn
          if (arcaneNameZh) item.nameZh = arcaneNameZh
          const enLevels = renderArcaneLevelStats(rawArcane.levelStats, dictEn)
          const zhLevels = renderArcaneLevelStats(rawArcane.levelStats, dictZh)
          if (
            enLevels.length > 0 &&
            enLevels.every(Boolean) &&
            zhLevels.length === enLevels.length &&
            zhLevels.every(Boolean)
          ) {
            item.effects = enLevels.map((en, rank) => ({ rank, en, zh: zhLevels[rank] || en }))
          }
          officialArcanesMatched.add(uniqueName)
          officialItemsMatched.add(uniqueName)
        }
      }
      applyCnStrings(item, cnEntityStrings('items', uniqueName))
      applyDerivedCnText(item)
      if (officialEn || officialZh) {
        officialItemsMatched.add(uniqueName)
        if (officialZh) officialZhOverlayCount += 1
      }
      items.push(item)
      itemByUnique.set(uniqueName, item)
      itemNameZhByUnique.set(uniqueName, nameZh)
    }
  }

  // Kitgun parts live in WFCD Misc.json.
  for (const raw of misc) {
    if (!raw || typeof raw.uniqueName !== 'string' || typeof raw.name !== 'string') continue
    const isKitgun =
      /InfKitGun/i.test(raw.uniqueName) ||
      (raw.type === 'Kitgun Component' && /SUModularPrimary|ModularSecondary/i.test(raw.uniqueName))
    if (!isKitgun || raw.type === 'Kitgun Riven Mod') continue
    const uniqueName = raw.uniqueName
    if (itemByUnique.has(uniqueName)) continue
    const localized = zh[uniqueName] ?? {}
    const officialEn = maps.weapons.get(uniqueName)
    const officialZh = maps.weaponsZh.get(uniqueName)
    const nameEn = cleanOfficialName(officialEn?.name) || cleanText(raw.name) || raw.name
    const nameZh =
      (officialZh ? cleanOfficialZhName(String(officialZh.name ?? '')) : cleanOfficialZhName(cleanText(localized.name))) ||
      nameEn
    const item: CatalogItem = {
      id: hashId('item', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      descriptionEn: cleanText(officialEn?.description) || cleanText(raw.description),
      descriptionZh:
        cleanOfficialZhDescription(officialZh?.description) ||
        cleanText(localized.description) ||
        cleanText(raw.description),
      category: 'secondary',
      sourceCategory: 'Misc',
      type: 'Kitgun Component',
      imageName: cleanText(raw.imageName) || null,
      masteryReq: finiteNumber(officialEn?.masteryReq) ?? finiteNumber(raw.masteryReq) ?? 0,
      polarities: [],
      aura: null,
      exilusPolarity: null,
      stancePolarity: null,
      isPrime: false,
      tradable: Boolean(raw.tradable),
      releaseDate: null,
      stats: {},
      damage: [],
      passiveEn: '',
      passiveZh: '',
      effects: [],
      abilities: [],
      recipe: null,
      drops: [],
      dataSource: officialEn || officialZh ? 'official' : 'wfcd',
    }
    applyCnStrings(item, cnEntityStrings('items', uniqueName))
    applyDerivedCnText(item)
    if (officialEn || officialZh) {
      officialItemsMatched.add(uniqueName)
      if (officialZh) officialZhOverlayCount += 1
    }
    items.push(item)
    itemByUnique.set(uniqueName, item)
    itemNameZhByUnique.set(uniqueName, nameZh)
  }

  // Landing craft / orbiter ships live in WFCD Misc.json under type Orbiter.
  for (const raw of misc) {
    if (!raw || raw.type !== 'Orbiter' || typeof raw.uniqueName !== 'string' || typeof raw.name !== 'string') continue
    const uniqueName = raw.uniqueName
    if (itemByUnique.has(uniqueName)) continue
    const localized = zh[uniqueName] ?? {}
    const nameEn = cleanOfficialName(raw.name) || cleanText(raw.name) || raw.name
    const nameZh = cleanOfficialZhName(cleanText(localized.name)) || nameEn
    let recipe: Recipe | null = null
    const officialRecipe = maps.recipesByResult.get(uniqueName)
    if (officialRecipe && Array.isArray(officialRecipe.ingredients)) {
      const officialItems = officialRecipe.ingredients
        .filter((ing: AnyRecord) => ing && typeof ing.ItemType === 'string')
        .map((ing: AnyRecord) => {
          const itemType = ing.ItemType as string
          const comp = componentByUnique.get(itemType)
          return {
            uniqueName: itemType,
            nameEn:
              comp && comp.name === 'Blueprint'
                ? `${nameEn} Blueprint`
                : cleanText(comp?.name) || (itemType.split('/').pop() ?? itemType),
            nameZh: localizeRecipeName(itemType, { nameZh, nameEn }, comp),
            count:
              typeof ing.ItemCount === 'number' && ing.ItemCount > 0 ? Math.trunc(ing.ItemCount) : 1,
          }
        })
      if (officialItems.length > 0) {
        recipe = {
          credits: finiteNumber(officialRecipe.buildPrice),
          buildTime: finiteNumber(officialRecipe.buildTime),
          items: officialItems,
        }
      }
    }
    const item: CatalogItem = {
      id: hashId('item', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      descriptionEn: cleanText(raw.description),
      descriptionZh: cleanOfficialZhDescription(localized.description) || cleanText(raw.description),
      category: 'landingCraft',
      sourceCategory: 'Misc',
      type: 'Landing Craft',
      imageName: cleanText(raw.imageName) || null,
      masteryReq: finiteNumber(raw.masteryReq) ?? 0,
      polarities: [],
      aura: null,
      exilusPolarity: null,
      stancePolarity: null,
      isPrime: false,
      tradable: false,
      releaseDate: null,
      stats: {},
      damage: [],
      passiveEn: '',
      passiveZh: '',
      effects: [],
      abilities: [],
      recipe,
      drops: [],
      dataSource: 'wfcd',
    }
    applyCnStrings(item, cnEntityStrings('items', uniqueName))
    applyDerivedCnText(item)
    items.push(item)
    itemByUnique.set(uniqueName, item)
    itemNameZhByUnique.set(uniqueName, nameZh)
  }

  const modsOut: CatalogMod[] = []
  let officialModsMatched = 0
  for (const raw of mods) {
    if (!raw || typeof raw.uniqueName !== 'string' || typeof raw.name !== 'string') continue
    const uniqueName = raw.uniqueName
    const localized = zh[uniqueName] ?? {}
    const officialEn = maps.upgrades.get(uniqueName)
    const officialZh = maps.upgradesZh.get(uniqueName)
    const nameEn = cleanOfficialName(officialEn?.name) || cleanText(raw.name) || raw.name
    const nameZhRaw = officialZh
      ? cleanOfficialZhName(String(officialZh.name ?? ''))
      : cleanOfficialZhName(cleanText(localized.name) || '')
    const nameZh = nameZhRaw || nameEn
    const effectsFromOfficial = officialEn || officialZh
      ? effectsFromStatsArray(officialEn?.levelStats, officialZh?.levelStats)
      : []
    const effects = effectsFromOfficial.length > 0 ? effectsFromOfficial : pickWfcdEffects(localized, raw)
    const descriptionOfficial = Array.isArray(officialEn?.description)
      ? officialEn.description.join('\n')
      : cleanText(officialEn?.description)
    const descriptionOfficialZh = Array.isArray(officialZh?.description)
      ? officialZh.description.join('\n')
      : cleanText(officialZh?.description)
    if (officialEn || officialZh) {
      officialModsMatched += 1
      if (officialZh) officialZhOverlayCount += 1
    }
    const rarityOfficial = cleanText(officialEn?.rarity)
    const rarity = rarityOfficial
      ? rarityOfficial.charAt(0).toUpperCase() + rarityOfficial.slice(1).toLowerCase()
      : cleanText(raw.rarity) || null
    const typeOfficial = cleanText(officialEn?.type)
    modsOut.push({
      id: hashId('mod', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      polarity:
        mapOfficialPolarity(officialEn?.polarity ?? officialZh?.polarity) ??
        (cleanText(raw.polarity) || null),
      rarity,
      type: cleanText(raw.type) || typeOfficial || 'Mod',
      baseDrain: finiteNumber(officialEn?.baseDrain) ?? finiteNumber(raw.baseDrain),
      fusionLimit: finiteNumber(officialEn?.fusionLimit) ?? finiteNumber(raw.fusionLimit),
      compatName: cleanText(officialEn?.compatName) || cleanText(officialZh?.compatName) || cleanText(raw.compatName) || null,
      isAugment: Boolean(raw.isAugment),
      isExilus: Boolean(raw.isExilus || raw.isUtility || officialEn?.isUtility),
      isPrime: Boolean(raw.isPrime),
      tradable: Boolean(raw.tradable),
      imageName: cleanText(raw.imageName) || null,
      descriptionEn: descriptionOfficial || cleanText(raw.description),
      descriptionZh: descriptionOfficialZh || cleanText(localized.description) || cleanText(raw.description),
      effects,
      drops: compactDrops(Array.isArray(raw.drops) ? raw.drops : [], null),
      dataSource: officialEn || officialZh ? 'official' : 'wfcd',
    })
    applyCnStrings(modsOut[modsOut.length - 1], cnEntityStrings('mods', uniqueName))
    applyDerivedCnText(modsOut[modsOut.length - 1])
  }

  const resourcesOut: CatalogResource[] = []
  const seenResourceUnique = new Set<string>()
  let officialResourcesMatched = 0
  function addResource(raw: AnyRecord): void {
    if (!raw || typeof raw.uniqueName !== 'string' || typeof raw.name !== 'string') return
    const uniqueName = raw.uniqueName
    if (PSEUDO_RESOURCE_PATHS.some((pattern) => pattern.test(uniqueName))) return
    if (seenResourceUnique.has(uniqueName)) return
    const localized = zh[uniqueName] ?? {}
    const officialEn = maps.resources.get(uniqueName)
    const officialZh = maps.resourcesZh.get(uniqueName)
    const nameEn = cleanOfficialName(officialEn?.name) || cleanText(raw.name) || raw.name
    const nameZhRaw = officialZh
      ? cleanOfficialZhName(String(officialZh.name ?? ''))
      : cleanOfficialZhName(cleanText(localized.name) || '')
    const nameZh = nameZhRaw || RESOURCE_MANUAL_ZH[uniqueName] || ''
    if (!nameZh) return
    seenResourceUnique.add(uniqueName)
    if (officialEn || officialZh) officialResourcesMatched += 1
    resourcesOut.push({
      id: hashId('res', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      descriptionEn: cleanText(officialEn?.description) || cleanText(raw.description),
      descriptionZh:
        cleanOfficialZhDescription(officialZh?.description) ||
        cleanText(localized.description) ||
        cleanText(raw.description),
      type:
        /\/TauHighMoon\/Pickups\/HMSyndicateMedallion[A-F]$/.test(uniqueName)
          ? 'Medallion'
          : cleanText(raw.type) === 'Misc'
            ? 'Resource'
            : cleanText(raw.type) || 'Resource',
      tradable: Boolean(raw.tradable),
      imageName: cleanText(raw.imageName) || null,
      drops: compactDrops(Array.isArray(raw.drops) ? raw.drops : [], null),
      dataSource: officialEn || officialZh ? 'official' : 'wfcd',
    })
    applyCnStrings(resourcesOut[resourcesOut.length - 1], cnEntityStrings('resources', uniqueName))
    applyDerivedCnText(resourcesOut[resourcesOut.length - 1])
  }
  for (const raw of resources) addResource(raw)
  for (const raw of misc) {
    if (!raw) continue
    if (!RESOURCE_MISC_TYPES.has(raw.type) && !isMiscResource(raw)) continue
    addResource(raw)
  }
  // Deduplicate pack/junction variants, keeping the richest entry per English name.
  const dedupedResources = new Map<string, CatalogResource>()
  const resourceVariantPenalty = /tutorial|junction|starterpack|20pack/i
  const resourceScore = (resource: CatalogResource) =>
    resource.drops.length * 10 +
    (resourceVariantPenalty.test(resource.uniqueName) ? 0 : 100) +
    (/\/StoreItems\//.test(resource.uniqueName) ? -1 : 0)
  for (const resource of resourcesOut) {
    if (/^test\s/i.test(resource.nameEn)) continue
    const key = resource.nameEn.toLowerCase()
    const existing = dedupedResources.get(key)
    if (!existing || resourceScore(resource) > resourceScore(existing)) {
      dedupedResources.set(key, resource)
    }
  }
  resourcesOut.length = 0
  resourcesOut.push(...dedupedResources.values())
  officialResourcesMatched = resourcesOut.filter(
    (resource) => maps.resources.has(resource.uniqueName) || maps.resourcesZh.has(resource.uniqueName),
  ).length

  type ComponentOwner = {
    item: CatalogItem
    recipeItem: NonNullable<CatalogItem['recipe']>['items'][number]
    comp: AnyRecord
    recipeIndex?: number
  }
  // Component drop name -> parent item links (ported from the legacy builder).
  const componentDropOwners = new Map<string, ComponentOwner>()
  for (const item of items) {
    if (!item.recipe) continue
    for (const [recipeIndex, recipeItem] of item.recipe.items.entries()) {
      const comp = componentByUnique.get(recipeItem.uniqueName)
      if (!comp || !Array.isArray(comp.drops)) continue
      for (const drop of comp.drops) {
        if (!drop || typeof drop.type !== 'string') continue
        const key = normalizeName(drop.type)
        if (!componentDropOwners.has(key)) {
          componentDropOwners.set(key, { item, recipeItem, comp, recipeIndex })
        }
      }
    }
  }
  for (const comp of components) {
    if (!comp || !Array.isArray(comp.drops) || !Array.isArray(comp.parentUniqueNames)) continue
    for (const parentName of comp.parentUniqueNames) {
      const item = itemByUnique.get(parentName)
      if (!item) continue
      for (const drop of comp.drops) {
        if (!drop || typeof drop.type !== 'string') continue
        const key = normalizeName(drop.type)
        if (componentDropOwners.has(key)) continue
        const recipeItem =
          item.recipe?.items.find((entry) => entry.uniqueName === comp.uniqueName) ?? {
            uniqueName: comp.uniqueName,
            nameEn: `${item.nameEn} ${cleanText(comp.name) || ''}`.trim(),
            nameZh: localizeRecipeName(comp.uniqueName, item, comp),
            count: 1,
          }
        const recipeIndex = item.recipe?.items.findIndex((entry) => entry.uniqueName === comp.uniqueName)
        componentDropOwners.set(key, {
          item,
          recipeItem,
          comp,
          ...(recipeIndex !== undefined && recipeIndex >= 0 ? { recipeIndex } : {}),
        })
      }
    }
  }

  type CatalogEntityRef = {
    kind: 'item' | 'mod' | 'resource'
    id: string
    en: string
    zh: string
    cn: string
    uniqueName: string
  }
  const entityByName = new Map<string, CatalogEntityRef>()
  for (const mod of modsOut) {
    const key = normalizeName(mod.nameEn)
    if (!entityByName.has(key)) {
      const cn = cnNameForEn(mod.nameEn, mod.nameZh) ?? mod.nameZh
      entityByName.set(key, { kind: 'mod', id: mod.id, en: mod.nameEn, zh: mod.nameZh, cn, uniqueName: mod.uniqueName })
    }
  }
  for (const resource of resourcesOut) {
    const key = normalizeName(resource.nameEn)
    if (!entityByName.has(key)) {
      const cn = cnNameForEn(resource.nameEn, resource.nameZh) ?? resource.nameZh
      entityByName.set(key, { kind: 'resource', id: resource.id, en: resource.nameEn, zh: resource.nameZh, cn, uniqueName: resource.uniqueName })
    }
  }
  for (const item of items) {
    const key = normalizeName(item.nameEn)
    if (!entityByName.has(key)) {
      const cn = cnNameForEn(item.nameEn, item.nameZh) ?? item.nameZh
      entityByName.set(key, { kind: 'item', id: item.id, en: item.nameEn, zh: item.nameZh, cn, uniqueName: item.uniqueName })
    }
  }

  const sortedComponentZh = Object.entries(COMPONENT_ZH).sort((a, b) => b[0].length - a[0].length)
  function localizeCnPartName(partName: string, ownerItem: CatalogItem, ownerCn: string): string {
    let out = partName
    if (out.startsWith(ownerItem.nameZh)) out = ownerCn + out.slice(ownerItem.nameZh.length)
    for (const [en, zh] of sortedComponentZh) {
      const escaped = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), zh)
    }
    return out
  }

  const dropNameMap = new Map<string, DropName>()
  const dropNameByNormalized = new Map<string, DropName>()
  const recipeIndexByDropName = new Map<string, number>()

  function registerDropName(rawName: unknown): DropName | null {
    const en = cleanText(rawName) || String(rawName ?? '').trim()
    if (!en) return null
    const existing = dropNameMap.get(en) ?? dropNameByNormalized.get(normalizeName(en))
    if (existing) return existing
    let zh = en
    let cn = en
    let entityRef: EntityRef | null = null
    let recipeIndex: number | undefined

    const owner = componentDropOwners.get(normalizeName(en))
    if (owner) {
      const partName = owner.recipeItem.nameZh
      const isBlueprint = / Blueprint$/i.test(en)
      const partContainsBlueprint = /蓝图/.test(partName)
      const startsWithItem = partName.startsWith(owner.item.nameZh)
      const baseZh = startsWithItem
        ? `${partName}${isBlueprint && !partContainsBlueprint ? '蓝图' : ''}`
        : `${owner.item.nameZh} ${partName}${isBlueprint && !partContainsBlueprint ? '蓝图' : ''}`
      zh = baseZh.trim()
      const ownerCn = cnNameForEn(owner.item.nameEn, owner.item.nameZh) ?? owner.item.nameZh
      const partNameCn = localizeCnPartName(partName, owner.item, ownerCn)
      const startsWithItemCn = partNameCn.startsWith(ownerCn)
      const baseCn = startsWithItemCn
        ? `${partNameCn}${isBlueprint && !/蓝图/.test(partNameCn) ? '蓝图' : ''}`
        : `${ownerCn} ${partNameCn}${isBlueprint && !/蓝图/.test(partNameCn) ? '蓝图' : ''}`
      cn = baseCn.trim()
      entityRef = { module: 'catalog', kind: 'item', id: owner.item.id }
      recipeIndex = owner.recipeIndex
    } else {
      const quantityMatch = /^(\d+)X\s+(.+)$/i.exec(en)
      const baseName = quantityMatch ? quantityMatch[2] : en
      let entity = entityByName.get(normalizeName(baseName))
      let partSuffix: string | null = null
      if (!entity && !quantityMatch) {
        const partMatch = /^(.+?)\s+(Systems|Chassis|Neuroptics|Helmet)\s+Blueprint$/i.exec(baseName)
        if (partMatch) {
          const parent = entityByName.get(normalizeName(partMatch[1]))
          if (parent && parent.kind === 'item') {
            entity = parent
            partSuffix = partMatch[2]
          }
        }
      }
      if (entity) {
        if (quantityMatch) {
          zh = `${quantityMatch[1]} × ${entity.zh}`
          cn = `${quantityMatch[1]} × ${entity.cn}`
        } else if (partSuffix) {
          const suffixZh = COMPONENT_ZH[partSuffix] ?? partSuffix
          zh = `${entity.zh} ${suffixZh}蓝图`
          cn = `${entity.cn} ${suffixZh}蓝图`
        } else {
          zh = entity.zh
          cn = entity.cn
        }
        entityRef = { module: 'catalog', kind: entity.kind, id: entity.id }
      } else {
        zh = localizeUnlinkedDropNameZh(en) ?? en
        cn = applyCnTermReplacements(zh)
      }
    }
    const entry: DropName = {
      en,
      zh,
      cn,
      entity: entityRef,
      ...(/ Blueprint$/i.test(en) ? { blueprint: true } : {}),
    }
    dropNameMap.set(en, entry)
    const normalized = normalizeName(en)
    if (!dropNameByNormalized.has(normalized)) dropNameByNormalized.set(normalized, entry)
    if (recipeIndex !== undefined) recipeIndexByDropName.set(entry.en, recipeIndex)
    return entry
  }

  for (const raw of dropsSlim) {
    if (!raw || typeof raw !== 'object' || typeof raw.item !== 'string') continue
    registerDropName(raw.item)
  }

  // Official droptables first, then WFCD-only rows not covered by the official page.
  const droptableSections = parseDroptables(await loadDroptablesHtml())
  const mergedDrops = mergeDropSources(droptableSections, dropsSlim as Array<Record<string, unknown>>)
  for (const row of mergedDrops) {
    if (!dropNameMap.has(row.item) && !dropNameByNormalized.has(normalizeName(row.item))) {
      registerDropName(row.item)
    }
  }

  const dropNameList = [...dropNameMap.values()]
  const dropNameIndex = new Map(dropNameList.map((entry, index) => [entry.en, index]))
  const dropNameNormalizedIndex = new Map<string, number>()
  for (const [index, entry] of dropNameList.entries()) {
    const key = normalizeName(entry.en)
    if (!dropNameNormalizedIndex.has(key)) dropNameNormalizedIndex.set(key, index)
  }
  const dropRowSeen = new Set<string>()
  const dropRows: DropRow[] = []
  const entityDropsById = new Map<string, EntityDrop[]>()
  const entityDropSeenById = new Map<string, Set<string>>()
  let officialDropRows = 0
  let wfcdDropRows = 0

  for (const row of mergedDrops) {
    const nameEntry = dropNameMap.get(row.item) ?? dropNameByNormalized.get(normalizeName(row.item))
    if (!nameEntry) continue
    const nameIdx = dropNameIndex.get(nameEntry.en) ?? dropNameNormalizedIndex.get(normalizeName(nameEntry.en))
    if (nameIdx === undefined) continue
    const placeIdx = internPlace(row.place)
    const chance = finiteNumber(row.chance)
    if (placeIdx < 0 || chance === null) continue
    const rarityIdx = internRarity(row.rarity)
    const value = roundChance(chance)
    const key = `${placeIdx}|${nameIdx}|${rarityIdx}|${value}`
    if (dropRowSeen.has(key)) continue
    dropRowSeen.add(key)
    dropRows.push([placeIdx, nameIdx, rarityIdx, value])
    if (row.source === 'official') officialDropRows += 1
    else wfcdDropRows += 1

    if (nameEntry.entity?.module === 'catalog') {
      const recipeIndex =
        nameEntry.entity.kind === 'item' ? recipeIndexByDropName.get(nameEntry.en) : undefined
      const drop: EntityDrop =
        recipeIndex !== undefined
          ? [placeIdx, rarityIdx, value, recipeIndex]
          : [placeIdx, rarityIdx, value]
      const dropKey = drop.join('|')
      let seen = entityDropSeenById.get(nameEntry.entity.id)
      if (!seen) {
        seen = new Set<string>()
        entityDropSeenById.set(nameEntry.entity.id, seen)
      }
      if (!seen.has(dropKey)) {
        seen.add(dropKey)
        const list = entityDropsById.get(nameEntry.entity.id) ?? []
        list.push(drop)
        entityDropsById.set(nameEntry.entity.id, list)
      }
    }
  }

  const mergeEntityDrops = (base: EntityDrop[], extra: EntityDrop[] = []): EntityDrop[] => {
    const merged = new Map<string, EntityDrop>()
    for (const drop of [...base, ...extra]) {
      const key = `${drop[0]}|${drop[1]}|${drop[2]}`
      const current = merged.get(key)
      if (!current || (current.length < 4 && drop.length === 4)) merged.set(key, drop)
    }
    return [...merged.values()]
  }
  for (const item of items) item.drops = mergeEntityDrops(item.drops, entityDropsById.get(item.id))
  for (const mod of modsOut) mod.drops = mergeEntityDrops(mod.drops, entityDropsById.get(mod.id))
  for (const resource of resourcesOut) {
    resource.drops = mergeEntityDrops(resource.drops, entityDropsById.get(resource.id))
  }

  const categoryOrder = new Map(CATEGORIES.map((entry, index) => [entry.key, index]))
  items.sort(
    (a, b) =>
      (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99) ||
      a.nameEn.localeCompare(b.nameEn),
  )
  modsOut.sort((a, b) => a.nameEn.localeCompare(b.nameEn))
  const resourceTypeOrder = new Map(RESOURCE_TYPE_ORDER.map((type, index) => [type, index]))
  resourcesOut.sort(
    (a, b) =>
      (resourceTypeOrder.get(a.type) ?? 99) - (resourceTypeOrder.get(b.type) ?? 99) ||
      a.nameEn.localeCompare(b.nameEn),
  )
  for (const rarity of RARITY_FALLBACK) internRarity(rarity)

  for (const item of items) {
    const img = imageResolver.resolve(item.uniqueName, item.imageName)
    item.imageUrl = img.url
    item.imageSource = img.source
    item.nameCn = cnNameForEn(item.nameEn, item.nameZh) ?? item.nameZh
  }
  for (const mod of modsOut) {
    const img = imageResolver.resolve(mod.uniqueName, mod.imageName)
    mod.imageUrl = img.url
    mod.imageSource = img.source
    mod.nameCn = cnNameForEn(mod.nameEn, mod.nameZh) ?? mod.nameZh
  }
  for (const resource of resourcesOut) {
    const img = imageResolver.resolve(resource.uniqueName, resource.imageName)
    resource.imageUrl = img.url
    resource.imageSource = img.source
    resource.nameCn = cnNameForEn(resource.nameEn, resource.nameZh) ?? resource.nameZh
  }

  const snapshot: CatalogSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources: officialSources,
    imageBaseUrl: '',
    categories: CATEGORIES,
    places,
    rarities,
    items,
    mods: modsOut,
    resources: resourcesOut,
    dropNames: dropNameList,
    dropRows,
  }

  const ids = buildIdMap(
    [
      ...items.map((x) => ({ id: x.id, uniqueName: x.uniqueName })),
      ...modsOut.map((x) => ({ id: x.id, uniqueName: x.uniqueName })),
      ...resourcesOut.map((x) => ({ id: x.id, uniqueName: x.uniqueName })),
    ],
    options.generatedAt,
  )
  void ids
  void itemNameZhByUnique

  const localizedDropNames = dropNameList.filter((entry) => !entry.entity && entry.zh !== entry.en).length
  const zhFallbacks = {
    items: items.filter((x) => x.nameZh === x.nameEn).length,
    mods: modsOut.filter((x) => x.nameZh === x.nameEn).length,
    resources: resourcesOut.filter((x) => x.nameZh === x.nameEn).length,
  }
  if (officialItemsMatched.size === 0) warnings.push('No official item overlays matched')
  if (officialModsMatched === 0) warnings.push('No official upgrade overlays matched')
  if (officialResourcesMatched === 0) warnings.push('No official resource overlays matched')

  const stats = {
    items: items.length,
    mods: modsOut.length,
    resources: resourcesOut.length,
    dropNames: dropNameList.length,
    dropRows: dropRows.length,
    places: places.length,
    official: {
      itemsMatched: officialItemsMatched.size,
      modsMatched: officialModsMatched,
      resourcesMatched: officialResourcesMatched,
      recipesMatched: officialRecipesMatched.size,
      iconsMatched: 0,
      arcanesMatched: officialArcanesMatched.size,
    },
    drops: {
      mergedRows: dropRows.length,
      officialRows: officialDropRows,
      wfcdRows: wfcdDropRows,
      localizedNames: localizedDropNames,
    },
    fallbacks: {
      itemsWithoutOfficial: items.length - officialItemsMatched.size,
      modsWithoutOfficial: modsOut.length - officialModsMatched,
      resourcesWithoutOfficial: resourcesOut.length - officialResourcesMatched,
    },
    zhFallbacks,
  }
  void officialZhOverlayCount
  return { snapshot, sources: officialSources, stats, warnings }
}

