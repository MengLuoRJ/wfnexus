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
  cn?: string
}

export interface AbilityEntry {
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
}

export interface RecipeItem {
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
  count: number
  entity?: EntityRef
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

export type DataSource = 'official' | 'wfcd'

export interface CatalogItem {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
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
  passiveCn?: string
  effects: EffectEntry[]
  abilities: AbilityEntry[]
  recipe: Recipe | null
  drops: EntityDrop[]
  dataSource: DataSource
}

export interface CatalogMod {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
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
  descriptionCn?: string
  effects: EffectEntry[]
  drops: EntityDrop[]
  dataSource: DataSource
}

export interface CatalogResource {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  type: string
  tradable: boolean
  imageName: string | null
  imageUrl?: string | null
  imageSource?: ImageSource
  drops: EntityDrop[]
  dataSource: DataSource
}

export type EntityModule =
  | 'catalog'
  | 'components'
  | 'cosmetics'
  | 'currencies'
  | 'consumables'
  | 'railjack'
  | 'relics'

export type EntityKind =
  | 'item'
  | 'mod'
  | 'resource'
  | 'component'
  | 'cosmetic'
  | 'currency'
  | 'consumable'
  | 'railjack'
  | 'relic'

export interface EntityRef {
  module: EntityModule
  kind: EntityKind
  id: string
}

export interface NamedDrop {
  place: string
  rarity: string
  chance: number
}

export interface DropName {
  en: string
  zh: string
  cn: string
  entity: EntityRef | null
  quantity?: number
  blueprint?: boolean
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
  nameCn?: string
  descriptionEn?: string
  descriptionZh?: string
  descriptionCn?: string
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
  transmissionCn?: string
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
  cn?: string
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
  nameCn?: string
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
    crafting?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    riven?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    market?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    worldstate?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    invigoration?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    components?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    cosmetics?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    currencies?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    consumables?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
    railjack?: { files: Record<string, ModuleFileEntry>; counts: Record<string, number> }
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
    drops?: { mergedRows: number; officialRows: number; wfcdRows: number; localizedNames?: number }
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
  crafting?: {
    targets: number
    recipes: number
    nodes: number
    resolvedFromCatalog: number
    resolvedFromExport: number
    resolvedFromWfcd: number
    unresolvedNames: number
  }
  riven?: {
    weapons: number
    stats: number
    classes: number
    shapes: number
    rulesVersion: string
  }
  market?: {
    items: number
    excluded: number
    wmVersion: string
  }
  worldstate?: {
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
  images: {
    official: number
    wfcd: number
    missing: number
  }
  entities?: {
    components: number
    cosmetics: number
    currencies: number
    consumables: number
    railjack: number
    linkedDrops: number
    unlinkedDrops: number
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

export interface CraftingTarget {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
  kind: 'item' | 'resource' | 'component'
  categoryKey: string
  categoryNameEn: string
  categoryNameZh: string
  type: string
  typeNameEn: string
  typeNameZh: string
  imageName: string | null
  imageUrl?: string | null
  isPrime: boolean
  tradable: boolean
  credits: number
  buildTime: number
}

export interface CraftingIngredient {
  uniqueName: string
  count: number
}

export interface CraftingRecipe {
  blueprint: string
  credits: number
  buildTime: number
  ingredients: CraftingIngredient[]
}

export interface CraftingNodeDrop {
  place: string
  chance: number
}

export interface CraftingNode {
  nameEn: string
  nameZh: string
  nameCn?: string
  kind: string
  isPrime: boolean
  entity: { kind: string; id: string; module?: string } | null
  imageName: string | null
  imageUrl?: string | null
  drops: CraftingNodeDrop[]
}

export interface CraftingSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  imageBaseUrl: string
  categories: { key: string; en: string; zh: string }[]
  targets: CraftingTarget[]
  recipes: Record<string, CraftingRecipe>
  nodes: Record<string, CraftingNode>
}

export interface RivenBaseStats {
  damage: [string, number][]
  criticalChance: number
  criticalMultiplier: number
  statusChance: number
  multishot: number
  fireRate: number
  magazineSize: number | null
  reloadTime: number | null
  heavyAttackDamage?: number | null
  range?: number | null
  weaponType?: string | null
  trigger?: string | null
}

export interface RivenModifierValues {
  damagePct?: number
  multishotPct?: number
  critChancePct?: number
  critChanceFlat?: number
  critChanceHeavyExtraPct?: number
  critDamagePct?: number
  fireRatePct?: number
  bowExtraFireRatePct?: number
  reloadSpeedPct?: number
  magazinePct?: number
  statusChancePct?: number
  impactPct?: number
  puncturePct?: number
  slashPct?: number
  elementPct?: Record<string, number>
  factionPct?: Record<string, number>
}

export interface RivenLoadoutRankEffect {
  apply?: RivenModifierValues
  perStack?: RivenModifierValues
}

export interface RivenLoadoutDef {
  id: string
  kind: 'mod' | 'arcane'
  nameEn: string
  nameZh: string
  classes: string[]
  maxRank: number
  ranks: RivenLoadoutRankEffect[]
  maxStacks: number
  defaultStacks: number
  conditionKey?: string | null
}

export interface RivenLoadoutData {
  mods: RivenLoadoutDef[]
  arcanes: RivenLoadoutDef[]
}

export interface RivenQualityGradeRule {
  min: number
  grade: string
}

export interface RivenRules {
  qualityGradeThresholds: RivenQualityGradeRule[]
  curseScoringDefault: string
}

export interface RivenWeapon {
  id: string
  uniqueName: string | null
  nameEn: string
  nameZh: string
  nameCn?: string
  category: string
  rivenClass: string
  isBow: boolean
  ips: string
  imageName: string | null
  imageUrl?: string | null
  baseStats?: RivenBaseStats | null
  scoreSupported?: boolean
  scoreUnsupportedReason?: string | null
}

export interface RivenStat {
  id: string
  nameEn: string
  nameZh: string
  prefix: string | null
  suffix: string | null
  b: Record<string, number>
  unit: string
  polarity: string
  spliced: boolean
  section: string
  [key: string]: unknown
}

export interface RivenShape {
  key: string
  positives: number
  negatives: number
  bonus: number
  malus: number | null
}

export interface RivenSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  imageBaseUrl: string
  rulesVersion: string
  disposition: number
  maxRank: number
  classes: string[]
  shapes: RivenShape[]
  stats: RivenStat[]
  weapons: RivenWeapon[]
  loadout: RivenLoadoutData
  rules: RivenRules
}

export interface MarketLibraryRef {
  kind: string
  id: string
}

export interface MarketModMeta {
  rarityKey: string | null
  typeName: string
  baseDrain: number | null
  fusionLimit: number | null
  compatName: string | null
  polarity: string | null
  effectZh: string | null
  effectEn: string | null
}

export interface MarketItem {
  id: string
  slug: string
  gameRef: string
  tags: string[]
  nameEn: string
  nameZh: string
  nameCn?: string
  iconUrl: string | null
  maxRank: number | null
  bulkTradable: boolean
  subtypes: string[]
  maxAmberStars: number | null
  maxCyanStars: number | null
  vaulted: boolean
  ducats: number | null
  libraryRef: MarketLibraryRef | null
  modMeta: MarketModMeta | null
}

export interface MarketSnapshot {
  schemaVersion: number
  source: string
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  excludedTags: string[]
  items: MarketItem[]
}


export interface WorldstateDropRow {
  item: string
  zh: string
  cn: string
  rarity: string
  chance: number
}

export interface WorldstateRewards {
  sortie: WorldstateDropRow[]
  archonShards: Record<string, { en: string; zh: string }>
  bounties: Record<string, Record<string, { rotations: Record<string, WorldstateDropRow[]> }>>
}

export interface WorldstateSchedules {
  arbitration: {
    sourceUrl: string
    sha256: string
    entries: { startSeconds: number; nodeKey: string }[]
  }
  incursions: {
    sourceUrl: string
    sha256: string
    entries: { startSeconds: number; nodes: string[] }[]
  }
}

export interface WorldstateHelpersSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  nodeLevels: Record<string, [number, number]>
  nodeNames: AnyJsonObject
  hubs: AnyJsonObject
  marketZh: Record<string, string>
  rewards: WorldstateRewards
  schedules: WorldstateSchedules
}

export interface ComponentEntity {
  id: string
  uniqueName: string
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  kind: 'aspect' | 'part' | 'blueprint'
  parent: EntityRef | null
  slot: string | null
  variant: string | null
  blueprintName: string | null
  recipe: Recipe | null
  drops: NamedDrop[]
  imageName: string | null
  imageUrl: string | null
  imageSource?: ImageSource
  dataSource: DataSource | 'official-dict'
}

export interface ComponentsSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  entities: ComponentEntity[]
}

export type CosmeticKind =
  | 'scene'
  | 'decoration'
  | 'noggle'
  | 'ephemera'
  | 'sigil'
  | 'armor'
  | 'skin'
  | 'syandana'
  | 'emote'
  | 'stencil'
  | 'simulacrum'

export interface CosmeticEntity {
  id: string
  uniqueName: string | null
  kind: CosmeticKind
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  imageName: string | null
  imageUrl: string | null
  imageSource?: ImageSource
  tradable: boolean
  recipe: Recipe | null
  drops: NamedDrop[]
  dataSource: DataSource | 'official-dict'
}

export interface CosmeticsSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  entities: CosmeticEntity[]
}

export interface CurrencyEntity {
  id: string
  key: string
  uniqueName: string | null
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  imageUrl: string | null
  imageSource?: ImageSource
  resourceId?: string
  drops: NamedDrop[]
  dataSource: DataSource | 'official-dict'
}

export interface CurrenciesSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  entities: CurrencyEntity[]
}

export interface ConsumableEntity {
  id: string
  uniqueName: string | null
  kind: 'booster' | 'consumable'
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  durationDays: number | null
  iconUrl: string | null
  iconSource?: ImageSource
  drops: NamedDrop[]
  dataSource: DataSource | 'official-dict'
}

export interface ConsumablesSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  entities: ConsumableEntity[]
}

export interface RailjackPartEntity {
  id: string
  uniqueName: null
  key: string
  nameEn: string
  nameZh: string
  nameCn?: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn?: string
  house: 'Lavan' | 'Vidar' | 'Zetki' | null
  category: 'engine' | 'reactor' | 'plating' | 'shield' | 'weapon' | 'other'
  mark: 'I' | 'II' | 'III' | 'IV' | null
  imageUrl: null
  drops: NamedDrop[]
  dataSource: 'official-dict'
}

export interface RailjackSnapshot {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  sources: SourceRef[]
  entities: RailjackPartEntity[]
}

export type AnyJsonObject = Record<string, any>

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
