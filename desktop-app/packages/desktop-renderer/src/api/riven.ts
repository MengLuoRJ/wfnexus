import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type { RivenOptionsDto, RivenRangeDto, RivenRangeParams } from '@wfnexus/api-schema/riven'
export type * from '@wfnexus/api-schema/riven'

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchRivenOptions(lang: WorldStateLang): Promise<RivenOptionsDto> {
  const response = await http.get<RivenOptionsDto>('/api/v1/riven/options', {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchRivenRange(
  lang: WorldStateLang,
  params: RivenRangeParams,
): Promise<RivenRangeDto> {
  const query: Record<string, string> = {
    ...baseParams(lang),
    weapon: params.weapon,
    shape: params.shape,
    rank: String(params.rank),
  }
  if (params.pos.length) query.pos = params.pos.join(',')
  if (params.neg) query.neg = params.neg
  const response = await http.get<RivenRangeDto>('/api/v1/riven/range', {
    params: query,
  })
  return response.data
}
