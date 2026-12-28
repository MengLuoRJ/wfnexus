import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  InvigorationDeleteResult,
  InvigorationOptions,
  InvigorationRecord,
  InvigorationRecordInput,
  InvigorationRecords,
  InvigorationResult,
} from '@wfnexus/api-schema/invigoration'
export type * from '@wfnexus/api-schema/invigoration'

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchInvigorationOptions(lang: WorldStateLang): Promise<InvigorationOptions> {
  const response = await http.get<InvigorationOptions>('/api/v1/invigoration/options', {
    params: baseParams(lang),
  })
  return response.data
}

export interface InvigorationComputeParams {
  name: string
  prev?: string[]
  observed?: string[]
  peek?: boolean
}

export async function fetchInvigoration(
  lang: WorldStateLang,
  params: InvigorationComputeParams,
): Promise<InvigorationResult> {
  const query: Record<string, string> = { ...baseParams(lang), name: params.name }
  if (params.observed?.length) query.observed = params.observed.join(',')
  else if (params.prev?.length) query.prev = params.prev.join(',')
  if (params.peek) query.peek = '1'
  const response = await http.get<InvigorationResult>('/api/v1/invigoration', { params: query })
  return response.data
}

export async function fetchInvigorationRecords(lang: WorldStateLang): Promise<InvigorationRecords> {
  const response = await http.get<InvigorationRecords>('/api/v1/invigoration/records', {
    params: { realm: getActiveRealm(), lang },
  })
  return response.data
}

export async function putInvigorationRecord(
  input: InvigorationRecordInput,
): Promise<InvigorationRecord> {
  const response = await http.put<InvigorationRecord>('/api/v1/invigoration/records', {
    ...input,
    realm: input.realm ?? getActiveRealm(),
  })
  return response.data
}

export async function deleteInvigorationRecord(
  playerName: string,
): Promise<InvigorationDeleteResult> {
  const response = await http.delete<InvigorationDeleteResult>('/api/v1/invigoration/records', {
    params: { realm: getActiveRealm(), name: playerName },
  })
  return response.data
}
