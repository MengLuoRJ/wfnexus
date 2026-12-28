import axios from 'axios'
import type {
  MarketHistoryPoint,
  MarketItemDto,
  MarketOrderDto,
  MarketPresenceStatus,
  MarketRealm,
  MarketWmPlatform,
  WmOrderDto,
} from '@/api/market'

export interface MarketOrderRowModel {
  id: string
  userName: string
  userId?: string | null
  status: MarketPresenceStatus
  reputation: number
  price: number
  quantity: number
  rank: number | null
  rankSubLabel: string | null
  perTrade: number | null
  extraLabel: string | null
  platformLabel: string
  platformBadge: string | null
  timeLabel: string
  mine: boolean
  editable: boolean
}

export const MARKET_WM_PLATFORMS: MarketWmPlatform[] = ['pc', 'ps4', 'xbox', 'switch', 'mobile']

const SUBTYPE_ZH: Record<string, string> = {
  intact: '完好',
  exceptional: '卓越',
  flawless: '无瑕',
  radiant: '光辉',
  regular: '普通',
  atragraph: '融合',
  small: '小型',
  medium: '中型',
  large: '大型',
  basic: '基础',
  adorned: '装饰',
  magnificent: '华丽',
  blueprint: '蓝图',
  crafted: '成品',
  unrevealed: '未揭示',
  revealed: '已揭示',
}

export function subtypeLabel(subtype: string | null | undefined, locale: string): string | null {
  if (!subtype) return null
  if (locale.startsWith('zh')) return SUBTYPE_ZH[subtype] ?? subtype
  return subtype
}

export function formatMarketDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatMarketTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function itemDisplayName(
  item: Pick<MarketItemDto, 'nameZh' | 'nameEn'>,
  locale: string,
): string {
  return locale.startsWith('zh') ? item.nameZh : item.nameEn
}

function rankSuffix(rank: number | null | undefined): string {
  return rank !== null && rank !== undefined ? ` (Rank ${rank})` : ''
}

function quantitySuffix(quantity: number): string {
  return quantity > 1 ? ` x${quantity}` : ''
}

export interface WhisperTarget {
  realm: MarketRealm
  itemNameZh: string
  itemNameEn: string
  orderType: 'sell' | 'buy'
  platinum: number
  rank: number | null
  quantity: number
  counterpartyName: string
  brand: 'WFNexus' | 'warframe.market'
}

export function buildWhisperCode(target: WhisperTarget): string {
  const rank = rankSuffix(target.rank)
  const quantity = quantitySuffix(target.quantity)
  if (target.realm === 'cn') {
    const action = target.orderType === 'sell' ? '购买' : '出售'
    return `/w ${target.counterpartyName} 你好，我想${action}："${target.itemNameZh}"${rank}${quantity}，${target.platinum} 白金。(${target.brand})`
  }
  const action = target.orderType === 'sell' ? 'buy' : 'sell'
  return `/w ${target.counterpartyName} Hi! I want to ${action}: "${target.itemNameEn}"${rank}${quantity} for ${target.platinum} Platinum. (${target.brand})`
}

export function buildTradeAdCode(
  order: Pick<
    MarketOrderDto,
    'realm' | 'type' | 'itemNameZh' | 'itemNameEn' | 'platinum' | 'rank' | 'quantity'
  >,
): string {
  const rank = rankSuffix(order.rank)
  const quantity = quantitySuffix(order.quantity)
  if (order.realm === 'cn') {
    const prefix = order.type === 'sell' ? '出售' : '求购'
    return `【${prefix}】${order.itemNameZh}${rank}${quantity} ${order.platinum} 白金`
  }
  const prefix = order.type === 'sell' ? 'WTS' : 'WTB'
  return `${prefix} ${order.itemNameEn}${rank}${quantity} ${order.platinum}p`
}

export function buildOrderWhisperCode(order: MarketOrderDto): string {
  return buildWhisperCode({
    realm: order.realm,
    itemNameZh: order.itemNameZh,
    itemNameEn: order.itemNameEn,
    orderType: order.type,
    platinum: order.platinum,
    rank: order.rank,
    quantity: order.quantity,
    counterpartyName: order.owner.gameName,
    brand: 'WFNexus',
  })
}

export function buildWmWhisperCode(item: MarketItemDto, order: WmOrderDto): string {
  return buildWhisperCode({
    realm: 'global',
    itemNameZh: item.nameZh,
    itemNameEn: item.nameEn,
    orderType: order.type,
    platinum: order.platinum,
    rank: order.rank,
    quantity: order.quantity,
    counterpartyName: order.user.ingameName,
    brand: 'warframe.market',
  })
}

export function marketLinkForCodex(marketSlug: string | null | undefined, fallbackName: string) {
  if (marketSlug) {
    return { name: 'market-item', params: { slug: marketSlug } }
  }
  return { name: 'market-home', query: { q: fallbackName } }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function marketErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null
  const data = error.response?.data as { error?: { code?: string } } | undefined
  return data?.error?.code ?? null
}

export function marketErrorMessage(
  error: unknown,
  t: (key: string) => string,
  fallback?: string,
): string {
  const code = marketErrorCode(error)
  if (code) {
    const key = `market.errors.${code}`
    const message = t(key)
    if (message && message !== key) return message
  }
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: { message?: string } } | undefined
    if (data?.error?.message) return data.error.message
  }
  return fallback ?? t('market.errors.UNKNOWN')
}

export function medianOf(points: MarketHistoryPoint[]): number | null {
  if (points.length === 0) return null
  const sorted = [...points].map((point) => point.avgPrice).sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}
