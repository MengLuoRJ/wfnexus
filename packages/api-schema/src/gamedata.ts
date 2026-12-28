/**
 * Public API contract types for the `gamedata` module.
 * Generated from wfnexus-server/src/public-api/gamedata.ts — do not edit by hand.
 */

import type { ApiRealm } from './common'
import type { WorldStateLang } from './worldstate'

export type GamedataModule =
  | 'catalog'
  | 'components'
  | 'cosmetics'
  | 'currencies'
  | 'consumables'
  | 'railjack'
  | 'relics'

export type GamedataEntityKind =
  | 'item'
  | 'mod'
  | 'resource'
  | 'component'
  | 'cosmetic'
  | 'currency'
  | 'consumable'
  | 'railjack'
  | 'relic'

export interface GamedataEntityRef {
  module: GamedataModule
  kind: GamedataEntityKind
  id: string
}

export interface GamedataDrop {
  place: string
  rarity: string
  chance: number
}

export interface GamedataMeta {
  schemaVersion: 1
  realm: ApiRealm
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'gamedata-codex'
}

export interface GamedataEntityBase {
  id: string
  uniqueName: string | null
  name: string
  nameEn: string
  nameZh: string
  nameCn: string | null
  description: string
  descriptionEn: string
  descriptionZh: string
  descriptionCn: string | null
  imageUrl: string | null
  imageSource: 'official' | 'wfcd' | null
  drops: GamedataDrop[]
}

export interface GamedataRecipeItem {
  uniqueName: string
  name: string
  nameEn: string
  nameZh: string
  nameCn: string | null
  count: number
  entity: GamedataEntityRef | null
}

export interface GamedataRecipe {
  credits: number | null
  buildTime: number | null
  items: GamedataRecipeItem[]
}

export type GamedataComponentKind = 'aspect' | 'part' | 'blueprint'

export interface GamedataComponent extends GamedataEntityBase {
  kind: GamedataComponentKind
  parent: GamedataEntityRef | null
  slot: string | null
  variant: string | null
  blueprintName: string | null
  recipe: GamedataRecipe | null
}

export type GamedataCosmeticKind =
  | 'scene'
  | 'decoration'
  | 'noggle'
  | 'simulacrum'
  | 'syandana'
  | 'emote'
  | 'stencil'
  | 'armor'
  | 'skin'
  | 'sigil'
  | 'ephemera'

export interface GamedataCosmetic extends GamedataEntityBase {
  kind: GamedataCosmeticKind
  tradable: boolean
}

export interface GamedataCurrency extends GamedataEntityBase {
  key: string
  resourceId: string | null
}

export type GamedataConsumableKind = 'booster' | 'consumable'

export interface GamedataConsumable extends GamedataEntityBase {
  kind: GamedataConsumableKind
  durationDays: number | null
}

export type GamedataRailjackCategory =
  | 'engine'
  | 'reactor'
  | 'plating'
  | 'shield'
  | 'weapon'
  | 'other'

export type GamedataRailjackMark = 'I' | 'II' | 'III' | 'IV' | null
export type GamedataRailjackHouse = 'Lavan' | 'Vidar' | 'Zetki' | null

export interface GamedataRailjackPart extends GamedataEntityBase {
  key: string
  house: GamedataRailjackHouse
  category: GamedataRailjackCategory
  mark: GamedataRailjackMark
}

export interface GamedataListParams {
  q?: string
  page?: number
}

export interface GamedataComponentsListParams extends GamedataListParams {
  kind?: GamedataComponentKind
  parentId?: string
  variant?: string
}

export interface GamedataCosmeticsListParams extends GamedataListParams {
  kind?: GamedataCosmeticKind
}

export interface GamedataCurrenciesListParams extends GamedataListParams {
  key?: string
}

export interface GamedataConsumablesListParams extends GamedataListParams {
  kind?: GamedataConsumableKind
}

export interface GamedataRailjackListParams extends GamedataListParams {
  house?: 'Lavan' | 'Vidar' | 'Zetki'
  category?: GamedataRailjackCategory
  mark?: 'I' | 'II' | 'III' | 'IV'
}

export interface GamedataFacetOption {
  key: string
  name: string
  count: number
}

export interface GamedataListDto<T, F = Record<string, unknown>> {
  meta: GamedataMeta
  filters: F
  facets?: GamedataFacetOption[]
  total: number
  page: number
  totalPages: number
  items: T[]
}

export interface GamedataDetailDto<T> {
  meta: GamedataMeta
  item: T
}

export type GamedataComponentsListDto = GamedataListDto<
  GamedataComponent,
  {
    q: string | null
    kind: GamedataComponentKind | null
    parentId: string | null
    variant: string | null
  }
>

export type GamedataComponentDetailDto = GamedataDetailDto<GamedataComponent>

export type GamedataCosmeticsListDto = GamedataListDto<
  GamedataCosmetic,
  {
    q: string | null
    kind: GamedataCosmeticKind | null
  }
>

export type GamedataCosmeticDetailDto = GamedataDetailDto<GamedataCosmetic>

export type GamedataCurrenciesListDto = GamedataListDto<
  GamedataCurrency,
  {
    q: string | null
    key: string | null
  }
>

export type GamedataCurrencyDetailDto = GamedataDetailDto<GamedataCurrency>

export type GamedataConsumablesListDto = GamedataListDto<
  GamedataConsumable,
  {
    q: string | null
    kind: GamedataConsumableKind | null
  }
>

export type GamedataConsumableDetailDto = GamedataDetailDto<GamedataConsumable>

export type GamedataRailjackListDto = GamedataListDto<
  GamedataRailjackPart,
  {
    q: string | null
    house: 'Lavan' | 'Vidar' | 'Zetki' | null
    category: GamedataRailjackCategory | null
    mark: 'I' | 'II' | 'III' | 'IV' | null
  }
>

export type GamedataRailjackDetailDto = GamedataDetailDto<GamedataRailjackPart>

export interface GamedataOverviewDto {
  meta: GamedataMeta
  counts: {
    components: number
    cosmetics: number
    currencies: number
    consumables: number
    railjack: number
    linkedDrops: number
    unlinkedDrops: number
  }
  modules: Array<{
    key: 'components' | 'cosmetics' | 'currencies' | 'consumables' | 'railjack'
    count: number
  }>
}
