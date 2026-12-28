import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { AppLocale } from '@/lib/locale'
import type { WorldStateDto, WorldStateLang } from '@wfnexus/api-schema/worldstate'
export type * from '@wfnexus/api-schema/worldstate'

export function toWorldStateLang(locale: AppLocale): WorldStateLang {
  return locale === 'en-US' ? 'en' : 'zh-CN'
}

export async function fetchWorldState(lang: WorldStateLang): Promise<WorldStateDto> {
  const response = await http.get<WorldStateDto>('/api/v1/worldstate', {
    params: { realm: getActiveRealm(), platform: 'pc', lang },
  })
  return response.data
}
