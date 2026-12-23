import { http } from './http'

export type Realm = 'global' | 'cn'

export type PlayerSpace = {
  id: string
  realm: Realm
  status: 'active' | 'coming_soon'
  binding: {
    status: 'unbound'
  }
}

export type MeResponse = {
  user: {
    id: string
    name: string
    nickname: string | null
    email: string
    emailVerified: boolean
    image: string | null
    role: string
    twoFactorEnabled: boolean
  }
  spaces: PlayerSpace[]
}

export async function fetchMe(): Promise<MeResponse> {
  const { data } = await http.get<MeResponse>('/api/v1/me')
  return data
}
