import type { GamedataLibraryModule } from '@/api/gamedata'

export const GAMEDATA_LIBRARY_MODULES: readonly GamedataLibraryModule[] = [
  'components',
  'cosmetics',
  'currencies',
  'consumables',
  'railjack',
]

export interface GamedataModuleMeta {
  labelKey: string
  icon: string
}

export const GAMEDATA_MODULE_META: Record<GamedataLibraryModule, GamedataModuleMeta> = {
  components: { labelKey: 'gamedata.moduleComponents', icon: 'i-tabler-components' },
  cosmetics: { labelKey: 'gamedata.moduleCosmetics', icon: 'i-tabler-shirt' },
  currencies: { labelKey: 'gamedata.moduleCurrencies', icon: 'i-tabler-coins' },
  consumables: { labelKey: 'gamedata.moduleConsumables', icon: 'i-tabler-flask' },
  railjack: { labelKey: 'gamedata.moduleRailjack', icon: 'i-tabler-rocket' },
}

export function isGamedataLibraryModule(value: unknown): value is GamedataLibraryModule {
  return (
    typeof value === 'string' && (GAMEDATA_LIBRARY_MODULES as readonly string[]).includes(value)
  )
}

export function gamedataDetailPath(module: GamedataLibraryModule, id: string): string {
  return `/gamedata/${module}/${encodeURIComponent(id)}`
}

export function formatGamedataChance(value: number): string {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${number.toFixed(2)}%`
}

const RARITY_KEYS: Record<string, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  legendary: 'Legendary',
}

export function normalizeDropRarityKey(rarity: string): string {
  return RARITY_KEYS[rarity.trim().toLowerCase()] ?? rarity
}
