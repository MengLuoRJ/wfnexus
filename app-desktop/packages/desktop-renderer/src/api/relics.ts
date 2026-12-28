import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type { RelicDetailDto, RelicsListDto, RelicsListParams } from '@wfnexus/api-schema/relics'
export type * from '@wfnexus/api-schema/relics'

export async function fetchRelics(
  lang: WorldStateLang,
  filters: RelicsListParams = {},
): Promise<RelicsListDto> {
  const params: Record<string, string> = { realm: getActiveRealm(), lang }
  const q = filters.q?.trim()
  if (q) params.q = q
  if (filters.era && filters.era !== 'all') params.era = filters.era
  if (filters.vaulted && filters.vaulted !== 'all') params.vaulted = filters.vaulted
  const response = await http.get<RelicsListDto>('/api/v1/relics', { params })
  return response.data
}

export async function fetchRelicDetail(lang: WorldStateLang, id: string): Promise<RelicDetailDto> {
  const response = await http.get<RelicDetailDto>(`/api/v1/relics/${encodeURIComponent(id)}`, {
    params: { realm: getActiveRealm(), lang },
  })
  return response.data
}
