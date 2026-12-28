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

export function rarityClassName(rarityKey: string): string {
  switch (rarityKey) {
    case 'Uncommon':
      return 'rarity-uncommon'
    case 'Rare':
      return 'rarity-rare'
    case 'Legendary':
      return 'rarity-legendary'
    default:
      return 'rarity-common'
  }
}

const RELIC_ERA_ICONS: Record<string, string> = {
  lith: '/worldstate/relics/era-lith.webp',
  meso: '/worldstate/relics/era-meso.webp',
  neo: '/worldstate/relics/era-neo.webp',
  axi: '/worldstate/relics/era-axi.webp',
  requiem: '/worldstate/relics/era-requiem.webp',
  vanguard: '/worldstate/relics/era-vanguard.webp',
}

const RELIC_ERA_CLASSES = new Set([
  'lith',
  'meso',
  'neo',
  'axi',
  'requiem',
  'omnia',
  'vanguard',
])

export function relicEraIconUrl(era: string | null | undefined): string {
  return (era && RELIC_ERA_ICONS[era]) || '/worldstate/relics/era-generic.webp'
}

export function relicEraClassName(era: string | null | undefined): string {
  return `era-${era && RELIC_ERA_CLASSES.has(era) ? era : 'generic'}`
}

const RARITY_ICONS: Record<string, string> = {
  Common: '/worldstate/relics/rarity-common.webp',
  Uncommon: '/worldstate/relics/rarity-uncommon.webp',
  Rare: '/worldstate/relics/rarity-rare.webp',
  Legendary: '/worldstate/relics/rarity-legendary.webp',
}

export function rarityIconUrl(rarityKey: string): string | null {
  return RARITY_ICONS[rarityKey] ?? null
}
