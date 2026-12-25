/**
 * Public API contract types for the `library` module.
 * Generated from wfnexus-server/src/public-api/library.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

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
