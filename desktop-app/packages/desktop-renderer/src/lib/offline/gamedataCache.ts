const DB_NAME = 'wfnexus-desktop-offline'
const DB_VERSION = 1
const OFFLINE_ENABLED_KEY = 'wfnexus.desktop.offline.enabled'
const GAMEDATA_PACK_IDS = [
  'components',
  'cosmetics',
  'currencies',
  'consumables',
  'railjack',
] as const
const PAGE_SIZE = 48

interface CachedPackRecord {
  key: string
  id: string
  version: string
  data: unknown
}

interface GamedataItem {
  id?: string
  uniqueName?: string | null
  key?: string | null
  nameEn?: string
  nameZh?: string
  nameCn?: string | null
  kind?: string
  parent?: { id?: string } | null
  variant?: string | null
  house?: string | null
  category?: string | null
  mark?: string | null
  [key: string]: unknown
}

interface GamedataPack {
  meta: Record<string, unknown>
  overview?: {
    counts: Record<string, number>
    modules: Array<{ key: string; count: number }>
  }
  facets?: unknown[]
  items?: GamedataItem[]
  details?: Record<string, GamedataItem>
}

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

async function readPack(id: string, realm: string, lang: string): Promise<GamedataPack | null> {
  if (typeof indexedDB === 'undefined') return null
  try {
    const db = await openDb()
    try {
      const record = await new Promise<CachedPackRecord | undefined>((resolve, reject) => {
        const request = db
          .transaction('packs', 'readonly')
          .objectStore('packs')
          .get(`${realm}:${lang}:${id}`)
        request.onsuccess = () => resolve(request.result as CachedPackRecord | undefined)
        request.onerror = () => reject(request.error)
      })
      return record?.data && typeof record.data === 'object' ? (record.data as GamedataPack) : null
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}

function isOfflineCacheEnabled(): boolean {
  try {
    return localStorage.getItem(OFFLINE_ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

function withMeta(meta: Record<string, unknown>): Record<string, unknown> {
  return { ...meta, serverTime: new Date().toISOString() }
}

function paginate<T>(
  items: T[],
  rawPage: unknown,
): { total: number; page: number; totalPages: number; slice: T[] } {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const parsed = Math.max(1, Number(rawPage) || 1)
  const page = Math.min(parsed, totalPages)
  const start = (page - 1) * PAGE_SIZE
  return { total, page, totalPages, slice: items.slice(start, start + PAGE_SIZE) }
}

function filterValue(params: Record<string, unknown>, key: string): string | null {
  const value = params[key]
  return value && value !== 'all' ? String(value) : null
}

function matchesQuery(item: GamedataItem, query: string): boolean {
  if (!query) return true
  return [item.id, item.uniqueName, item.key, item.nameEn, item.nameZh, item.nameCn].some(
    (value: unknown) => typeof value === 'string' && value.toLowerCase().includes(query),
  )
}

export async function tryGamedataOfflineRequest(
  path: string,
  params: Record<string, unknown>,
): Promise<unknown | undefined> {
  if (!isOfflineCacheEnabled()) return undefined
  if (
    !path.startsWith('/api/v1/gamedata/overview') &&
    !/^\/api\/v1\/(components|cosmetics|currencies|consumables|railjack)(\/|$)/.test(path)
  ) {
    return undefined
  }
  const realm = String(params.realm ?? 'global')
  if (realm !== 'global') return undefined
  const lang = String(params.lang ?? 'zh-CN')

  if (path === '/api/v1/gamedata/overview') {
    for (const id of GAMEDATA_PACK_IDS) {
      const pack = await readPack(id, realm, lang)
      if (pack?.overview) {
        return {
          meta: withMeta(pack.meta),
          counts: pack.overview.counts,
          modules: pack.overview.modules,
        }
      }
    }
    return undefined
  }

  const listMatch = /^\/api\/v1\/(components|cosmetics|currencies|consumables|railjack)$/.exec(path)
  if (listMatch) {
    const packId = listMatch[1] as (typeof GAMEDATA_PACK_IDS)[number]
    const pack = await readPack(packId, realm, lang)
    if (!pack?.items) return undefined
    const q = String(params.q ?? '')
      .trim()
      .toLowerCase()
    const kind = filterValue(params, 'kind')
    const parentId = filterValue(params, 'parentId')
    const variant = filterValue(params, 'variant')
    const house = filterValue(params, 'house')
    const category = filterValue(params, 'category')
    const mark = filterValue(params, 'mark')
    const key = filterValue(params, 'key')
    const items = pack.items.filter((item) => {
      if (packId === 'components') {
        if (kind && item.kind !== kind) return false
        if (parentId && item.parent?.id !== parentId) return false
        if (variant && item.variant !== variant) return false
      } else if (packId === 'cosmetics' || packId === 'consumables') {
        if (kind && item.kind !== kind) return false
      } else if (packId === 'currencies') {
        if (key && item.key !== key) return false
      } else {
        if (house && item.house !== house) return false
        if (category && item.category !== category) return false
        if (mark && item.mark !== mark) return false
      }
      return matchesQuery(item, q)
    })
    const paged = paginate(items, params.page)
    let filters: Record<string, string | null>
    let facets: unknown[] | undefined
    if (packId === 'components') {
      filters = { q: q || null, kind, parentId, variant }
      facets = ['aspect', 'part', 'blueprint'].map((facetKey) => ({
        key: facetKey,
        name: facetKey,
        count: items.filter((item) => item.kind === facetKey).length,
      }))
    } else if (packId === 'cosmetics') {
      filters = { q: q || null, kind }
      facets = pack.facets ?? []
    } else if (packId === 'currencies') {
      filters = { q: q || null, key }
    } else if (packId === 'consumables') {
      filters = { q: q || null, kind }
    } else {
      filters = { q: q || null, house, category, mark }
    }
    return {
      meta: withMeta(pack.meta),
      filters,
      ...(facets ? { facets } : {}),
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }

  const detailMatch =
    /^\/api\/v1\/(components|cosmetics|currencies|consumables|railjack)\/([^/]+)$/.exec(path)
  if (detailMatch) {
    const packId = detailMatch[1] as (typeof GAMEDATA_PACK_IDS)[number]
    const pack = await readPack(packId, realm, lang)
    const item = pack?.details?.[decodeURIComponent(detailMatch[2]!)]
    if (!item) return undefined
    return { meta: withMeta(pack!.meta), item }
  }
  return undefined
}
