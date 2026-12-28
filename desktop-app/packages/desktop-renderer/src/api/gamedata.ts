import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  GamedataComponent,
  GamedataComponentDetailDto,
  GamedataComponentsListDto,
  GamedataComponentsListParams,
  GamedataConsumable,
  GamedataConsumableDetailDto,
  GamedataConsumablesListDto,
  GamedataConsumablesListParams,
  GamedataCosmetic,
  GamedataCosmeticDetailDto,
  GamedataCosmeticsListDto,
  GamedataCosmeticsListParams,
  GamedataCurrency,
  GamedataCurrencyDetailDto,
  GamedataCurrenciesListDto,
  GamedataCurrenciesListParams,
  GamedataOverviewDto,
  GamedataRailjackDetailDto,
  GamedataRailjackListDto,
  GamedataRailjackListParams,
  GamedataRailjackPart,
} from '@wfnexus/api-schema/gamedata'
export type * from '@wfnexus/api-schema/gamedata'

export type GamedataLibraryModule =
  | 'components'
  | 'cosmetics'
  | 'currencies'
  | 'consumables'
  | 'railjack'

export type GamedataLibraryEntity =
  | GamedataComponent
  | GamedataCosmetic
  | GamedataCurrency
  | GamedataConsumable
  | GamedataRailjackPart

export type GamedataLibraryListDto =
  | GamedataComponentsListDto
  | GamedataCosmeticsListDto
  | GamedataCurrenciesListDto
  | GamedataConsumablesListDto
  | GamedataRailjackListDto

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

function appendPage(params: Record<string, string>, page?: number): void {
  if (page && page > 1) params.page = String(page)
}

export async function fetchGamedataOverview(lang: WorldStateLang): Promise<GamedataOverviewDto> {
  const response = await http.get<GamedataOverviewDto>('/api/v1/gamedata/overview', {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchGamedataComponents(
  lang: WorldStateLang,
  filters: GamedataComponentsListParams = {},
): Promise<GamedataComponentsListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.kind) params.kind = filters.kind
  if (filters.parentId) params.parentId = filters.parentId
  if (filters.variant) params.variant = filters.variant
  appendPage(params, filters.page)
  const response = await http.get<GamedataComponentsListDto>('/api/v1/components', {
    params,
  })
  return response.data
}

export async function fetchGamedataComponentDetail(
  lang: WorldStateLang,
  id: string,
): Promise<GamedataComponentDetailDto> {
  const response = await http.get<GamedataComponentDetailDto>(
    `/api/v1/components/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchGamedataCosmetics(
  lang: WorldStateLang,
  filters: GamedataCosmeticsListParams = {},
): Promise<GamedataCosmeticsListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.kind) params.kind = filters.kind
  appendPage(params, filters.page)
  const response = await http.get<GamedataCosmeticsListDto>('/api/v1/cosmetics', {
    params,
  })
  return response.data
}

export async function fetchGamedataCosmeticDetail(
  lang: WorldStateLang,
  id: string,
): Promise<GamedataCosmeticDetailDto> {
  const response = await http.get<GamedataCosmeticDetailDto>(
    `/api/v1/cosmetics/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchGamedataCurrencies(
  lang: WorldStateLang,
  filters: GamedataCurrenciesListParams = {},
): Promise<GamedataCurrenciesListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.key) params.key = filters.key
  appendPage(params, filters.page)
  const response = await http.get<GamedataCurrenciesListDto>('/api/v1/currencies', {
    params,
  })
  return response.data
}

export async function fetchGamedataCurrencyDetail(
  lang: WorldStateLang,
  id: string,
): Promise<GamedataCurrencyDetailDto> {
  const response = await http.get<GamedataCurrencyDetailDto>(
    `/api/v1/currencies/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchGamedataConsumables(
  lang: WorldStateLang,
  filters: GamedataConsumablesListParams = {},
): Promise<GamedataConsumablesListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.kind) params.kind = filters.kind
  appendPage(params, filters.page)
  const response = await http.get<GamedataConsumablesListDto>('/api/v1/consumables', {
    params,
  })
  return response.data
}

export async function fetchGamedataConsumableDetail(
  lang: WorldStateLang,
  id: string,
): Promise<GamedataConsumableDetailDto> {
  const response = await http.get<GamedataConsumableDetailDto>(
    `/api/v1/consumables/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchGamedataRailjack(
  lang: WorldStateLang,
  filters: GamedataRailjackListParams = {},
): Promise<GamedataRailjackListDto> {
  const params = baseParams(lang)
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.house) params.house = filters.house
  if (filters.category) params.category = filters.category
  if (filters.mark) params.mark = filters.mark
  appendPage(params, filters.page)
  const response = await http.get<GamedataRailjackListDto>('/api/v1/railjack', {
    params,
  })
  return response.data
}

export async function fetchGamedataRailjackDetail(
  lang: WorldStateLang,
  id: string,
): Promise<GamedataRailjackDetailDto> {
  const response = await http.get<GamedataRailjackDetailDto>(
    `/api/v1/railjack/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchGamedataDetail(
  module: GamedataLibraryModule,
  lang: WorldStateLang,
  id: string,
): Promise<GamedataLibraryEntity> {
  switch (module) {
    case 'components':
      return (await fetchGamedataComponentDetail(lang, id)).item
    case 'cosmetics':
      return (await fetchGamedataCosmeticDetail(lang, id)).item
    case 'currencies':
      return (await fetchGamedataCurrencyDetail(lang, id)).item
    case 'consumables':
      return (await fetchGamedataConsumableDetail(lang, id)).item
    case 'railjack':
      return (await fetchGamedataRailjackDetail(lang, id)).item
  }
}
