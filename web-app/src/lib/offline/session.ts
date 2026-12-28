import { reactive } from 'vue'
import { cacheState, isOfflineNow, setNetworkOffline } from './cache'

export const OFFLINE_SESSION_MS = 60 * 24 * 60 * 60 * 1000
const STORAGE_KEY = 'wfnexus.offlineSession.v1'
const PENDING_LOGOUT_KEY = 'wfnexus.offlinePendingLogout.v1'

export interface OfflineIdentitySnapshot {
  id: string
  name: string
  email: string
  nickname: string | null
  image: string | null
  role: string
  emailVerified: boolean
  nicknameChangedAt: string | null
  nicknameNextChangeAt: string | null
  lastVerifiedAt: string
  expiresAt: string
  invalidated?: boolean
}

export const offlineSessionState = reactive<{
  ready: boolean
  snapshot: OfflineIdentitySnapshot | null
  now: number
  expired: boolean
  usingOfflineSession: boolean
  revalidating: boolean
}>({
  ready: false,
  snapshot: null,
  now: Date.now(),
  expired: false,
  usingOfflineSession: false,
  revalidating: false,
})

let started = false
let timer: number | undefined
const revalidationListeners = new Set<() => void | Promise<void>>()

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be unavailable in private mode.
  }
}

function refreshDerivedState(): void {
  const now = Date.now()
  offlineSessionState.now = now
  const snapshot = offlineSessionState.snapshot
  offlineSessionState.expired = Boolean(
    snapshot && Date.parse(snapshot.expiresAt) <= now,
  )
}

export function initOfflineSession(): void {
  if (offlineSessionState.ready) return
  const snapshot = readJson<OfflineIdentitySnapshot>(STORAGE_KEY)
  offlineSessionState.snapshot = snapshot
  offlineSessionState.ready = true
  refreshDerivedState()
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      setNetworkOffline(false)
      if (!offlineSessionState.expired) void revalidateOfflineSession(true)
    })
    window.addEventListener('offline', () => setNetworkOffline(true))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !offlineSessionState.expired) {
        void revalidateOfflineSession()
      }
    })
  }
  startOfflineReconnectLoop()
}

export function startOfflineReconnectLoop(): void {
  if (started || typeof window === 'undefined') return
  started = true
  void revalidateOfflineSession(true)
  timer = window.setInterval(() => {
    offlineSessionState.now = Date.now()
    refreshDerivedState()
    if (offlineSessionState.expired) return
    if (pendingLogout()) {
      void completePendingLogout()
      return
    }
    if (offlineSessionState.snapshot) void revalidateOfflineSession(isOfflineNow() || offlineSessionState.usingOfflineSession)
  }, 60_000)
}

export function pendingLogout(): boolean {
  try {
    return localStorage.getItem(PENDING_LOGOUT_KEY) === '1'
  } catch {
    return false
  }
}

function setPendingLogout(value: boolean): void {
  try {
    if (value) localStorage.setItem(PENDING_LOGOUT_KEY, '1')
    else localStorage.removeItem(PENDING_LOGOUT_KEY)
  } catch {
    // Ignore storage failures.
  }
}

function clearExpiredAccountData(previous: OfflineIdentitySnapshot | null, nextUserId: string, nowMs: number): void {
  if (!previous) return
  if (previous.id !== nextUserId) return
  if (Date.parse(previous.expiresAt) > nowMs) return
  void clearAccountOfflineData(previous.id)
}

export function recordOnlineIdentity(user: {
  id: string
  name?: string | null
  email?: string | null
  nickname?: string | null
  image?: string | null
  role?: string | null
  emailVerified?: boolean
  nicknameChangedAt?: string | null
  nicknameNextChangeAt?: string | null
}): void {
  const previous = offlineSessionState.snapshot
  const nowMs = Date.now()
  clearExpiredAccountData(previous, user.id, nowMs)
  const snapshot: OfflineIdentitySnapshot = {
    id: user.id,
    name: user.name ?? previous?.name ?? '',
    email: user.email ?? previous?.email ?? '',
    nickname: user.nickname ?? previous?.nickname ?? null,
    image: user.image ?? previous?.image ?? null,
    role: user.role ?? previous?.role ?? 'user',
    emailVerified: user.emailVerified ?? previous?.emailVerified ?? true,
    nicknameChangedAt: user.nicknameChangedAt ?? previous?.nicknameChangedAt ?? null,
    nicknameNextChangeAt: user.nicknameNextChangeAt ?? previous?.nicknameNextChangeAt ?? null,
    lastVerifiedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + OFFLINE_SESSION_MS).toISOString(),
    invalidated: false,
  }
  offlineSessionState.snapshot = snapshot
  offlineSessionState.usingOfflineSession = false
  offlineSessionState.ready = true
  setPendingLogout(false)
  writeJson(STORAGE_KEY, snapshot)
  refreshDerivedState()
}

export function getOfflineIdentity(): OfflineIdentitySnapshot | null {
  const snapshot = offlineSessionState.snapshot
  if (!snapshot || snapshot.invalidated) return null
  if (Date.parse(snapshot.expiresAt) <= Date.now()) return null
  return snapshot
}

export function markOfflineSessionUsed(): void {
  const snapshot = offlineSessionState.snapshot
  if (!snapshot || snapshot.invalidated) return
  if (Date.parse(snapshot.expiresAt) <= Date.now()) return
  offlineSessionState.usingOfflineSession = true
}

export function offlineAuthSessionFallback(): {
  user: Record<string, unknown>
  session: Record<string, unknown>
} | null {
  if (pendingLogout()) return null
  const identity = getOfflineIdentity()
  if (!identity) return null
  markOfflineSessionUsed()
  return {
    user: {
      id: identity.id,
      name: identity.name,
      email: identity.email,
      nickname: identity.nickname,
      image: identity.image,
      role: identity.role,
      emailVerified: identity.emailVerified,
      nicknameChangedAt: identity.nicknameChangedAt,
      nicknameNextChangeAt: identity.nicknameNextChangeAt,
    },
    session: {
      id: 'offline-session',
      userId: identity.id,
      expiresAt: identity.expiresAt,
      createdAt: identity.lastVerifiedAt,
      updatedAt: identity.lastVerifiedAt,
      token: '',
      ipAddress: '',
      userAgent: 'offline',
    },
  }
}

export function clearOfflineSession(): void {
  offlineSessionState.snapshot = null
  offlineSessionState.usingOfflineSession = false
  offlineSessionState.expired = false
  writeJson(STORAGE_KEY, null)
  setPendingLogout(false)
}

export async function exitExpiredOfflineSession(): Promise<void> {
  const snapshot = offlineSessionState.snapshot
  if (snapshot) await clearAccountOfflineData(snapshot.id)
  setPendingLogout(true)
  offlineSessionState.snapshot = null
  offlineSessionState.usingOfflineSession = false
  offlineSessionState.expired = false
  writeJson(STORAGE_KEY, null)
  await completePendingLogout()
}

export async function clearAccountOfflineData(userId: string): Promise<void> {
  const { idbDelete, idbKeys } = await import('./db')
  for (const store of ['personal', 'outbox'] as const) {
    const keys = await idbKeys(store)
    for (const key of keys) {
      if (key === userId || key.startsWith(`${userId}:`) || key.startsWith(`${userId}|`)) {
        await idbDelete(store, key)
      }
    }
  }
}

async function completePendingLogout(): Promise<void> {
  if (!pendingLogout()) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? ''
  try {
    const response = await fetch(`${base}/api/auth/sign-out`, {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json', 'X-WFN-Client': 'web' },
    })
    if (response.ok || response.status === 401) setPendingLogout(false)
  } catch {
    // Stay pending until the network is reachable again.
  }
}

export function onOfflineRevalidated(listener: () => void | Promise<void>): () => void {
  revalidationListeners.add(listener)
  return () => revalidationListeners.delete(listener)
}

export async function revalidateOfflineSession(forceSync = false): Promise<boolean> {
  if (offlineSessionState.revalidating) return false
  const snapshot = offlineSessionState.snapshot
  if (!snapshot || snapshot.invalidated) return false
  if (pendingLogout()) {
    await completePendingLogout()
    return false
  }
  if (offlineSessionState.expired) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  offlineSessionState.revalidating = true
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? ''
  try {
    const response = await fetch(`${base}/api/v1/me`, {
      credentials: 'include',
      headers: { Accept: 'application/json', 'X-WFN-Client': 'web' },
    })
    if (response.ok) {
      const payload = (await response.json()) as {
        user?: Parameters<typeof recordOnlineIdentity>[0]
      }
      if (payload.user) {
        const needSync = forceSync || cacheState.networkOffline || offlineSessionState.usingOfflineSession
        recordOnlineIdentity(payload.user)
        setNetworkOffline(false)
        if (needSync) {
          for (const listener of revalidationListeners) {
            try {
              await listener()
            } catch {
              // Sync listeners handle their own errors and keep local outbox data.
            }
          }
        }
        return true
      }
      return false
    }
    if (response.status === 401 || response.status === 403) {
      // Session was revoked or the device was removed: require a fresh login.
      offlineSessionState.snapshot = {
        ...snapshot,
        invalidated: true,
      }
      offlineSessionState.usingOfflineSession = false
      writeJson(STORAGE_KEY, offlineSessionState.snapshot)
      return false
    }
    return false
  } catch {
    setNetworkOffline(true)
    return false
  } finally {
    offlineSessionState.revalidating = false
  }
}

export function offlineSessionExpired(): boolean {
  refreshDerivedState()
  return offlineSessionState.expired
}

export function isOfflineSessionMode(): boolean {
  return cacheState.networkOffline || offlineSessionState.usingOfflineSession || isOfflineNow()
}

export function stopOfflineReconnectLoop(): void {
  if (timer !== undefined) {
    clearInterval(timer)
    timer = undefined
  }
  started = false
}
