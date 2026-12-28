import type { DropEntry } from '@/api/database'
import type {
  GamedataComponentKind,
  GamedataConsumableKind,
  GamedataCosmeticKind,
  GamedataDrop,
  GamedataEntityRef,
  GamedataRailjackCategory,
  GamedataRailjackHouse,
} from '@/api/gamedata'

export const GAMEDATA_MODULE_KEYS = [
  'components',
  'cosmetics',
  'currencies',
  'consumables',
  'railjack',
] as const

export type GamedataModuleKey = (typeof GAMEDATA_MODULE_KEYS)[number]

export const GAMEDATA_HOME_ICON = 'i-tabler-books'

export const GAMEDATA_MODULE_ICONS: Record<GamedataModuleKey, string> = {
  components: 'i-tabler-components',
  cosmetics: 'i-tabler-shirt',
  currencies: 'i-tabler-coins',
  consumables: 'i-tabler-flask',
  railjack: 'i-tabler-rocket',
}

export const GAMEDATA_COMPONENT_KINDS = ['aspect', 'part', 'blueprint'] as const
export const GAMEDATA_COSMETIC_KINDS = [
  'scene',
  'decoration',
  'noggle',
  'simulacrum',
  'syandana',
  'emote',
  'stencil',
  'armor',
  'skin',
  'sigil',
  'ephemera',
] as const
export const GAMEDATA_CONSUMABLE_KINDS = ['booster', 'consumable'] as const
export const GAMEDATA_RAILJACK_HOUSES = ['Lavan', 'Vidar', 'Zetki'] as const
export const GAMEDATA_RAILJACK_CATEGORIES = [
  'engine',
  'reactor',
  'plating',
  'shield',
  'weapon',
  'other',
] as const
export const GAMEDATA_RAILJACK_MARKS = ['I', 'II', 'III', 'IV'] as const
export const GAMEDATA_CURRENCY_KEYS = ['credits', 'endo', 'kuva', 'aya', 'hollars', 'bits'] as const

export type GamedataRailjackMarkValue = (typeof GAMEDATA_RAILJACK_MARKS)[number]
export type GamedataCurrencyKey = (typeof GAMEDATA_CURRENCY_KEYS)[number]

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

export function isGamedataModuleKey(value: unknown): value is GamedataModuleKey {
  return isOneOf(value, GAMEDATA_MODULE_KEYS)
}

export function parseComponentKind(value: unknown): GamedataComponentKind | null {
  return isOneOf(value, GAMEDATA_COMPONENT_KINDS) ? value : null
}

export function parseCosmeticKind(value: unknown): GamedataCosmeticKind | null {
  return isOneOf(value, GAMEDATA_COSMETIC_KINDS) ? value : null
}

export function parseConsumableKind(value: unknown): GamedataConsumableKind | null {
  return isOneOf(value, GAMEDATA_CONSUMABLE_KINDS) ? value : null
}

export function parseRailjackHouse(value: unknown): GamedataRailjackHouse {
  return isOneOf(value, GAMEDATA_RAILJACK_HOUSES) ? value : null
}

export function parseRailjackCategory(value: unknown): GamedataRailjackCategory | null {
  return isOneOf(value, GAMEDATA_RAILJACK_CATEGORIES) ? value : null
}

export function parseRailjackMark(value: unknown): GamedataRailjackMarkValue | null {
  return isOneOf(value, GAMEDATA_RAILJACK_MARKS) ? value : null
}

export function parseCurrencyKey(value: unknown): GamedataCurrencyKey | null {
  return isOneOf(value, GAMEDATA_CURRENCY_KEYS) ? value : null
}

export type GamedataEntityRouteTarget =
  | { name: 'gamedata-detail'; params: { module: GamedataModuleKey; id: string } }
  | { name: 'codex-item-detail'; params: { id: string } }
  | { name: 'codex-mod-detail'; params: { id: string } }
  | { name: 'codex-resource-detail'; params: { id: string } }
  | { name: 'relics'; query: { relic: string } }

export function gamedataEntityRoute(
  entity: GamedataEntityRef | null | undefined,
): GamedataEntityRouteTarget | null {
  if (!entity?.id) return null
  if (isGamedataModuleKey(entity.module)) {
    return {
      name: 'gamedata-detail',
      params: { module: entity.module, id: entity.id },
    }
  }
  if (entity.module === 'catalog') {
    switch (entity.kind) {
      case 'item':
        return { name: 'codex-item-detail', params: { id: entity.id } }
      case 'mod':
        return { name: 'codex-mod-detail', params: { id: entity.id } }
      case 'resource':
        return { name: 'codex-resource-detail', params: { id: entity.id } }
    }
  }
  if (entity.module === 'relics' && entity.kind === 'relic') {
    return { name: 'relics', query: { relic: entity.id } }
  }
  return null
}

export function gamedataDropsToEntries(drops: readonly GamedataDrop[]): DropEntry[] {
  return drops.map((drop) => ({
    place: drop.place,
    rarityKey: drop.rarity,
    rarity: drop.rarity,
    chance: drop.chance,
    source: null,
    relicEra: null,
    codexEntryId: null,
  }))
}

export const GAMEDATA_RECIPE_MAX_DEPTH = 6

export function canExpandGamedataRecipeComponent(
  entity: GamedataEntityRef | null | undefined,
  depth: number,
  ancestorIds: readonly string[],
): boolean {
  if (!entity || entity.module !== 'components' || !entity.id) return false
  if (depth >= GAMEDATA_RECIPE_MAX_DEPTH) return false
  return !ancestorIds.includes(entity.id)
}
