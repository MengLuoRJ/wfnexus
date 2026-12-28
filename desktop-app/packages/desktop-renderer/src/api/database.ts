import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  DropsListDto,
  DropsListParams,
  ItemDetailDto,
  ItemsListDto,
  ItemsListParams,
  ItemsResourcesListDto,
  ItemsResourcesListParams,
  ModDetailDto,
  ModsListDto,
  ModsListParams,
  ResourceDetailDto,
  ResourcesListDto,
  ResourcesListParams,
} from '@wfnexus/api-schema/database'
export type * from '@wfnexus/api-schema/database'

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
