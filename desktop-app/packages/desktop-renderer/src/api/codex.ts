import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  CodexCategoriesDto,
  CodexEntryDetailDto,
  CodexListDto,
  CodexListParams,
  CodexProgressListDto,
  CodexProgressResponseDto,
  CodexProgressUpsertInput,
} from '@wfnexus/api-schema/codex'
export type * from '@wfnexus/api-schema/codex'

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

export async function fetchCodexCategories(lang: WorldStateLang): Promise<CodexCategoriesDto> {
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
