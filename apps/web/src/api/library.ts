import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

export type LibraryKind = 'glyph' | 'palette' | 'title'
export type LibraryRealm = 'global' | 'cn'

export interface LibraryMeta {
  schemaVersion: 1
  realm: LibraryRealm
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface LibraryFacetOption {
  key: string
  name: string
  count: number
}

export interface LibraryGlyphDrop {
  type: string
  location: string
  rarity: string
  chance: number | null
}

export interface LibraryGlyphSummary {
  id: string
  name: string
  nameEn: string
  group: string
  groupName: string
  imageUrl: string | null
  secret: boolean
  tradable: boolean
  excludedFromCodex: boolean
  dropCount: number
}

export interface LibraryGlyphSourceLink {
  type: string
  url: string
}

export interface LibraryGlyphDetail extends LibraryGlyphSummary {
  uniqueName: string
  description: string
  drops: LibraryGlyphDrop[]
  promoCode: string | null
  glyphWave: string | null
  sourceNote: string | null
  sourceLinks: LibraryGlyphSourceLink[]
  sourceLanguage: string | null
  currentlyPartnered: boolean | null
  alternateNames: string | null
}

export interface LibraryGlyphListDto {
  meta: LibraryMeta
  filters: {
    q: string | null
    group: string | null
  }
  groups: LibraryFacetOption[]
  total: number
  page: number
  totalPages: number
  items: LibraryGlyphSummary[]
}

export interface LibraryGlyphDetailDto {
  meta: LibraryMeta
  glyph: LibraryGlyphDetail
}

export interface LibraryPaletteSummary {
  id: string
  name: string
  nameEn: string
  description: string
  acquisition: string
  swatchCount: number
  preview: string[]
}

export interface LibraryPaletteListDto {
  meta: LibraryMeta
  total: number
  items: LibraryPaletteSummary[]
}

export interface LibraryPaletteColor {
  code: string
  hex: string
}

export interface LibraryPaletteDetail {
  id: string
  name: string
  nameEn: string
  description: string
  acquisition: string
  colors: LibraryPaletteColor[]
}

export interface LibraryPaletteDetailDto {
  meta: LibraryMeta
  palette: LibraryPaletteDetail
}

export interface LibraryPaletteMatch {
  paletteId: string
  paletteName: string
  paletteNameEn: string
  code: string
  hex: string
  distance: number
}

export interface LibraryPaletteMatchDto {
  meta: LibraryMeta
  query: {
    hex: string
    rgb: { r: number; g: number; b: number }
    lab: { l: number; a: number; b: number }
  }
  matches: LibraryPaletteMatch[]
}

export interface LibraryTitleTag {
  key: string
  name: string
}

export interface LibraryTitlePrice {
  currency: string
  currencyName: string
  iconUrl: string | null
  amount: number | null
  amountText: string
}

export interface LibraryTitleSummary {
  id: string
  name: string
  nameEn: string
  affix: string
  affixName: string
  titleTemplate: string
  titleTemplateEn: string
  tags: LibraryTitleTag[]
  hasRequirements: boolean
  priceCount: number
  excludedFromCodex: boolean
}

export interface LibraryTitleDetail extends LibraryTitleSummary {
  uniqueName: string
  titleTemplateZh: string | null
  requirements: string | null
  requirementsEn: string | null
  requirementsAuto: boolean
  price: LibraryTitlePrice[]
  wikiaUrl: string | null
  sourceAffix: string | null
  secret: boolean
}

export interface LibraryTitleListDto {
  meta: LibraryMeta
  filters: {
    q: string | null
    tag: string | null
    affix: string | null
  }
  facets: {
    tags: LibraryFacetOption[]
    affixes: LibraryFacetOption[]
  }
  total: number
  page: number
  totalPages: number
  items: LibraryTitleSummary[]
}

export interface LibraryTitleDetailDto {
  meta: LibraryMeta
  title: LibraryTitleDetail
}

export interface LibraryCollectionItem {
  kind: LibraryKind
  itemId: string
  updatedAt: string
}

export interface LibraryCollectionListDto {
  realm: LibraryRealm
  items: LibraryCollectionItem[]
  serverTime: string
}

export interface LibraryCollectionUpdateDto {
  record: {
    realm: LibraryRealm
    kind: LibraryKind
    itemId: string
    owned: boolean
    updatedAt: string | null
  }
}

export interface LibraryGlyphListParams {
  q?: string
  group?: string
  page?: number
}

export interface LibraryPaletteListParams {
  q?: string
}

export interface LibraryTitleListParams {
  q?: string
  tag?: string
  affix?: string
  page?: number
}

export interface LibraryCollectionUpdateInput {
  kind: LibraryKind
  itemId: string
  owned: boolean
  realm?: LibraryRealm
}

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
