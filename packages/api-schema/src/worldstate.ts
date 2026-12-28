/**
 * Public API contract types for the `worldstate` module.
 * Generated from wfnexus-server/src/public-api/worldstate.ts — do not edit by hand.
 */

export type WorldStateLang = 'zh-CN' | 'en'

export type WorldStateRealm = 'global' | 'cn'

export type WorldStatePlatform = 'pc'

export type BountyHubId =
  | 'cetus'
  | 'solaris'
  | 'entrati'
  | 'zariman'
  | 'entratiLab'
  | 'hex'
  | 'fornaxCasino'
  | 'fornaxDocks'
  | 'fornaxJunkyard'

export interface WorldStateMeta {
  schemaVersion: 1
  realm: WorldStateRealm
  platform: WorldStatePlatform
  lang: WorldStateLang
  generatedAt: string
  expiresAt: string
  stale: boolean
  serverTime: string
  source: 'upstream' | 'stale-cache'
}

export interface WorldClock {
  time: string
  buildLabel: string
  dailyReset: string
  weeklyReset: string
}

export interface Cycle {
  id: string
  state: string
  stateKey: string
  activation: string
  expiry: string
  isDay?: boolean
  isWarm?: boolean
  isCorpus?: boolean
}

export interface DuviriChoice {
  category: string
  categoryKey: string
  choices: string[]
}

export interface DuviriCycle extends Cycle {
  choices: DuviriChoice[]
}

export interface WorldCycles {
  earth: Cycle
  cetus: Cycle
  vallis: Cycle
  cambion: Cycle
  zariman: Cycle
  duviri: DuviriCycle
}

export interface SortieMission {
  node: string
  nodeKey: string
  missionType: string
  missionTypeKey: string
  minEnemyLevel?: number | null
  maxEnemyLevel?: number | null
  modifier?: string
  modifierDescription?: string
}

export interface RewardModMeta {
  nameEn: string
  nameZh: string
  imageUrl: string | null
  rarityKey: string | null
  polarity: string | null
  baseDrain: number | null
  fusionLimit: number | null
  compatName: string | null
  typeName: string | null
}

export interface DropReward {
  name: string
  rarity: string
  chance: number
  iconUrl?: string | null
  mod?: RewardModMeta | null
}

export interface ArbitrationExchangeItem {
  id: string
  name: string
  kind: 'mod' | 'item'
  imageUrl: string | null
  mod: RewardModMeta | null
  cost: number
}

export interface ArbitrationExchange {
  items: ArbitrationExchangeItem[]
}

export interface ArchonShard {
  name: string
  tauforgedName: string
  tauforgedChance: number
}

export interface Sortie {
  id: string
  activation: string
  expiry: string
  rewardPool: string
  boss: string | null
  faction: string
  factionKey: string
  missions: SortieMission[]
  rewards: DropReward[]
  archonShard?: ArchonShard | null
}

export interface Arbitration {
  nodeKey: string
  node: string
  missionType: string
  missionTypeKey: string
  faction: string
  factionKey: string
  activation: string
  expiry: string
}

export interface ArbitrationScheduleEntry extends Arbitration {
  active: boolean
}

export interface BountyRotation {
  rotation: string
  drops: DropReward[]
}

export interface BountyJob {
  id: string
  name: string
  description: string | null
  minLevel: number
  maxLevel: number
  expiry: string
  jobType?: string
  nodeKey?: string
  nodeName?: string
  nodeMissionType?: string
  challengeKey?: string
  allyName?: string | null
  steelPathBonus?: number
  isVault?: boolean
  locationTag?: string | null
  masteryReq?: number | null
  endless?: boolean
  stageStandings: number[]
  rewards: BountyRotation[]
}

export interface BountyGroup {
  hubId: BountyHubId
  kind: 'official' | 'generated'
  activation: string | null
  expiry: string
  rotationKey: string
  jobs: BountyJob[]
}

export interface VoidTraderItem {
  name: string
  uniqueName: string
  ducats: number
  credits: number
  regalAya?: number
  aya?: number
  iconUrl: string | null
}

export interface VoidTrader {
  id: string
  character: string
  location: string
  activation: string
  expiry: string
  active: boolean
  inventory: VoidTraderItem[]
}

export interface PrimeVaultRotation {
  featuredName: string
  featuredUniqueName: string
  previewAt: string | null
  expiresAt: string
}

export interface PrimeVaultTrader extends VoidTrader {
  evergreenInventory: VoidTraderItem[]
  primeLegendsInventory: VoidTraderItem[]
  nextRotation: PrimeVaultRotation | null
}

export interface FlashSale {
  id: string
  item: string
  uniqueName: string
  discount: number | null
  originalPrice?: number | null
  creditsPrice: number | null
  premiumPrice: number | null
  activation: string
  expiry: string
}

export type ShopWeaponElement =
  | 'impact'
  | 'heat'
  | 'cold'
  | 'electricity'
  | 'toxin'
  | 'magnetic'
  | 'radiation'

export interface ShopWeapon {
  uniqueName: string
  name: string
  nameEn: string
  category: string
  iconUrl: string | null
  element?: ShopWeaponElement
  bonus?: number
}

export interface RotatingShop {
  id: 'ergoGlast' | 'eleanor'
  activation: string
  expiry: string
  rotationDays: number
  batch: 'A' | 'B' | null
  currencyKey?: 'corruptedHolokey' | 'liveHeartcell'
  unitPrice?: number
  currencyIconUrl?: string | null
  weapons: ShopWeapon[]
}

export interface DarvoDeal {
  id: string
  item: string
  uniqueName: string
  activation: string
  expiry: string
  originalPrice: number
  salePrice: number
  discount: number
  total: number
  sold: number
  remaining: number
}

export interface NightwaveChallenge {
  id: string
  title: string
  description: string
  reputation: number
  isDaily: boolean
  isElite: boolean
  isPermanent: boolean
  activation: string | null
  expiry: string | null
}

export interface Nightwave {
  id: string
  season: number | null
  tag: string | null
  phase: number | null
  activation: string | null
  expiry: string | null
  activeChallenges: NightwaveChallenge[]
}

export interface SteelPathReward {
  name: string
  cost: number
  iconUrl?: string | null
  mod?: RewardModMeta | null
}

export interface IncursionNode {
  nodeKey: string
  nodeName: string
  missionType: string
}

export interface Incursions {
  activation: string
  expiry: string
  nodes: IncursionNode[]
}

export interface SteelPath {
  activation: string
  expiry: string
  currentReward: SteelPathReward | null
  rotation: SteelPathReward[]
  evergreens: SteelPathReward[]
  incursions: Incursions | null
}

export interface ArchimedeaDeviation {
  key: string
  name: string
  description: string
}

export interface ArchimedeaRisk {
  key: string
  name: string
  description: string
  isHard: boolean
}

export interface ArchimedeaPersonalModifier {
  key: string
  name: string
  description: string
}

export interface ArchimedeaMission {
  faction: string
  factionKey: string
  missionType: string
  missionTypeKey: string
  deviation: ArchimedeaDeviation | null
  risks: ArchimedeaRisk[]
}

export interface ArchimedeaRewardStep {
  threshold: string
  tier: string
  items: string[]
  itemIcons?: (string | null)[]
}

export interface Archimedea {
  id: string
  typeId: 'deep' | 'temporal' | 'other'
  typeKey: string
  activation: string
  expiry: string
  personalModifiers: ArchimedeaPersonalModifier[]
  missions: ArchimedeaMission[]
  rewards: ArchimedeaRewardStep[]
}

export interface SyndicateMissionNode {
  nodeKey: string
  nodeName: string
  missionType: string
  minEnemyLevel: number | null
  maxEnemyLevel: number | null
  standing: number | null
}

export interface SyndicateMission {
  id: string
  syndicate: string
  syndicateKey: string
  activation: string | null
  expiry: string
  nodes: SyndicateMissionNode[]
}

export interface DescendiaKeyedItem {
  key: string
  name: string
}

export interface DescendiaChallenge {
  index: number
  typeKey: string
  type: string
  challengeKey: string
  challenge: string
  level: string
  specs: DescendiaKeyedItem[]
  auras: DescendiaKeyedItem[]
}

export interface DescendiaRewardGroup {
  infernums: string
  tier: string
  items: string[]
  itemIcons?: (string | null)[]
}

export interface DescendiaRewards {
  normal: DescendiaRewardGroup[]
  steelPath: DescendiaRewardGroup[]
}

export interface Descendia {
  id: string
  seed: number
  activation: string | null
  expiry: string | null
  challenges: DescendiaChallenge[]
  rewards: DescendiaRewards
}

export interface RewardItem {
  name: string
  count: number
  uniqueName: string | null
  iconUrl: string | null
}

export interface Alert {
  id: string
  activation: string
  expiry: string
  description: string
  node: string
  nodeKey: string
  missionType: string
  missionTypeKey: string
  faction: string
  factionKey: string
  minEnemyLevel: number
  maxEnemyLevel: number
  maxWaveNum?: number | null
  tag?: string | null
  rewards: {
    items: RewardItem[]
    credits: number
  }
}

export interface InvasionSide {
  faction: string
  factionKey: string
  rewards: {
    items: RewardItem[]
    credits: number
  }
}

export interface Invasion {
  id: string
  activation: string
  expiry: string | null
  node: string
  nodeKey: string
  missionType: string
  missionTypeKey: string
  description: string
  attacker: InvasionSide
  defender: InvasionSide
  completion: number
  requiredRuns: number
  count: number
  completed: boolean
}

export interface WorldEvent {
  id: string
  activation: string | null
  expiry: string | null
  description: string
  node: string | null
  faction: string | null
  currentScore: number
  maximumScore: number
}

export interface Activity {
  id: string
  title: string
  link: string
  imageUrl: string | null
  date: string
  priority: boolean
  update: boolean
  primeAccess: boolean
  stream: boolean
  category: 'update' | 'primeAccess' | 'stream' | 'event'
}

export interface SentientOutpost {
  id: string
  active: boolean
  activation: string | null
  expiry: string | null
  node: string
  faction: string
  missionType: string
}

export type CalendarEventType = 'challenge' | 'reward' | 'upgrade' | 'plot' | 'other'

export interface CalendarEvent {
  type: CalendarEventType
  typeKey: string
  title: string
  description: string | null
  uniqueName: string | null
  iconUrl: string | null
  dialogueName: string | null
  dialogueConvo: string | null
  memberKey: string | null
  member: string | null
  memberIconUrl: string | null
}

export interface CalendarDay {
  day: number
  date: string
  events: CalendarEvent[]
}

export interface CalendarSeason {
  seasonKey: string
  season: string
  yearIteration: number
  activation: string
  expiry: string
  active: boolean
  months: number[]
  days: CalendarDay[]
}

export interface Calendar {
  seasons: CalendarSeason[]
}

export interface ClanWeeklyReward {
  pointsRequired: number | null
  name: string
  uniqueName: string
  count: number | null
  isClaimed: boolean
  iconUrl: string | null
}

export interface ClanWeeklyWeek {
  week: number | null
  bonusRegion: string
  regionUniqueName: string
  rewards: ClanWeeklyReward[]
}

export interface ClanWeekly {
  weeks: ClanWeeklyWeek[]
  updatedAt: string | null
  expiresAt: string | null
}

export interface GlobalUpgrade {
  id: string
  upgradeKey: string
  upgrade: string
  operationKey: string
  operation: string
  operationSymbol: string
  value: number
  activation: string | null
  expiry: string | null
}

export interface ConstructionProgress {
  fomorianProgress: number
  razorbackProgress: number
  unknownProgress: number
}

export interface ConstructionProject {
  id: string
  tag: string
  name: string
  nodeKey: string
  node: string
  activation: string | null
  tasks: string[]
  tooltips: string[]
}

export interface ConclaveChallenge {
  id: string
  categoryKey: string
  category: string
  title: string
  description: string
  mode: string
  amount: number
  standing: number
  isDaily: boolean
  isRoot: boolean
  activation: string | null
  expiry: string | null
}

export interface AcrithisShopPrice {
  uniqueName: string
  name: string
  iconUrl: string | null
  minCount: number | null
  maxCount: number | null
}

export interface AcrithisShopItem {
  uniqueName: string
  name: string
  iconUrl: string | null
  quantity: number
  purchaseLimit: number | null
  probability: number | null
  prices: AcrithisShopPrice[]
}

export interface AcrithisShopSection {
  key: string
  rotationHours: number | null
  durationMinHours: number | null
  durationMaxHours: number | null
  pickCount: number | null
  poolSize: number
  randomizedPrice: boolean
  pricePool: AcrithisShopPrice[]
  items: AcrithisShopItem[]
}

export interface AcrithisShop {
  sourceVersion: string
  dataGeneratedAt: string
  sections: AcrithisShopSection[]
}

export interface WorldStateDto {
  meta: WorldStateMeta
  world: WorldClock
  cycles: WorldCycles
  sortie: Sortie | null
  archonHunt: Sortie | null
  syndicates: SyndicateMission[]
  arbitration: Arbitration | null
  arbitrationSchedule: ArbitrationScheduleEntry[]
  arbitrationExchange?: ArbitrationExchange
  bounties: BountyGroup[]
  voidTrader: VoidTrader | null
  vaultTrader: PrimeVaultTrader | null
  flashSales: FlashSale[]
  weaponShops: RotatingShop[]
  darvo: DarvoDeal | null
  nightwave: Nightwave | null
  steelPath: SteelPath | null
  archimedea: Archimedea[]
  descendia: Descendia | null
  clanWeekly: ClanWeekly
  alerts: Alert[]
  invasions: Invasion[]
  events: WorldEvent[]
  globalUpgrades: GlobalUpgrade[]
  constructionProgress: ConstructionProgress | null
  constructionProjects: ConstructionProject[]
  conclaveChallenges: ConclaveChallenge[]
  acrithisShop: AcrithisShop
  news: Activity[]
  sentientOutpost: SentientOutpost | null
  calendar: Calendar | null
}
