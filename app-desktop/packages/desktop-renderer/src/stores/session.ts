import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  AuthRequestError,
  signInWithEmail,
  signOutWithToken,
  signUpWithEmail,
  verifyTwoFactorLogin,
} from '@/api/auth'
import { fetchMe, type MeResponse, type MeUser } from '@/api/me'
import { getHttpStatus, setHttpAuthToken } from '@/api/http'
import { ipcAuthClearToken, ipcAuthGetToken, ipcAuthSetToken } from '@/ipcs'

const CACHED_USER_KEY = 'wfnexus.desktop.user'
const SESSION_TOKEN_KEY = 'wfnexus.desktop.sessionToken'

function readCachedUser(): MeUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as MeUser
    return parsed && typeof parsed.id === 'string' ? parsed : null
  } catch {
    return null
  }
}

function cacheUser(user: MeUser | null): void {
  try {
    if (user) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(CACHED_USER_KEY)
  } catch {
    // Cache failures must not block sign-in.
  }
}

async function readStoredToken(): Promise<string | null> {
  if (window.wfnexus) {
    const result = await ipcAuthGetToken()
    return result.ok ? result.data.token : null
  }
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY)
  } catch {
    return null
  }
}

async function persistToken(token: string | null): Promise<void> {
  if (window.wfnexus) {
    const result = token ? await ipcAuthSetToken(token) : await ipcAuthClearToken()
    if (!result.ok) throw result.error
    return
  }
  try {
    if (token) sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    else sessionStorage.removeItem(SESSION_TOKEN_KEY)
  } catch {
    // Session storage may be disabled; the in-memory token still works for this session.
  }
}

export const useSessionStore = defineStore('session', () => {
  const status = ref<'loading' | 'guest' | 'authenticated'>('loading')
  const token = ref<string | null>(null)
  const me = ref<MeResponse | null>(null)
  const offlineProfile = ref(false)
  const user = computed<MeUser | null>(() => me.value?.user ?? null)
  const signedIn = computed(() => status.value === 'authenticated' && user.value !== null)
  const displayName = computed(() => {
    const current = user.value
    return current?.nickname || current?.name || ''
  })
  const isAdmin = computed(() => user.value?.role === 'admin')

  let initializePromise: Promise<void> | null = null

  async function loadMe(): Promise<MeResponse> {
    try {
      const response = await fetchMe()
      me.value = response
      offlineProfile.value = false
      cacheUser(response.user)
      return response
    } catch (error) {
      const cached = readCachedUser()
      if (getHttpStatus(error) === 401) {
        throw error
      }
      if (cached) {
        offlineProfile.value = true
        me.value = {
          user: cached,
          spaces: [],
          deletion: {
            pending: false,
            requestedAt: null,
            scheduledDeleteAt: null,
            deletedAt: null,
            confirmation: null,
            graceDays: 0,
          },
        }
        return me.value
      }
      throw error
    }
  }

  async function applyToken(nextToken: string): Promise<MeResponse> {
    await persistToken(nextToken)
    token.value = nextToken
    setHttpAuthToken(nextToken)
    const response = await loadMe()
    status.value = 'authenticated'
    return response
  }

  async function clearLocalSession(): Promise<void> {
    token.value = null
    me.value = null
    offlineProfile.value = false
    status.value = 'guest'
    setHttpAuthToken(null)
    cacheUser(null)
    try {
      await persistToken(null)
    } catch {
      // Clearing a missing or unwritable token file must not trap the UI in a signed-in state.
    }
  }

  function initialize(): Promise<void> {
    if (!initializePromise) {
      initializePromise = (async () => {
        const stored = await readStoredToken()
        if (!stored) {
          status.value = 'guest'
          return
        }
        token.value = stored
        setHttpAuthToken(stored)
        try {
          await loadMe()
          status.value = 'authenticated'
        } catch (error) {
          if (getHttpStatus(error) === 401) {
            await clearLocalSession()
          } else {
            status.value = 'guest'
          }
        }
      })()
    }
    return initializePromise
  }

  async function signIn(
    email: string,
    password: string,
  ): Promise<{ twoFactorToken: string } | { twoFactorToken: null }> {
    const response = await signInWithEmail({ email, password })
    if (response.twoFactorRedirect) {
      if (!response.twoFactorToken)
        throw new AuthRequestError(500, 'Missing two-factor challenge token', 'MISSING_2FA_TOKEN')
      return { twoFactorToken: response.twoFactorToken }
    }
    if (!response.token) throw new AuthRequestError(500, 'Missing session token', 'MISSING_TOKEN')
    await applyToken(response.token)
    return { twoFactorToken: null }
  }

  async function completeTwoFactor(
    method: 'totp' | 'backup',
    code: string,
    twoFactorToken: string,
  ): Promise<void> {
    const response = await verifyTwoFactorLogin({ method, code, twoFactorToken })
    if (!response.token) throw new AuthRequestError(500, 'Missing session token', 'MISSING_TOKEN')
    await applyToken(response.token)
  }

  async function signUp(name: string, email: string, password: string): Promise<void> {
    await signUpWithEmail({ name, email, password })
  }

  async function refreshMe(): Promise<void> {
    if (status.value !== 'authenticated') return
    try {
      await loadMe()
    } catch (error) {
      if (getHttpStatus(error) === 401) await clearLocalSession()
    }
  }

  async function signOut(): Promise<void> {
    const current = token.value
    if (current) {
      try {
        await signOutWithToken(current)
      } catch {
        // Local sign-out must still succeed when the server session is already gone or offline.
      }
    }
    await clearLocalSession()
  }

  function updateNickname(
    nickname: string,
    changedAt: string | null,
    nextChangeAt: string | null,
  ): void {
    if (!me.value) return
    me.value = {
      ...me.value,
      user: {
        ...me.value.user,
        nickname,
        nicknameChangedAt: changedAt,
        nicknameNextChangeAt: nextChangeAt,
      },
    }
    cacheUser(me.value.user)
  }

  return {
    status,
    token,
    me,
    user,
    signedIn,
    displayName,
    isAdmin,
    offlineProfile,
    initialize,
    signIn,
    completeTwoFactor,
    signUp,
    refreshMe,
    signOut,
    updateNickname,
    clearLocalSession,
  }
})
