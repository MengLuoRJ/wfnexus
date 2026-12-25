import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

export interface CatalogMeta {
  schemaVersion: 1
  realm: 'global' | 'cn'
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface FacetOption {
  key: string
  name: string
  count: number
}

export interface DropEntry {
  place: string
  rarityKey: string
  rarity: string
  chance: number
  source: string | null
  relicEra: string | null
  codexEntryId: string | null
}

export interface ItemSummary {
  id: string
  name: string
  categoryKey: string
  categoryName: string
  type: string
  typeName: string
  masteryReq: number | null
  masteryXp: number | null
  isPrime: boolean
  imageUrl: string | null
  dropCount: number
  hasRecipe: boolean
}

export interface ItemsListDto {
  meta: CatalogMeta
  filters: {
    q: string | null
    category: string | null
  }
  categories: FacetOption[]
  total: number
  page: number
  totalPages: number
  items: ItemSummary[]
}

export interface ItemStat {
  key: string
  label: string
  value: string
}

export interface ItemRecipe {
  credits: number | null
  buildTime: number | null
  items: {
    uniqueName: string
    name: string
    count: number
    iconUrl: string | null
  }[]
}

export interface ItemAbility {
  name: string
  description: string
}

export interface ItemEffect {
  rank: number
  text: string
}

export interface ItemDetail extends ItemSummary {
  nameEn: string
  description: string
  passive: string | null
  tradable: boolean
  marketSlug: string | null
  releaseDate: string | null
  stats: ItemStat[]
  damage: ItemStat[]
  abilities: ItemAbility[]
  effects: ItemEffect[]
  recipe: ItemRecipe | null
  drops: DropEntry[]
}

export interface ItemDetailDto {
  meta: CatalogMeta
  item: ItemDetail
}

export interface ModSummary {
  id: string
  name: string
  type: string
  typeName: string
  rarityKey: string | null
  rarity: string | null
  polarity: string | null
  polarityName: string | null
  baseDrain: number | null
  fusionLimit: number | null
  compatName: string | null
  isAugment: boolean
  imageUrl: string | null
  dropCount: number
}

export interface ModsListDto {
  meta: CatalogMeta
  filters: {
    q: string | null
    type: string | null
    polarity: string | null
    rarity: string | null
  }
  facets: {
    types: FacetOption[]
    polarities: FacetOption[]
    rarities: FacetOption[]
  }
  total: number
  page: number
  totalPages: number
  items: ModSummary[]
}

export interface ModDetail extends ModSummary {
  nameEn: string
  description: string
  tradable: boolean
  marketSlug: string | null
  effects: ItemEffect[]
  drops: DropEntry[]
}

export interface ModDetailDto {
  meta: CatalogMeta
  mod: ModDetail
}

export interface ResourceSummary {
  id: string
  uniqueName: string
  name: string
  nameEn: string
  nameZh: string
  type: string
  typeName: string
  typeNameEn: string
  typeNameZh: string
  imageUrl: string | null
  dropCount: number
}

export interface ResourcesListDto {
  meta: CatalogMeta
  filters: {
    q: string | null
    type: string | null
  }
  types: FacetOption[]
  total: number
  page: number
  totalPages: number
  items: ResourceSummary[]
}

export interface ResourceDetail extends ResourceSummary {
  description: string
  tradable: boolean
  marketSlug: string | null
  drops: DropEntry[]
}

export interface ResourceDetailDto {
  meta: CatalogMeta
  resource: ResourceDetail
}

export interface DropEntityRef {
  kind: 'item' | 'mod' | 'resource'
  id: string
}

export interface DropRow {
  item: string
  itemNameEn: string
  rarityKey: string
  rarity: string
  chance: number
  entity: DropEntityRef | null
}

export interface DropGroup {
  place: string
  dropCount: number
  drops: DropRow[]
}

export interface DropsListDto {
  meta: CatalogMeta
  filters: {
    q: string | null
    kind: DropsListKind | null
  }
  page: number
  totalPages: number
  totalGroups: number
  totalRows: number
  groups: DropGroup[]
}

export type DropsListKind = 'item-resource' | 'mod'

export type CatalogEntityKind = 'item' | 'resource'

export type ItemsResourcesGroup = 'arsenal' | 'items-resources'

export interface CatalogEntitySummary {
  kind: CatalogEntityKind
  id: string
  name: string
  nameEn: string
  categoryKey: string
  categoryName: string
  type: string
  typeName: string
  masteryReq: number | null
  masteryXp: number | null
  isPrime: boolean
  imageUrl: string | null
  dropCount: number
  hasRecipe: boolean
}

export interface ItemsResourcesListDto {
  meta: CatalogMeta
  filters: {
    q: string | null
    kind: CatalogEntityKind | null
    category: string | null
    group: ItemsResourcesGroup | null
    subtype: string | null
    variant: string | null
    maxMastery: number | null
  }
  facets: {
    kinds: FacetOption[]
    items: FacetOption[]
    resources: FacetOption[]
    subtypes: FacetOption[]
    variants: FacetOption[]
  }
  total: number
  page: number
  totalPages: number
  entries: CatalogEntitySummary[]
}

export interface ItemsResourcesListParams {
  q?: string
  kind?: CatalogEntityKind
  category?: string
  group?: ItemsResourcesGroup
  subtype?: string
  variant?: string
  maxMastery?: number
  page?: number
}

export interface ItemsListParams {
  q?: string
  category?: string
  page?: number
}

export interface ModsListParams {
  q?: string
  type?: string
  polarity?: string
  rarity?: string
  page?: number
}

export interface ResourcesListParams {
  q?: string
  type?: string
  page?: number
}

export interface DropsListParams {
  q?: string
  kind?: DropsListKind
  page?: number
}

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

function appendPage(params: Record<string, string>, page?: number): void {
  if (page && page > 1) params.page = String(page)
}

export async function fetchItems(
  lang: WorldStateLang,
  filters: ItemsListParams = {},
): Promise<ItemsListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.category) params.category = filters.category
  appendPage(params, filters.page)
  const response = await http.get<ItemsListDto>('/api/v1/items', { params })
  return response.data
}

export async function fetchItemDetail(lang: WorldStateLang, id: string): Promise<ItemDetailDto> {
  const response = await http.get<ItemDetailDto>(`/api/v1/items/${encodeURIComponent(id)}`, {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchMods(
  lang: WorldStateLang,
  filters: ModsListParams = {},
): Promise<ModsListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.type) params.type = filters.type
  if (filters.polarity) params.polarity = filters.polarity
  if (filters.rarity) params.rarity = filters.rarity
  appendPage(params, filters.page)
  const response = await http.get<ModsListDto>('/api/v1/mods', { params })
  return response.data
}

export async function fetchModDetail(lang: WorldStateLang, id: string): Promise<ModDetailDto> {
  const response = await http.get<ModDetailDto>(`/api/v1/mods/${encodeURIComponent(id)}`, {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchResources(
  lang: WorldStateLang,
  filters: ResourcesListParams = {},
): Promise<ResourcesListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.type) params.type = filters.type
  appendPage(params, filters.page)
  const response = await http.get<ResourcesListDto>('/api/v1/resources', { params })
  return response.data
}

export async function fetchResourceDetail(
  lang: WorldStateLang,
  id: string,
): Promise<ResourceDetailDto> {
  const response = await http.get<ResourceDetailDto>(
    `/api/v1/resources/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchDrops(
  lang: WorldStateLang,
  filters: DropsListParams = {},
): Promise<DropsListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.kind) params.kind = filters.kind
  appendPage(params, filters.page)
  const response = await http.get<DropsListDto>('/api/v1/drops', { params })
  return response.data
}

export async function fetchItemsResources(
  lang: WorldStateLang,
  filters: ItemsResourcesListParams = {},
): Promise<ItemsResourcesListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.kind) params.kind = filters.kind
  if (filters.category) params.category = filters.category
  if (filters.group) params.group = filters.group
  if (filters.subtype) params.subtype = filters.subtype
  if (filters.variant) params.variant = filters.variant
  if (filters.maxMastery !== undefined) params.maxMastery = String(filters.maxMastery)
  appendPage(params, filters.page)
  const response = await http.get<ItemsResourcesListDto>('/api/v1/items-resources', { params })
  return response.data
}
