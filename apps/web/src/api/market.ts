import { http } from './http'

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

export const marketKeys = {
  search: (q: string, realm: MarketRealm = 'global') => ['market', 'search', realm, q] as const,
  item: (slug: string, realm: MarketRealm) => ['market', 'item', slug, realm] as const,
  wmOrders: (
    slug: string,
    realm: MarketRealm,
    platform: MarketWmPlatform,
    crossplay: boolean,
  ) => ['market', 'wm-orders', slug, realm, platform, crossplay] as const,
  history: (slug: string, realm: MarketRealm, source: MarketSource) =>
    ['market', 'history', slug, realm, source] as const,
  player: (userId: string, realm: MarketRealm) => ['market', 'player', userId, realm] as const,
  presence: (realm: MarketRealm) => ['market', 'presence', realm] as const,
  meSummary: (realm: MarketRealm) => ['market', 'me', 'summary', realm] as const,
  meOrders: (realm: MarketRealm, status: string, page: number) =>
    ['market', 'me', 'orders', realm, status, page] as const,
  meTransactions: (realm: MarketRealm, page: number) =>
    ['market', 'me', 'transactions', realm, page] as const,
  meCredits: (realm: MarketRealm, page: number) =>
    ['market', 'me', 'credits', realm, page] as const,
}

export async function searchMarketItems(
  q: string,
  realm: MarketRealm = 'global',
  signal?: AbortSignal,
): Promise<MarketItemDto[]> {
  const { data } = await http.get<{ items: MarketItemDto[] }>('/api/v1/market/items/search', {
    params: { q, realm },
    signal,
  })
  return data.items
}

export async function fetchMarketItem(slug: string, realm: MarketRealm): Promise<MarketItemResponseDto> {
  const { data } = await http.get<MarketItemResponseDto>(`/api/v1/market/items/${encodeURIComponent(slug)}`, {
    params: { realm },
  })
  return data
}

export async function fetchWmOrders(
  slug: string,
  realm: MarketRealm,
  platform: MarketWmPlatform,
  crossplay: boolean,
): Promise<WmOrdersResponseDto> {
  const { data } = await http.get<WmOrdersResponseDto>(
    `/api/v1/market/items/${encodeURIComponent(slug)}/wm-orders`,
    { params: { realm, platform, crossplay: crossplay ? 'true' : 'false' } },
  )
  return data
}

export async function fetchMarketHistory(
  slug: string,
  realm: MarketRealm,
  source: MarketSource,
): Promise<MarketHistoryResponseDto> {
  const { data } = await http.get<MarketHistoryResponseDto>(
    `/api/v1/market/items/${encodeURIComponent(slug)}/history`,
    { params: { realm, source } },
  )
  return data
}

export async function fetchMarketPlayer(userId: string, realm: MarketRealm): Promise<MarketPlayerProfileDto> {
  const { data } = await http.get<MarketPlayerProfileDto>(
    `/api/v1/market/players/${encodeURIComponent(userId)}`,
    { params: { realm } },
  )
  return data
}

export async function giveMarketCredit(
  userId: string,
  realm: MarketRealm,
): Promise<{ realm: MarketRealm; userId: string; credit: number; credited: true; monthKey: string }> {
  const { data } = await http.post<{
    realm: MarketRealm
    userId: string
    credit: number
    credited: true
    monthKey: string
  }>(`/api/v1/market/players/${encodeURIComponent(userId)}/credit`, { realm })
  return data
}

export async function fetchMarketPresence(
  realm: MarketRealm,
): Promise<{ status: MarketPresenceStatus }> {
  const { data } = await http.get<{ status: MarketPresenceStatus }>('/api/v1/market/presence', {
    params: { realm },
  })
  return data
}

export async function updateMarketPresence(
  realm: MarketRealm,
  status: MarketPresenceStatus,
): Promise<{ status: MarketPresenceStatus }> {
  const { data } = await http.put<{ status: MarketPresenceStatus }>('/api/v1/market/presence', {
    realm,
    status,
  })
  return data
}

export async function fetchMarketProfile(realm: MarketRealm): Promise<MarketProfileDto> {
  const { data } = await http.get<MarketProfileDto>('/api/v1/market/profile', { params: { realm } })
  return data
}

export async function updateMarketProfile(realm: MarketRealm, gameName: string): Promise<MarketProfileDto> {
  const { data } = await http.put<MarketProfileDto>('/api/v1/market/profile', { realm, gameName })
  return data
}

export async function fetchMyMarketSummary(realm: MarketRealm): Promise<MarketMeSummaryDto> {
  const { data } = await http.get<MarketMeSummaryDto>('/api/v1/market/me/summary', { params: { realm } })
  return data
}

export async function fetchMyMarketOrders(
  realm: MarketRealm,
  status: string,
  page: number,
): Promise<PaginatedDto<MarketOrderDto>> {
  const { data } = await http.get<PaginatedDto<MarketOrderDto>>('/api/v1/market/me/orders', {
    params: { realm, status: status === 'all' ? undefined : status, page },
  })
  return data
}

export async function fetchMyMarketTransactions(
  realm: MarketRealm,
  page: number,
): Promise<PaginatedDto<MarketTransactionDto>> {
  const { data } = await http.get<PaginatedDto<MarketTransactionDto>>('/api/v1/market/me/transactions', {
    params: { realm, page },
  })
  return data
}

export async function fetchMyMarketCredits(
  realm: MarketRealm,
  page: number,
): Promise<PaginatedDto<MarketCreditDto>> {
  const { data } = await http.get<PaginatedDto<MarketCreditDto>>('/api/v1/market/me/credits', {
    params: { realm, page },
  })
  return data
}

export async function createMarketOrder(payload: MarketOrderInput): Promise<MarketOrderDto> {
  const { data } = await http.post<MarketOrderDto>('/api/v1/market/orders', payload)
  return data
}

export async function updateMarketOrder(
  orderId: string,
  payload: MarketOrderUpdateInput,
): Promise<MarketOrderDto> {
  const { data } = await http.patch<MarketOrderDto>(`/api/v1/market/orders/${orderId}`, payload)
  return data
}

export async function closeMarketOrder(orderId: string): Promise<MarketOrderDto> {
  const { data } = await http.post<MarketOrderDto>(`/api/v1/market/orders/${orderId}/close`)
  return data
}

export async function relistMarketOrder(orderId: string): Promise<MarketOrderDto> {
  const { data } = await http.post<MarketOrderDto>(`/api/v1/market/orders/${orderId}/relist`)
  return data
}

export async function completeMarketOrder(
  orderId: string,
  payload: CompleteOrderInput,
): Promise<{ order: MarketOrderDto; transaction: MarketTransactionDto }> {
  const { data } = await http.post<{ order: MarketOrderDto; transaction: MarketTransactionDto }>(
    `/api/v1/market/orders/${orderId}/complete`,
    payload,
  )
  return data
}
