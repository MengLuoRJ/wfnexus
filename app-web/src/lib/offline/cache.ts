import { reactive } from 'vue'
import { getActiveRealm } from '@/lib/app-context'
import { getActiveContentLang } from '@/lib/app-context'
import { idbClear, idbGet, idbSet } from './db'

export type OfflineBoardId =
  | 'library'
  | 'relics'
  | 'codex'
  | 'catalog'
  | 'crafting'
  | 'riven'
  | 'components'
  | 'cosmetics'
  | 'currencies'
  | 'consumables'
  | 'railjack'
  | 'worldstate'
  | 'fissures'
  | 'news'

export interface OfflineBoardDef {
  id: OfflineBoardId
  packId?: string
  ttlMs: number
}

export const OFFLINE_BOARD_DEFS: OfflineBoardDef[] = [
  { id: 'library', packId: 'library', ttlMs: 7 * 86_400_000 },
  { id: 'relics', packId: 'relics', ttlMs: 7 * 86_400_000 },
  { id: 'codex', packId: 'codex', ttlMs: 7 * 86_400_000 },
  { id: 'catalog', packId: 'catalog', ttlMs: 7 * 86_400_000 },
  { id: 'crafting', packId: 'crafting', ttlMs: 7 * 86_400_000 },
  { id: 'riven', packId: 'riven', ttlMs: 7 * 86_400_000 },
  { id: 'components', packId: 'components', ttlMs: 7 * 86_400_000 },
  { id: 'cosmetics', packId: 'cosmetics', ttlMs: 7 * 86_400_000 },
  { id: 'currencies', packId: 'currencies', ttlMs: 7 * 86_400_000 },
  { id: 'consumables', packId: 'consumables', ttlMs: 7 * 86_400_000 },
  { id: 'railjack', packId: 'railjack', ttlMs: 7 * 86_400_000 },
  { id: 'worldstate', ttlMs: 30 * 60_000 },
  { id: 'fissures', ttlMs: 30 * 60_000 },
  { id: 'news', ttlMs: 24 * 60 * 60_000 },
]

export interface OfflineBoardMeta {
  board: OfflineBoardId
  realm: string
  lang: string
  version?: string
  savedAt: string
  expiresAt: string
  bytes?: number
}

export interface OfflineCacheMeta {
  enabled: boolean
  lastSuccessAt: string | null
  lastAttemptAt: string | null
  lastError: string | null
  boards: Record<string, OfflineBoardMeta>
}

const META_KEY = 'cache-state'

export const cacheState = reactive<{
  ready: boolean
  enabled: boolean
  updating: boolean
  successPulse: number
  lastSuccessAt: string | null
  lastAttemptAt: string | null
  lastError: string | null
  boards: Record<string, OfflineBoardMeta>
  networkOffline: boolean
  currentRealm: 'global' | 'cn'
  currentLang: 'zh-CN' | 'en'
}>({
  ready: false,
  enabled: false,
  updating: false,
  successPulse: 0,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  boards: {},
  networkOffline: false,
  currentRealm: 'global',
  currentLang: 'zh-CN',
})

let initPromise: Promise<void> | null = null
let refreshPromise: Promise<boolean> | null = null

export function boardKey(board: OfflineBoardId, realm: string, lang: string): string {
  return `${realm}:${lang}:${board}`
}

export function packKey(realm: string, lang: string, packId: string): string {
  return `${realm}:${lang}:${packId}`
}

export function boardDef(board: OfflineBoardId): OfflineBoardDef {
  return OFFLINE_BOARD_DEFS.find((entry) => entry.id === board)!
}

export function getBoardMeta(
  board: OfflineBoardId,
  realm = cacheState.currentRealm,
  lang = cacheState.currentLang,
): OfflineBoardMeta | null {
  return cacheState.boards[boardKey(board, realm, lang)] ?? null
}

export function isBoardStale(meta: OfflineBoardMeta | null, now = Date.now()): boolean {
  if (!meta) return true
  const expires = Date.parse(meta.expiresAt)
  return !Number.isFinite(expires) || expires <= now
}

export function formatCacheBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function persistState(): Promise<void> {
  return idbSet<OfflineCacheMeta>('meta', META_KEY, {
    enabled: cacheState.enabled,
    lastSuccessAt: cacheState.lastSuccessAt,
    lastAttemptAt: cacheState.lastAttemptAt,
    lastError: cacheState.lastError,
    boards: cacheState.boards,
  })
}

export function setCurrentOfflineScope(
  realm: 'global' | 'cn' = getActiveRealm(),
  lang: 'zh-CN' | 'en' = getActiveContentLang(),
): void {
  cacheState.currentRealm = realm
  cacheState.currentLang = lang
}

export function setNetworkOffline(offline: boolean): void {
  cacheState.networkOffline = offline
}

export function isOfflineNow(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return cacheState.networkOffline
}

export function canUseOfflineCache(): boolean {
  return cacheState.enabled && cacheState.ready
}

export function initOfflineCache(): Promise<void> {
  if (initPromise) return initPromise
  initPromise = (async () => {
    setCurrentOfflineScope()
    const stored = await idbGet<OfflineCacheMeta>('meta', META_KEY)
    if (stored) {
      cacheState.enabled = Boolean(stored.enabled)
      cacheState.lastSuccessAt = stored.lastSuccessAt ?? null
      cacheState.lastAttemptAt = stored.lastAttemptAt ?? null
      cacheState.lastError = stored.lastError ?? null
      cacheState.boards = stored.boards ?? {}
    }
    cacheState.ready = true
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => setNetworkOffline(false))
      window.addEventListener('offline', () => setNetworkOffline(true))
      if (navigator.onLine === false) setNetworkOffline(true)
      window.addEventListener('online', () => {
        if (cacheState.enabled) void checkAndRefreshOffline()
      })
      window.setInterval(() => {
        if (cacheState.enabled) void checkAndRefreshOffline()
      }, 30 * 60_000)
    }
    if (cacheState.enabled) {
      void registerOfflineServiceWorker()
      void checkAndRefreshOffline()
    }
  })()
  return initPromise
}

async function checkAndRefreshOffline(): Promise<void> {
  if (!cacheState.enabled || isOfflineNow() || cacheState.updating) return
  const stale = OFFLINE_BOARD_DEFS.some((def) => {
    const meta = getBoardMeta(def.id)
    return !meta || isBoardStale(meta)
  })
  if (stale) await refreshOfflineCache()
}

export async function registerOfflineServiceWorker(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (!/^https?:$/.test(window.location.protocol)) return
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    await navigator.serviceWorker.ready
    const worker = registration.active ?? navigator.serviceWorker.controller
    worker?.postMessage({ type: 'enable-offline-shell' })
  } catch {
    // Service workers may be unavailable in private browsing.
  }
}

interface ManifestEntry {
  id: string
  version: string
  bytes: number
  gzipBytes: number
}

interface Manifest {
  schemaVersion: number
  packs: ManifestEntry[]
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? ''
  const response = await fetch(`${base}${url}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      'X-WFN-Client': 'web',
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`)
  }
  return (await response.json()) as T
}

async function downloadPacks(): Promise<void> {
  const realm = cacheState.currentRealm
  const lang = cacheState.currentLang
  const manifest = await fetchJson<Manifest>(
    `/api/v1/offline/manifest?realm=${encodeURIComponent(realm)}&lang=${encodeURIComponent(lang)}`,
  )
  for (const entry of manifest.packs) {
    const key = packKey(realm, lang, entry.id)
    const existing = await idbGet<{ version: string }>('packs', key)
    const existingMeta = cacheState.boards[boardKey(entry.id as OfflineBoardId, realm, lang)]
    if (existing?.version === entry.version && existingMeta) continue
    const payload = await fetchJson<unknown>(
      `/api/v1/offline/packs/${encodeURIComponent(entry.id)}?realm=${encodeURIComponent(realm)}&lang=${encodeURIComponent(lang)}`,
    )
    const savedAt = new Date().toISOString()
    await idbSet('packs', key, {
      version: entry.version,
      savedAt,
      payload,
    })
    cacheState.boards[boardKey(entry.id as OfflineBoardId, realm, lang)] = {
      board: entry.id as OfflineBoardId,
      realm,
      lang,
      version: entry.version,
      savedAt,
      expiresAt: new Date(Date.now() + boardDef(entry.id as OfflineBoardId).ttlMs).toISOString(),
      bytes: entry.gzipBytes,
    }
  }
}

export async function saveLiveSnapshot(
  board: OfflineBoardId,
  realm: string,
  lang: string,
  value: unknown,
): Promise<void> {
  if (!cacheState.enabled) return
  const key = boardKey(board, realm, lang)
  const savedAt = new Date().toISOString()
  const expiresAt = new Date(Date.now() + boardDef(board).ttlMs).toISOString()
  await idbSet('snapshots', key, { savedAt, value })
  cacheState.boards[key] = {
    board,
    realm,
    lang,
    savedAt,
    expiresAt,
  }
  await persistState()
}

export async function getLiveSnapshot<T>(
  board: OfflineBoardId,
  realm: string,
  lang: string,
): Promise<T | null> {
  const entry = await idbGet<{ savedAt: string; value: T }>('snapshots', boardKey(board, realm, lang))
  return entry?.value ?? null
}

export async function getCachedPack<T = unknown>(
  packId: string,
  realm: string,
  lang: string,
): Promise<T | null> {
  const entry = await idbGet<{ version: string; payload: T }>(
    'packs',
    packKey(realm, lang, packId),
  )
  return entry?.payload ?? null
}

async function refreshLiveSnapshots(): Promise<void> {
  const realm = cacheState.currentRealm
  const lang = cacheState.currentLang
  const requests: Array<[OfflineBoardId, string]> = [
    ['worldstate', `/api/v1/worldstate?realm=${realm}&platform=pc&lang=${lang}`],
    ['fissures', `/api/v1/fissures?realm=${realm}&platform=pc&lang=${lang}`],
  ]
  for (const [board, url] of requests) {
    try {
      const value = await fetchJson<unknown>(url)
      await saveLiveSnapshot(board, realm, lang, value)
    } catch {
      // Keep the previous snapshot; individual live boards are best effort during refresh.
    }
  }
}

export function enableOfflineCache(): Promise<boolean> {
  cacheState.enabled = true
  void persistState()
  void registerOfflineServiceWorker()
  return refreshOfflineCache()
}

export function disableOfflineCache(): void {
  cacheState.enabled = false
  void persistState()
}

export function refreshOfflineCache(): Promise<boolean> {
  if (!cacheState.enabled) {
    cacheState.enabled = true
  }
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    cacheState.updating = true
    cacheState.lastError = null
    cacheState.lastAttemptAt = new Date().toISOString()
    try {
      await downloadPacks()
      await refreshLiveSnapshots()
      cacheState.lastSuccessAt = new Date().toISOString()
      cacheState.lastError = null
      cacheState.successPulse += 1
      await persistState()
      return true
    } catch (error) {
      cacheState.lastError = error instanceof Error ? error.message : '更新失败'
      await persistState()
      return false
    } finally {
      cacheState.updating = false
      refreshPromise = null
    }
  })()
  return refreshPromise
}

export async function deleteOfflineCache(): Promise<void> {
  await Promise.all([
    idbClear('packs'),
    idbClear('snapshots'),
    idbClear('personal'),
    idbClear('outbox'),
  ])
  cacheState.boards = {}
  cacheState.enabled = false
  cacheState.lastSuccessAt = null
  cacheState.lastAttemptAt = null
  cacheState.lastError = null
  await persistState()
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete('wfnexus-shell-v1')
    } catch {
      // The browser may block CacheStorage access.
    }
  }
}

export async function estimateOfflineUsage(): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate()
      return estimate.usage ?? 0
    } catch {
      return 0
    }
  }
  return 0
}
