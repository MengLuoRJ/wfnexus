import type {
  RelicEra,
  RelicRewardSummary,
  RelicSummary,
  RelicVaultedFilter,
} from '@/api/relics'

export const RELIC_ERAS: RelicEra[] = ['lith', 'meso', 'neo', 'axi', 'requiem', 'vanguard']
export const RELIC_VAULTED_FILTERS: RelicVaultedFilter[] = ['all', 'unvaulted', 'vaulted']
export const RELIC_LOCATION_PREVIEW_LIMIT = 8

export function isRelicEra(value: unknown): value is RelicEra {
  return typeof value === 'string' && (RELIC_ERAS as string[]).includes(value)
}

export function isRelicVaultedFilter(value: unknown): value is RelicVaultedFilter {
  return value === 'all' || value === 'unvaulted' || value === 'vaulted'
}

export function formatChance(value: number): string {
  if (!Number.isFinite(value)) return '0%'
  const rounded = Math.round(value * 100) / 100
  return `${rounded}%`
}

export function formatChanceList(chances: number[]): string {
  return chances.map(formatChance).join(' / ')
}

export function matchedRewards(relic: RelicSummary, query: string): RelicRewardSummary[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  return relic.rewards.filter((reward) => reward.name.toLowerCase().includes(needle))
}

export function cardRewards(
  relic: RelicSummary,
  query: string,
  limit = 3,
): RelicRewardSummary[] {
  const matched = matchedRewards(relic, query)
  if (matched.length > 0) return matched
  return relic.rewards.slice(0, limit)
}

export function hiddenRewardCount(relic: RelicSummary, query: string, limit = 3): number {
  return Math.max(0, relic.rewards.length - cardRewards(relic, query, limit).length)
}

export function isMatchedReward(reward: RelicRewardSummary, query: string): boolean {
  const needle = query.trim().toLowerCase()
  return Boolean(needle) && reward.name.toLowerCase().includes(needle)
}

export type RarityColor = 'neutral' | 'info' | 'warning' | 'secondary'

export function rarityColor(rarityKey: string): RarityColor {
  switch (rarityKey) {
    case 'Uncommon':
      return 'info'
    case 'Rare':
      return 'warning'
    case 'Legendary':
      return 'secondary'
    default:
      return 'neutral'
  }
}
