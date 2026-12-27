export interface LocalizedLabel {
  en: string
  zh: string
}

export interface SourceRef {
  id: string
  version: string
  url?: string
  fetchedAt?: string
  hashes?: Record<string, string>
}

export interface EffectEntry {
  rank: number
  en: string
  zh: string
}

export interface AbilityEntry {
  nameEn: string
  nameZh: string
  descriptionEn: string
  descriptionZh: string
}

export interface RecipeItem {
  uniqueName: string
  nameEn: string
  nameZh: string
  count: number
}

export interface Recipe {
  credits: number | null
  buildTime: number | null
  items: RecipeItem[]
}

export type EntityDrop = [placeIndex: number, rarityIndex: number, chance: number] | [
  placeIndex: number,
  rarityIndex: number,
  chance: number,
  recipeIndex: number,
]

export type StatValue = number | [string, string]

export type ImageSource = 'official' | 'wfcd' | null

export interface ImageResolution {
  url: string | null
  source: ImageSource
}

export interface CatalogItem {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  descriptionEn: string
  descriptionZh: string
  category: string
  sourceCategory: string
  type: string
  imageName: string | null
  imageUrl?: string | null
  imageSource?: ImageSource
  masteryReq: number | null
  polarities: string[]
  aura: string | null
  exilusPolarity: string | null
  stancePolarity: string | null
  isPrime: boolean
  tradable: boolean
  releaseDate: string | null
  stats: Record<string, StatValue>
  damage: [string, number][]
  passiveEn: string
  passiveZh: string
  effects: EffectEntry[]
  abilities: AbilityEntry[]
  recipe: Recipe | null
  drops: EntityDrop[]
}

export interface CatalogMod {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  polarity: string | null
  rarity: string | null
  baseDrain: number | null
  fusionLimit: number | null
  compatName: string | null
  type: string
  isAugment: boolean
  isExilus: boolean
  isPrime: boolean
  tradable: boolean
  imageName: string | null
  imageUrl?: string | null
  imageSource?: ImageSource
  descriptionEn: string
  descriptionZh: string
  effects: EffectEntry[]
  drops: EntityDrop[]
}

export interface CatalogResource {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  descriptionEn: string
  descriptionZh: string
  type: string
  tradable: boolean
  imageName: string | null
  imageUrl?: string | null
  imageSource?: ImageSource
  drops: EntityDrop[]
}

export interface DropName {
  en: string
  zh: string
  kind: 'item' | 'mod' | 'resource' | null
  entityId: string | null
  uniqueName?: string | null
}

export type DropRow = [placeIndex: number, dropNameIndex: number, rarityIndex: number, chance: number]

export interface CatalogMeta {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  imageBaseUrl: string
  categories: { key: string; en: string; zh: string }[]
  places: string[]
  rarities: string[]
}

export interface CatalogSnapshot extends CatalogMeta {
  items: CatalogItem[]
  mods: CatalogMod[]
  resources: CatalogResource[]
  dropNames: DropName[]
  dropRows: DropRow[]
}

export interface CodexDrop {
  name: string
  source?: string
  rarityKey: string
  chance: number
  entity: { kind: string; id: string } | null
}

export interface CodexResistance {
  type: string
  amount?: number
  affectors: { element: string; modifier: number }[]
}

export interface CodexEntry {
  id: string
  category: string
  group: string
  uniqueName: string
  nameEn: string
  nameZh: string
  descriptionEn?: string
  descriptionZh?: string
  variant: string
  faction?: string
  health?: number
  shield?: number
  armor?: number
  xpReward?: number
  standingReward?: number
  scansRequired?: number
  secret: boolean
  icon?: string
  iconSource?: string
  imageName?: string | null
  tradable?: boolean
  drops?: CodexDrop[]
  resistances?: CodexResistance[]
  transmissionEn?: string
  transmissionZh?: string
}

export interface CodexMeta {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  imageBaseUrl: string
  categories: { key: string; en: string; zh: string }[]
  groups: Record<string, LocalizedLabel>
  factions: Record<string, LocalizedLabel>
}

export interface CodexSnapshot extends CodexMeta {
  entries: CodexEntry[]
}

export interface RelicRefinement {
  key: string
  en: string
  zh: string
}

export interface RelicEra {
  key: string
  en: string
  zh: string
}

export interface RelicRewardItem {
  en: string
  zh: string
  ducats: number | null
  uniqueName?: string | null
}

export interface RelicReward {
  itemId: string
  uniqueName?: string | null
  rarity: string
  chances: number[]
}

export interface RelicLocation {
  location: string
  chances: number[]
}

export interface RelicEntry {
  id: string
  uniqueName?: string | null
  legacyId?: string
  era: string
  code: string
  nameEn: string
  nameZh: string
  vaulted: boolean
  rewards: RelicReward[]
  locations: RelicLocation[]
}

export interface RelicsMeta {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  refinements: RelicRefinement[]
  eras: RelicEra[]
}

export interface RelicsSnapshot extends RelicsMeta {
  items: Record<string, RelicRewardItem>
  relics: RelicEntry[]
}

export interface IdMap {
  generatedAt: string
  uniqueNameById: Record<string, string>
  legacyIdMap: Record<string, string>
}

export interface ImageMapEntry {
  url: string | null
  source: ImageSource
}

export interface ImageMap {
  generatedAt: string
  skippedRemoteHost?: boolean
  entries: Record<string, ImageMapEntry>
}

export interface ModuleFileEntry {
  file: string
  bytes: number
  sha256: string
}

export interface DatasetManifest {
  schemaVersion: number
  dataVersion: string
  generatedAt: string
  sources: SourceRef[]
  modules: {
    catalog?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    codex?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    relics?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    library?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    droptables?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    invigoration?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
  }
  shared: Record<string, ModuleFileEntry>
}

export interface BuildReport {
  generatedAt: string
  dataVersion: string
  catalog: {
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
      arcanesMatched?: number
    }
    drops?: { mergedRows: number; officialRows: number; wfcdRows: number }
    fallbacks: {
      itemsWithoutOfficial: number
      modsWithoutOfficial: number
      resourcesWithoutOfficial: number
    }
    zhFallbacks: { items: number; mods: number; resources: number }
  }
  codex: {
    entries: number
    counts: Record<string, number>
    official: { enemies: number; conservation: number; objects: number; lore: number; quests: number; fish: number }
  }
  relics: {
    relics: number
    rewardItems: number
    refinementBlocksParsed: number
    officialRewardRelics: number
    officialMetadataRelics: number
    officialLocationRelics?: number
    legacyIdsMapped: number
  }
  droptables?: {
    sections: number
    totalEntries: number
    counts: Record<string, number>
    relicLocationRelics: number
    wfcdReconciliation?: {
      officialNames: number
      matchedNames: number
      matchedEntries: number
      officialPlaces: number
      matchedPlaces: number
      officialDropRows: number
      wfcdDropRows: number
      overlapDropRows: number
      officialOnlyDropRows: number
    }
  }
  library?: {
    glyphs: number
    glyphsWithSource: number
    palettes: number
    paletteColors: number
    titles: number
    titlesWithZh: number
  }
  images: {
    official: number
    wfcd: number
    missing: number
  }
  warnings: string[]
}

export interface LibraryGlyphDrop {
  type: string
  location: string
  rarity: string
  chance: number | null
}

export interface LibraryGlyphSource {
  promoCode: string | null
  glyphWave: string | null
  note: string | null
  links: { type: string; url: string }[]
  primaryLanguage: string | null
  currentlyPartnered: boolean | null
  alternateNames: string | null
}

export interface LibraryGlyphEntry {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn: string
  group: string
  imageName: string | null
  tradable: boolean
  secret: boolean
  excludedFromCodex: boolean
  drops?: LibraryGlyphDrop[]
  source?: LibraryGlyphSource
}

export interface LibraryGlyphsSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  imageBaseUrl: string
  groups: { key: string; en: string; zh: string }[]
  entries: LibraryGlyphEntry[]
}

export interface LibraryPaletteColor {
  hex: string
  x: number
  y: number
}

export interface LibraryPalette {
  id: string
  nameEn: string
  nameZh: string
  nameCn: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn: string
  acquisitionEn: string
  acquisitionZh: string
  acquisitionCn: string
  colors: LibraryPaletteColor[]
}

export interface LibraryPalettesSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  palettes: LibraryPalette[]
}

export interface LibraryTitleTag {
  key: string
  en: string
  zh: string
  count: number
}

export interface LibraryTitlePrice {
  currency: string
  currencyEn: string
  currencyZh: string
  currencyCn: string
  iconUrl: string | null
  amount: number | null
  rawAmount: string
}

export type LibraryTitleAffix = 'prefix' | 'suffix' | 'infix' | 'standalone'

export interface LibraryTitleEntry {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn: string
  titleEn: string
  titleZh: string | null
  titleCn: string | null
  affix: LibraryTitleAffix
  sourceAffix: string | null
  tags: string[]
  reqEn: string | null
  reqZh: string | null
  reqCn: string | null
  reqAuto: boolean
  price: LibraryTitlePrice[]
  wikiaUrl: string | null
  excludedFromCodex: boolean
  secret: boolean
}

export interface LibraryTitlesSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  tags: LibraryTitleTag[]
  entries: LibraryTitleEntry[]
}

export interface LibrarySnapshots {
  glyphs: LibraryGlyphsSnapshot
  palettes: LibraryPalettesSnapshot
  titles: LibraryTitlesSnapshot
}

export interface InvigorationPoolEntry {
  uniqueName: string
  codename: string
  nameEn: string
  nameZh: string
  nameCn?: string
  imageUrl: string | null
  imageSource?: ImageSource
  /** Warframes that do not use energy (Hildryn, Lavos): energy-based utility buffs are removed from the roll. */
  suppressesEnergyBuffs?: boolean
}

export type InvigorationBuffKind = 'offensive' | 'utility'

export interface InvigorationBuff {
  uniqueName: string
  kind: InvigorationBuffKind
  effectEn: string
  effectZh: string
  /** Removed from the utility roll when a suppressing Warframe is offered. */
  energyBased?: boolean
}

export interface InvigorationSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  sourceVersion: string
  poolHash: string
  /** Ordered exactly like the game's weighted roll (order affects results). */
  pool: InvigorationPoolEntry[]
  buffs: InvigorationBuff[]
}
