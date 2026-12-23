import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'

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

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchCodexEntries(
  lang: WorldStateLang,
  params: CodexListParams,
): Promise<CodexListDto> {
  const query = baseParams(lang)
  query.category = params.category
  const q = params.q?.trim()
  if (q) query.q = q
  if (params.faction) query.faction = params.faction
  if (params.group) query.group = params.group
  if (params.page && params.page > 1) query.page = String(params.page)
  const response = await http.get<CodexListDto>('/api/v1/codex/entries', {
    params: query,
  })
  return response.data
}

export async function fetchCodexEntryDetail(
  lang: WorldStateLang,
  id: string,
): Promise<CodexEntryDetailDto> {
  const response = await http.get<CodexEntryDetailDto>(
    `/api/v1/codex/entries/${encodeURIComponent(id)}`,
    { params: baseParams(lang) },
  )
  return response.data
}

export async function fetchCodexCategories(
  lang: WorldStateLang,
): Promise<CodexCategoriesDto> {
  const response = await http.get<CodexCategoriesDto>('/api/v1/codex/categories', {
    params: baseParams(lang),
  })
  return response.data
}

export function codexProgressQueryKey(realm: 'global' | 'cn', userId: string) {
  return ['codex', 'progress', realm, userId] as const
}

export async function fetchCodexProgress(
  realm: 'global' | 'cn' = getActiveRealm(),
): Promise<CodexProgressListDto> {
  const response = await http.get<CodexProgressListDto>('/api/v1/codex/progress', {
    params: { realm },
  })
  return response.data
}

export async function upsertCodexProgress(
  input: CodexProgressUpsertInput,
): Promise<CodexProgressResponseDto> {
  const response = await http.put<CodexProgressResponseDto>('/api/v1/codex/progress', {
    realm: input.realm ?? getActiveRealm(),
    entryId: input.entryId,
    ...(input.scannedCount !== undefined ? { scannedCount: input.scannedCount } : {}),
    ...(input.unlocked !== undefined ? { unlocked: input.unlocked } : {}),
  })
  return response.data
}

export async function deleteCodexProgress(
  entryId: string,
  realm: 'global' | 'cn' = getActiveRealm(),
): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(
    `/api/v1/codex/progress/${encodeURIComponent(entryId)}`,
    { params: { realm } },
  )
  return response.data
}
