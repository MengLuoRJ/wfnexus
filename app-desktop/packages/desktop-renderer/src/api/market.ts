import { http } from './http'
import type {
  MarketCreditDto,
  MarketHistoryResponseDto,
  MarketItemDto,
  MarketItemResponseDto,
  MarketMeSummaryDto,
  MarketOrderDto,
  MarketOrderInput,
  MarketOrderUpdateInput,
  MarketPlayerProfileDto,
  MarketPresenceStatus,
  MarketProfileDto,
  MarketRealm,
  MarketSource,
  MarketTransactionDto,
  MarketWmPlatform,
  PaginatedDto,
  WmOrdersResponseDto,
} from '@wfnexus/api-schema/market'
export type * from '@wfnexus/api-schema/market'

export const marketKeys = {
  search: (q: string, realm: MarketRealm = 'global') => ['market', 'search', realm, q] as const,
  item: (slug: string, realm: MarketRealm) => ['market', 'item', slug, realm] as const,
  wmOrders: (slug: string, realm: MarketRealm, platform: MarketWmPlatform, crossplay: boolean) =>
    ['market', 'wm-orders', slug, realm, platform, crossplay] as const,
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

export async function fetchMarketItem(
  slug: string,
  realm: MarketRealm,
): Promise<MarketItemResponseDto> {
  const { data } = await http.get<MarketItemResponseDto>(
    `/api/v1/market/items/${encodeURIComponent(slug)}`,
    {
      params: { realm },
    },
  )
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

export async function fetchMarketPlayer(
  userId: string,
  realm: MarketRealm,
): Promise<MarketPlayerProfileDto> {
  const { data } = await http.get<MarketPlayerProfileDto>(
    `/api/v1/market/players/${encodeURIComponent(userId)}`,
    { params: { realm } },
  )
  return data
}

export async function giveMarketCredit(
  userId: string,
  realm: MarketRealm,
): Promise<{
  realm: MarketRealm
  userId: string
  credit: number
  credited: true
  monthKey: string
}> {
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

export async function updateMarketProfile(
  realm: MarketRealm,
  gameName: string,
): Promise<MarketProfileDto> {
  const { data } = await http.put<MarketProfileDto>('/api/v1/market/profile', { realm, gameName })
  return data
}

export async function fetchMyMarketSummary(realm: MarketRealm): Promise<MarketMeSummaryDto> {
  const { data } = await http.get<MarketMeSummaryDto>('/api/v1/market/me/summary', {
    params: { realm },
  })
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
  const { data } = await http.get<PaginatedDto<MarketTransactionDto>>(
    '/api/v1/market/me/transactions',
    {
      params: { realm, page },
    },
  )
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
): Promise<{ order: MarketOrderDto; transaction: MarketTransactionDto }> {
  const { data } = await http.post<{ order: MarketOrderDto; transaction: MarketTransactionDto }>(
    `/api/v1/market/orders/${orderId}/complete`,
  )
  return data
}
