import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  LibraryCollectionListDto,
  LibraryCollectionUpdateDto,
  LibraryCollectionUpdateInput,
  LibraryGlyphDetailDto,
  LibraryGlyphListDto,
  LibraryGlyphListParams,
  LibraryPaletteDetailDto,
  LibraryPaletteListDto,
  LibraryPaletteListParams,
  LibraryPaletteMatchDto,
  LibraryRealm,
  LibraryTitleDetailDto,
  LibraryTitleListDto,
  LibraryTitleListParams,
} from '@wfnexus/api-schema/library'
export type * from '@wfnexus/api-schema/library'

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchLibraryGlyphs(
  lang: WorldStateLang,
  params: LibraryGlyphListParams = {},
): Promise<LibraryGlyphListDto> {
  const query = baseParams(lang)
  const q = params.q?.trim()
  if (q) query.q = q
  if (params.group) query.group = params.group
  if (params.page && params.page > 1) query.page = String(params.page)
  const response = await http.get<LibraryGlyphListDto>('/api/v1/library/glyphs', {
    params: query,
  })
  return response.data
}

export async function fetchLibraryGlyphDetail(
  lang: WorldStateLang,
  id: string,
): Promise<LibraryGlyphDetailDto> {
  const response = await http.get<LibraryGlyphDetailDto>(
    `/api/v1/library/glyphs/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchLibraryPalettes(
  lang: WorldStateLang,
  params: LibraryPaletteListParams = {},
): Promise<LibraryPaletteListDto> {
  const query = baseParams(lang)
  const q = params.q?.trim()
  if (q) query.q = q
  const response = await http.get<LibraryPaletteListDto>('/api/v1/library/palettes', {
    params: query,
  })
  return response.data
}

export async function fetchLibraryPaletteDetail(
  lang: WorldStateLang,
  id: string,
): Promise<LibraryPaletteDetailDto> {
  const response = await http.get<LibraryPaletteDetailDto>(
    `/api/v1/library/palettes/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function matchLibraryPaletteColor(
  lang: WorldStateLang,
  color: string,
  limit = 12,
): Promise<LibraryPaletteMatchDto> {
  const response = await http.get<LibraryPaletteMatchDto>('/api/v1/library/palettes/match', {
    params: { ...baseParams(lang), color, limit: String(limit) },
  })
  return response.data
}

export async function fetchLibraryTitles(
  lang: WorldStateLang,
  params: LibraryTitleListParams = {},
): Promise<LibraryTitleListDto> {
  const query = baseParams(lang)
  const q = params.q?.trim()
  if (q) query.q = q
  if (params.tag) query.tag = params.tag
  if (params.affix) query.affix = params.affix
  if (params.page && params.page > 1) query.page = String(params.page)
  const response = await http.get<LibraryTitleListDto>('/api/v1/library/titles', {
    params: query,
  })
  return response.data
}

export async function fetchLibraryTitleDetail(
  lang: WorldStateLang,
  id: string,
): Promise<LibraryTitleDetailDto> {
  const response = await http.get<LibraryTitleDetailDto>(
    `/api/v1/library/titles/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export function libraryCollectionQueryKey(realm: LibraryRealm, userId: string) {
  return ['library', 'collection', realm, userId] as const
}

export async function fetchLibraryCollection(
  realm: LibraryRealm = getActiveRealm(),
): Promise<LibraryCollectionListDto> {
  const response = await http.get<LibraryCollectionListDto>('/api/v1/library/collection', {
    params: { realm },
  })
  return response.data
}

export async function updateLibraryCollection(
  input: LibraryCollectionUpdateInput,
): Promise<LibraryCollectionUpdateDto> {
  const response = await http.put<LibraryCollectionUpdateDto>('/api/v1/library/collection', {
    realm: input.realm ?? getActiveRealm(),
    kind: input.kind,
    itemId: input.itemId,
    owned: input.owned,
  })
  return response.data
}
