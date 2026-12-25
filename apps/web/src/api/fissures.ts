import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type { FissuresDto } from '@wfnexus/api-schema/fissures'
export type * from '@wfnexus/api-schema/fissures'

export async function fetchFissures(lang: WorldStateLang): Promise<FissuresDto> {
  const response = await http.get<FissuresDto>('/api/v1/fissures', {
    params: { realm: getActiveRealm(), platform: 'pc', lang },
  })
  return response.data
}
