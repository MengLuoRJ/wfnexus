/**
 * Public API contract types for the `market` module.
 * Generated from wfnexus-server/src/public-api/market.ts — do not edit by hand.
 */

export type MarketRealm = 'global' | 'cn'

export type MarketSource = 'wfn' | 'wm'

export type MarketOrderType = 'sell' | 'buy'

export type MarketOrderStatus = 'active' | 'expired' | 'completed' | 'closed'

export type MarketPresenceStatus = 'online' | 'ingame' | 'offline'

export type MarketWmPlatform = 'pc' | 'ps4' | 'xbox' | 'switch' | 'mobile'

export type MarketItemGroup =
  | 'mod'
  | 'relic'
  | 'arcane'
  | 'sculpture'
  | 'set'
  | 'component'
  | 'prime'
  | 'equipment'
  | 'scene'
  | 'cosmetic'
  | 'misc'
  | 'other'

export interface MarketItemDto {
  id: string
  slug: string
  gameRef: string
  tags: string[]
  nameEn: string
  nameZh: string
  iconUrl: string | null
  maxRank: number | null
  bulkTradable: boolean
  subtypes: string[]
  maxAmberStars: number | null
  maxCyanStars: number | null
  vaulted: boolean
  ducats: number | null
  group: MarketItemGroup
  libraryRef: { kind: 'item' | 'mod' | 'resource'; id: string } | null
  modMeta: {
    rarityKey: string | null
    typeName: string
    baseDrain: number | null
    fusionLimit: number | null
    compatName: string | null
    polarity: string | null
    effectZh: string | null
    effectEn: string | null
  } | null
  rules: {
    requiresRank: boolean
    requiresSubtype: boolean
    requiresPerTrade: boolean
    requiresStars: boolean
  }
}

export interface MarketOrderOwnerDto {
  userId: string
  gameName: string
  credit: number
  status: MarketPresenceStatus
}

export interface MarketOrderDto {
  id: string
  realm: MarketRealm
  type: MarketOrderType
  itemKey: string
  itemNameZh: string
  itemNameEn: string
  iconUrl: string | null
  platinum: number
  quantity: number
  perTrade: number | null
  rank: number | null
  subtype: string | null
  amberStars: number | null
  cyanStars: number | null
  status: MarketOrderStatus
  expiresAt: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
  owner: MarketOrderOwnerDto
  isMine: boolean
}

export interface MarketTransactionsSummaryDto {
  windowDays: number
  count: number
  quantity: number
  averagePrice: number
  medianPrice: number
  lowestPrice: number
  highestPrice: number
}

export interface MarketItemResponseDto {
  item: MarketItemDto
  realm: MarketRealm
  ours: {
    sell: MarketOrderDto[]
    buy: MarketOrderDto[]
    total: { sell: number; buy: number }
    summary: {
      lowestSell: number | null
      highestBuy: number | null
      recentTrades: MarketTransactionsSummaryDto | null
    }
  }
  wm: {
    supported: boolean
    slug: string
  }
}

export interface WmOrderUserDto {
  id: string
  ingameName: string
  slug: string
  reputation: number
  platform: string
  crossplay: boolean
  locale: string
  status: 'online' | 'ingame' | 'offline'
  lastSeen: string | null
}

export interface WmOrderDto {
  id: string
  type: MarketOrderType
  platinum: number
  quantity: number
  perTrade: number | null
  rank: number | null
  charges: number | null
  subtype: string | null
  amberStars: number | null
  cyanStars: number | null
  createdAt: string
  updatedAt: string
  user: WmOrderUserDto
}

export interface WmOrdersResponseDto {
  item: MarketItemDto
  platform: MarketWmPlatform
  crossplay: boolean
  sell: WmOrderDto[]
  buy: WmOrderDto[]
  total: { sell: number; buy: number }
  summary: { lowestSell: number | null; highestBuy: number | null }
  meta: {
    source: 'warframe_market'
    updatedAt: string
    stale: boolean
    totalAvailable: number
  }
}

export interface MarketHistoryPoint {
  timestamp: string
  volume: number
  minPrice: number
  maxPrice: number
  avgPrice: number
  medianPrice: number
}

export interface WmHistoryPoint extends MarketHistoryPoint {
  openPrice: number | null
  closedPrice: number | null
  waPrice: number | null
  movingAvg: number | null
  donchTop: number | null
  donchBot: number | null
  modRank: number | null
  orderType: 'buy' | 'sell' | null
}

export interface WfnHistoryResponseDto {
  source: 'wfn'
  realm: MarketRealm
  itemKey: string
  points: MarketHistoryPoint[]
}

export interface WmHistoryResponseDto {
  source: 'wm'
  realm: 'global'
  slug: string
  points48h: WmHistoryPoint[]
  points90d: WmHistoryPoint[]
  live48h: WmHistoryPoint[]
  live90d: WmHistoryPoint[]
  ranks: number[]
  meta: {
    updatedAt: string
    stale: boolean
  }
}

export type MarketHistoryResponseDto = WfnHistoryResponseDto | WmHistoryResponseDto

export interface MarketProfileDto {
  realm: MarketRealm
  gameName: string | null
}

export interface MarketStatsDto {
  credit: number
  activeSell: number
  activeBuy: number
  activeOrders: number
  completedOrders: number
  completedQuantity: number
  soldVolume: number
  boughtVolume: number
}

export interface MarketMeSummaryDto {
  realm: MarketRealm
  profile: MarketProfileDto
  stats: MarketStatsDto
  limits: {
    maxActiveOrders: number
    activeOrdersRemaining: number
  }
}

export interface MarketPlayerProfileDto {
  userId: string
  realm: MarketRealm
  gameName: string | null
  credit: number
  status: MarketPresenceStatus
  stats: {
    activeSell: number
    activeBuy: number
    completedOrders: number
    completedQuantity: number
    soldVolume: number
    boughtVolume: number
  }
  viewer: {
    isSelf: boolean
    loggedIn: boolean
    canCredit: boolean
    alreadyCreditedThisMonth: boolean
    emailVerified: boolean
  }
}

export interface MarketTransactionDto {
  id: string
  orderId: string
  realm: MarketRealm
  itemKey: string
  itemNameZh: string
  itemNameEn: string
  iconUrl: string | null
  type: MarketOrderType
  platinum: number
  quantity: number
  total: number
  rank: number | null
  subtype: string | null
  amberStars: number | null
  cyanStars: number | null
  ownerGameName: string
  counterpartyGameName: string | null
  createdAt: string
}

export interface MarketCreditDto {
  id: string
  realm: MarketRealm
  monthKey: string
  createdAt: string
  from: {
    userId: string
    name: string
    gameName: string | null
  }
}

export interface PaginatedDto<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface MarketOrderInput {
  realm: MarketRealm
  type: MarketOrderType
  itemKey: string
  platinum: number
  quantity: number
  perTrade?: number | null
  rank?: number | null
  subtype?: string | null
  amberStars?: number | null
  cyanStars?: number | null
}

export type MarketOrderUpdateInput = Omit<MarketOrderInput, 'realm' | 'type' | 'itemKey'>

export interface CompleteOrderInput {
  quantity?: number
  counterpartyGameName?: string | null
}
