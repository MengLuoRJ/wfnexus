/**
 * Public API contract types for the `codex` module.
 * Generated from wfnexus-server/src/public-api/codex.ts — do not edit by hand.
 */

import type { WorldStateLang } from './worldstate'

export type CodexCategory =
  | 'enemies'
  | 'fish'
  | 'conservation'
  | 'objects'
  | 'lore'
  | 'quests'

export interface CodexMeta {
  schemaVersion: 1
  realm: 'global' | 'cn'
  lang: WorldStateLang
  dataVersion: string
  dataGeneratedAt: string
  serverTime: string
  source: 'bundled-snapshot'
}

export interface CodexFacetOption {
  key: string
  name: string
  count: number
}

export interface CodexEntityRef {
  kind: 'item' | 'mod' | 'resource'
  id: string
}

export interface CodexDrop {
  name: string
  source: string | null
  rarityKey: string
  rarity: string
  chance: number
  entity: CodexEntityRef | null
}

export interface CodexEntrySummary {
  id: string
  category: CodexCategory
  categoryName: string
  group: string
  groupName: string
  name: string
  nameEn: string
  variant: string
  factionKey: string | null
  factionName: string | null
  overview: string
  imageUrl: string | null
  scansRequired: number | null
  secret: boolean
  tradable: boolean
  dropCount: number
}

export interface CodexStat {
  key: string
  label: string
  value: string
}

export interface CodexAffector {
  elementKey: string
  elementName: string
  modifier: number
}

export interface CodexResistance {
  typeKey: string
  typeName: string
  amount: number | null
  affectors: CodexAffector[]
}

export interface CodexEntryDetail extends CodexEntrySummary {
  description: string
  transmission: string | null
  stats: CodexStat[]
  resistances: CodexResistance[]
  drops: CodexDrop[]
}

export interface CodexListDto {
  meta: CodexMeta
  filters: {
    category: CodexCategory
    q: string | null
    faction: string | null
    group: string | null
  }
  categories: CodexFacetOption[]
  facets: {
    factions: CodexFacetOption[]
    groups: CodexFacetOption[]
  }
  total: number
  page: number
  totalPages: number
  items: CodexEntrySummary[]
}

export interface CodexEntryDetailDto {
  meta: CodexMeta
  entry: CodexEntryDetail
}

export interface CodexCategoriesDto {
  meta: CodexMeta
  total: number
  categories: CodexFacetOption[]
}

export interface CodexProgress {
  entryId: string
  realm: 'global' | 'cn'
  scannedCount: number
  unlocked: boolean
  updatedAt: string
}

export interface CodexProgressListDto {
  realm: 'global' | 'cn'
  items: CodexProgress[]
  serverTime: string
}

export interface CodexProgressResponseDto {
  progress: CodexProgress
}

export interface CodexListParams {
  category: CodexCategory
  q?: string
  faction?: string
  group?: string
  page?: number
}

export interface CodexProgressUpsertInput {
  entryId: string
  realm?: 'global' | 'cn'
  scannedCount?: number
  unlocked?: boolean
}
