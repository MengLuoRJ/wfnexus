import { http } from './http'
import { isOfflineSessionMode, recordOnlineIdentity } from '@/lib/offline/session'

export type Realm = 'global' | 'cn'

export type PlayerSpace = {
  id: string
  realm: Realm
  status: 'active' | 'coming_soon'
  binding: {
    status: 'unbound'
  }
}

export type MeUser = {
  id: string
  name: string
  nickname: string | null
  nicknameChangedAt: string | null
  nicknameNextChangeAt: string | null
  email: string
  emailVerified: boolean
  image: string | null
  role: string
  twoFactorEnabled: boolean
}

export type AccountDeletionInfo = {
  pending: boolean
  requestedAt: string | null
  scheduledDeleteAt: string | null
  deletedAt: string | null
  confirmation: {
    type: 'email' | 'nickname'
    value: string
  } | null
  graceDays: number
}

export type MeResponse = {
  user: MeUser
  spaces: PlayerSpace[]
  deletion: AccountDeletionInfo
}

export type NicknameUpdateResponse = {
  nickname: string
  nicknameChangedAt: string | null
  nicknameNextChangeAt: string | null
}

export async function fetchMe(): Promise<MeResponse> {
  const { data } = await http.get<MeResponse>('/api/v1/me')
  if (data?.user && !isOfflineSessionMode()) recordOnlineIdentity(data.user)
  return data
}

export async function updateNickname(nickname: string): Promise<NicknameUpdateResponse> {
  const { data } = await http.patch<NicknameUpdateResponse>('/api/v1/me/nickname', { nickname })
  return data
}
