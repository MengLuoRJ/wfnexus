import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { http, getApiErrorMessage } from '@/api/http'
import { getActiveContentLang, getActiveRealm } from '@/lib/app-context'

interface OfflinePackMeta {
  id: string
  version: string
  bytes: number
  gzipBytes: number
  generatedAt: string
}

interface OfflineManifest {
  schemaVersion: 1
  realm: string
  lang: string
  generatedAt: string
  packs: OfflinePackMeta[]
}

interface CachedPack {
  key: string
  id: string
  version: string
  bytes: number
  savedAt: string
  expiresAt: string
  data: unknown
}

const DB_NAME = 'wfnexus-desktop-offline'
const DB_VERSION = 1
const ENABLED_KEY = 'wfnexus.desktop.offline.enabled'
const LAST_SUCCESS_KEY = 'wfnexus.desktop.offline.lastSuccessAt'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('packs', mode)
      const request = run(tx.objectStore('packs'))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

function isEnabledStored(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

function storeEnabled(value: boolean): void {
  try {
    if (value) localStorage.setItem(ENABLED_KEY, '1')
    else localStorage.removeItem(ENABLED_KEY)
  } catch {
    // Keep in-memory state when localStorage is unavailable.
  }
}

function readLastSuccess(): string | null {
  try {
    return localStorage.getItem(LAST_SUCCESS_KEY)
  } catch {
    return null
  }
}

function storeLastSuccess(value: string | null): void {
  try {
    if (value) localStorage.setItem(LAST_SUCCESS_KEY, value)
    else localStorage.removeItem(LAST_SUCCESS_KEY)
  } catch {
    // Keep in-memory state when localStorage is unavailable.
  }
}

export const useOfflineStore = defineStore('offline', () => {
  const enabled = ref(isEnabledStored())
  const updating = ref(false)
  const loaded = ref(false)
  const lastSuccessAt = ref<string | null>(readLastSuccess())
  const lastError = ref<string | null>(null)
  const packs = ref<CachedPack[]>([])

  const totalBytes = computed(() => packs.value.reduce((sum, pack) => sum + pack.bytes, 0))
  const packCount = computed(() => packs.value.length)
  const hasStalePack = computed(() => {
    if (packs.value.length === 0) return true
    const now = Date.now()
    return packs.value.some((pack) => {
      const expires = Date.parse(pack.expiresAt)
      return !Number.isFinite(expires) || expires <= now
    })
  })
  const status = computed<'off' | 'updating' | 'stale' | 'error' | 'on'>(() => {
    if (!enabled.value) return 'off'
    if (updating.value) return 'updating'
    if (lastError.value) return 'error'
    if (loaded.value && hasStalePack.value) return 'stale'
    return 'on'
  })
  const realm = getActiveRealm()
  const lang = getActiveContentLang()

  async function load(): Promise<void> {
    if (loaded.value) return
    try {
      const entries = await withStore<CachedPack[]>('readonly', (store) => store.getAll())
      packs.value = entries
    } catch (error) {
      lastError.value = getApiErrorMessage(error)
    }
    loaded.value = true
  }

  async function refresh(): Promise<void> {
    if (updating.value) return
    if (getActiveRealm() !== 'global') {
      lastError.value = 'OFFLINE_REALM_UNAVAILABLE'
      return
    }
    updating.value = true
    lastError.value = null
    try {
      await load()
      const manifestResponse = await http.get<OfflineManifest>('/api/v1/offline/manifest', {
        params: { realm: getActiveRealm(), lang: getActiveContentLang() },
        timeout: 30_000,
      })
      const existing = new Map(packs.value.map((pack) => [pack.key, pack]))
      let changed = false
      for (const meta of manifestResponse.data.packs) {
        const key = `${manifestResponse.data.realm}:${manifestResponse.data.lang}:${meta.id}`
        if (existing.get(key)?.version === meta.version) continue
        const packResponse = await http.get<unknown>(
          `/api/v1/offline/packs/${encodeURIComponent(meta.id)}`,
          {
            params: { realm: getActiveRealm(), lang: getActiveContentLang() },
            timeout: 60_000,
          },
        )
        const data = packResponse.data
        const bytes = new Blob([JSON.stringify(data)]).size
        const savedAt = new Date().toISOString()
        const record: CachedPack = {
          key,
          id: meta.id,
          version: meta.version,
          bytes,
          savedAt,
          expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          data,
        }
        await withStore('readwrite', (store) => store.put(record))
        existing.set(key, record)
        changed = true
      }
      if (changed) packs.value = [...existing.values()]
      const finishedAt = new Date().toISOString()
      lastSuccessAt.value = finishedAt
      storeLastSuccess(finishedAt)
    } catch (error) {
      lastError.value = getApiErrorMessage(error)
      throw error
    } finally {
      updating.value = false
    }
  }

  async function enable(): Promise<void> {
    enabled.value = true
    storeEnabled(true)
    await refresh()
  }

  function disable(): void {
    enabled.value = false
    storeEnabled(false)
  }

  async function clear(): Promise<void> {
    try {
      await withStore('readwrite', (store) => store.clear())
    } catch (error) {
      lastError.value = getApiErrorMessage(error)
      throw error
    }
    packs.value = []
    lastSuccessAt.value = null
    lastError.value = null
    storeLastSuccess(null)
    enabled.value = false
    storeEnabled(false)
  }

  return {
    enabled,
    updating,
    loaded,
    lastSuccessAt,
    lastError,
    packs,
    totalBytes,
    packCount,
    status,
    realm,
    lang,
    load,
    refresh,
    enable,
    disable,
    clear,
  }
})
