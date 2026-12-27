const DB_NAME = 'wfnexus-offline'
const DB_VERSION = 1

export type OfflineStoreName = 'meta' | 'packs' | 'snapshots' | 'personal' | 'outbox'

const STORES: OfflineStoreName[] = ['meta', 'packs', 'snapshots', 'personal', 'outbox']

let dbPromise: Promise<IDBDatabase | null> | null = null
const memory = new Map<string, unknown>()
const memoryAvoid = typeof indexedDB === 'undefined'

function memoryKey(store: string, key: string): string {
  return `${store}:${key}`
}

function openDb(): Promise<IDBDatabase | null> {
  if (memoryAvoid) return Promise.resolve(null)
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const store of STORES) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store)
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

async function withStore<T>(
  store: OfflineStoreName,
  mode: IDBTransactionMode,
  action: (objectStore: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openDb()
  if (!db) return undefined
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(store, mode)
      const request = action(tx.objectStore(store))
      tx.oncomplete = () => resolve(request ? request.result : undefined)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function idbGet<T>(store: OfflineStoreName, key: string): Promise<T | null> {
  if (memoryAvoid) return (memory.get(memoryKey(store, key)) as T | undefined) ?? null
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const request = db.transaction(store, 'readonly').objectStore(store).get(key)
      request.onsuccess = () => resolve((request.result as T | undefined) ?? null)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function idbSet<T>(store: OfflineStoreName, key: string, value: T): Promise<void> {
  if (memoryAvoid) {
    memory.set(memoryKey(store, key), value)
    return
  }
  await withStore(store, 'readwrite', (objectStore) => objectStore.put(value, key)).catch(
    () => undefined,
  )
}

export async function idbDelete(store: OfflineStoreName, key: string): Promise<void> {
  if (memoryAvoid) {
    memory.delete(memoryKey(store, key))
    return
  }
  await withStore(store, 'readwrite', (objectStore) => objectStore.delete(key)).catch(
    () => undefined,
  )
}

export async function idbKeys(store: OfflineStoreName): Promise<string[]> {
  if (memoryAvoid) {
    const prefix = `${store}:`
    return [...memory.keys()]
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
  }
  const db = await openDb()
  if (!db) return []
  return new Promise((resolve) => {
    try {
      const request = db.transaction(store, 'readonly').objectStore(store).getAllKeys()
      request.onsuccess = () => resolve((request.result as IDBValidKey[]).map(String))
      request.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}

export async function idbClear(store: OfflineStoreName): Promise<void> {
  if (memoryAvoid) {
    const prefix = `${store}:`
    for (const key of [...memory.keys()]) {
      if (key.startsWith(prefix)) memory.delete(key)
    }
    return
  }
  await withStore(store, 'readwrite', (objectStore) => objectStore.clear()).catch(() => undefined)
}

export async function idbEntries<T>(store: OfflineStoreName): Promise<Array<[string, T]>> {
  if (memoryAvoid) {
    const prefix = `${store}:`
    return [...memory.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value as T])
  }
  const db = await openDb()
  if (!db) return []
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly')
      const objectStore = tx.objectStore(store)
      const keysRequest = objectStore.getAllKeys()
      const valuesRequest = objectStore.getAll()
      tx.oncomplete = () => {
        const keys = keysRequest.result as IDBValidKey[]
        const values = valuesRequest.result as T[]
        resolve(keys.map((key, index) => [String(key), values[index]!]))
      }
      tx.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}
