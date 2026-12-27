import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  CACHE_DIR,
  DROPTABLES_URL,
  GLYPH_SUPPLEMENTAL_URL,
  PALETTE_REF,
  PALETTE_URL,
  PUBLIC_EXPORT_BASES,
  PUBLIC_EXPORT_MANIFEST_PATH,
  PUBLIC_EXPORT_TARGETS,
  RAW_EXPORT_BASE,
  RAW_EXPORT_FILES,
  RAW_EXPORT_REF,
  SCHEMA_VERSION,
  WFCD_DROPS_BASE,
  WFCD_DROPS_FILE,
  WFCD_DROPS_REF,
  WFCD_EXTRA_FILES,
  WFCD_ITEMS_BASE,
  WFCD_ITEM_FILES,
  WFCD_ITEMS_REF,
  type PublicLocale,
} from './config.js'
import {
  decompressLzma,
  downloadToCache,
  downloadWithRangesToCache,
  fetchBuffer,
  fetchText,
} from './util/http.js'
import { readJsonFileOrNull, writeJsonFile } from './util/fs.js'
import { sha256Hex } from './util/hash.js'

export interface PublicIndexEntry {
  fileName: string
  baseName: string
  hash: string
}

export interface PublicExportLock {
  locales: Record<PublicLocale, { indexSha256: string; entries: Record<string, string> }>
  files: Record<string, { hash: string; bytes: number; downloadedAt: string }>
}

export interface FetchLock {
  schemaVersion: number
  updatedAt: string
  publicExport?: PublicExportLock
  rawExports?: { ref: string; files: Record<string, { bytes: number; downloadedAt: string }> }
  wfcd?: {
    itemsRef: string
    dropsRef: string
    files: Record<string, { bytes: number; downloadedAt: string }>
  }
  droptables?: { url: string; bytes: number; sha256: string; downloadedAt: string }
  library?: {
    palettes?: { ref: string; url: string; bytes: number; sha256: string; downloadedAt: string }
    glyphSupplemental?: { url: string; bytes: number; sha256: string; downloadedAt: string }
  }
}

export function publicExportFileName(baseName: string, locale: PublicLocale): string {
  if (baseName.endsWith('.json')) return baseName
  return `${baseName}_${locale}.json`
}

export function publicIndexPath(locale: PublicLocale): string {
  return join(CACHE_DIR, 'public-export', `index_${locale}.txt`)
}

export function publicExportCachePath(fileName: string): string {
  return join(CACHE_DIR, 'public-export', 'files', fileName)
}

export function rawExportCachePath(fileName: string): string {
  return join(CACHE_DIR, 'raw-exports', fileName)
}

export function wfcdItemCachePath(relativePath: string): string {
  return join(CACHE_DIR, 'wfcd', 'items', relativePath)
}

export function wfcdDropsCachePath(): string {
  return join(CACHE_DIR, 'wfcd', 'drops', WFCD_DROPS_FILE)
}

export function droptablesCachePath(): string {
  return join(CACHE_DIR, 'droptables', 'droptables.html')
}

export function paletteSourceCachePath(): string {
  return join(CACHE_DIR, 'library', 'palettes-source.json')
}

export function glyphSupplementalCachePath(): string {
  return join(CACHE_DIR, 'library', 'browse-glyphs.json')
}

export function fetchLockPath(): string {
  return join(CACHE_DIR, 'fetch-lock.json')
}

export function parseIndexEntries(text: string): PublicIndexEntry[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('#'))
    .map((line) => {
      const bang = line.lastIndexOf('!')
      if (bang <= 0 || bang === line.length - 1) {
        throw new Error(`Malformed PublicExport index line: ${line}`)
      }
      return {
        fileName: line.slice(0, bang),
        baseName: line.slice(0, bang).replace(/_([a-z]{2})\.json$/, '.json'),
        hash: line.slice(bang + 1),
      }
    })
}

export async function fetchPublicIndex(locale: PublicLocale, force = false): Promise<PublicIndexEntry[]> {
  const dest = publicIndexPath(locale)
  const cached = !force && existsSync(dest) ? await readFile(dest, 'utf8') : null
  if (cached) return parseIndexEntries(cached)

  let lastError: unknown
  for (const base of PUBLIC_EXPORT_BASES) {
    const url = `${base}/index_${locale}.txt.lzma`
    try {
      const buffer = await fetchBuffer(url, { retries: 4, timeoutMs: 120_000 })
      const text = decompressLzma(buffer)
      await mkdir(dirname(dest), { recursive: true })
      await writeFile(dest, text, 'utf8')
      return parseIndexEntries(text)
    } catch (error) {
      lastError = error
    }
  }
  throw new Error(
    `Failed to fetch PublicExport index (${locale}): ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  )
}

export function requiredPublicExportFiles(): { locale: PublicLocale; fileName: string }[] {
  const result: { locale: PublicLocale; fileName: string }[] = []
  for (const target of PUBLIC_EXPORT_TARGETS) {
    for (const locale of target.locales) {
      result.push({ locale, fileName: publicExportFileName(target.name, locale) })
    }
  }
  return result
}

async function downloadPublicExportFile(
  base: string,
  entry: { fileName: string; hash: string },
): Promise<void> {
  const dest = publicExportCachePath(entry.fileName)
  const url = `${base}/${PUBLIC_EXPORT_MANIFEST_PATH}/${entry.fileName}!${entry.hash}`
  const downloaded = await downloadWithRangesToCache(url, dest, {
    force: true,
    retries: 5,
    timeoutMs: 600_000,
    chunkSize: 64 * 1024,
    concurrency: 6,
  })
  if (!downloaded.downloaded) return
}

async function fetchPublicExports(lock: FetchLock, force: boolean): Promise<void> {
  const existing = lock.publicExport
  const locales: PublicLocale[] = ['en', 'zh']
  const entriesByLocale: Record<PublicLocale, PublicIndexEntry[]> = { en: [], zh: [] }
  for (const locale of locales) {
    entriesByLocale[locale] = await fetchPublicIndex(locale, false)
  }
  const indexTexts: Record<PublicLocale, string> = { en: '', zh: '' }
  for (const locale of locales) {
    indexTexts[locale] = await readFile(publicIndexPath(locale), 'utf8')
  }

  const files: Record<string, { hash: string; bytes: number; downloadedAt: string }> = {
    ...(existing?.files ?? {}),
  }
  const required = requiredPublicExportFiles()
  for (const req of required) {
    const entry = entriesByLocale[req.locale].find((item) => item.fileName === req.fileName)
    if (!entry) {
      throw new Error(`PublicExport index (${req.locale}) has no entry for ${req.fileName}`)
    }
    const cachedLock = existing?.files?.[req.fileName]
    const cacheFile = publicExportCachePath(req.fileName)
    const cacheOk = !force && cachedLock?.hash === entry.hash && existsSync(cacheFile)
    if (cacheOk) continue

    let lastError: unknown
    let done = false
    for (const base of PUBLIC_EXPORT_BASES) {
      try {
        console.log(`[fetch] public-export ${req.fileName} (${entry.hash})`)
        await downloadPublicExportFile(base, entry)
        done = true
        break
      } catch (error) {
        lastError = error
      }
    }
    if (!done) {
      throw new Error(
        `Failed to fetch ${req.fileName}: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
      )
    }
    const buffer = await readFile(cacheFile)
    files[req.fileName] = {
      hash: entry.hash,
      bytes: buffer.length,
      downloadedAt: new Date().toISOString(),
    }
  }
  lock.publicExport = {
    locales: {
      en: {
        indexSha256: sha256Hex(indexTexts.en),
        entries: Object.fromEntries(entriesByLocale.en.map((e) => [e.fileName, e.hash])),
      },
      zh: {
        indexSha256: sha256Hex(indexTexts.zh),
        entries: Object.fromEntries(entriesByLocale.zh.map((e) => [e.fileName, e.hash])),
      },
    },
    files,
  }
}

async function fetchRawExports(lock: FetchLock, force: boolean): Promise<void> {
  if (lock.rawExports?.ref !== RAW_EXPORT_REF) lock.rawExports = undefined
  const files: Record<string, { bytes: number; downloadedAt: string }> = {
    ...(lock.rawExports?.files ?? {}),
  }
  for (const file of RAW_EXPORT_FILES) {
    const dest = rawExportCachePath(file)
    if (!force && existsSync(dest)) {
      const buffer = await readFile(dest)
      if (buffer.length > 0) {
        files[file] ??= { bytes: buffer.length, downloadedAt: new Date().toISOString() }
        continue
      }
    }
    const url = `${RAW_EXPORT_BASE}/${file}`
    console.log(`[fetch] raw-export ${file}`)
    const result = await downloadToCache(url, dest, { force: true, retries: 5, timeoutMs: 300_000 })
    files[file] = { bytes: result.bytes, downloadedAt: new Date().toISOString() }
  }
  lock.rawExports = { ref: RAW_EXPORT_REF, files }
}

async function fetchWfcd(lock: FetchLock, force: boolean): Promise<void> {
  if (lock.wfcd && (lock.wfcd.itemsRef !== WFCD_ITEMS_REF || lock.wfcd.dropsRef !== WFCD_DROPS_REF)) {
    lock.wfcd = undefined
  }
  const files: Record<string, { bytes: number; downloadedAt: string }> = {
    ...(lock.wfcd?.files ?? {}),
  }
  const itemPaths = [
    ...WFCD_EXTRA_FILES,
    ...WFCD_ITEM_FILES.map((file) => `${file}.json`),
  ]
  for (const path of itemPaths) {
    const dest = wfcdItemCachePath(path)
    if (!force && existsSync(dest)) {
      const buffer = await readFile(dest)
      if (buffer.length > 0) {
        files[`items/${path}`] ??= { bytes: buffer.length, downloadedAt: new Date().toISOString() }
        continue
      }
    }
    const url = `${WFCD_ITEMS_BASE}/${path}`
    console.log(`[fetch] wfcd ${path}`)
    const result = await downloadToCache(url, dest, { force: true, retries: 5, timeoutMs: 300_000 })
    files[`items/${path}`] = { bytes: result.bytes, downloadedAt: new Date().toISOString() }
  }
  const dropsDest = wfcdDropsCachePath()
  if (force || !existsSync(dropsDest)) {
    console.log(`[fetch] wfcd drops ${WFCD_DROPS_FILE}`)
    const result = await downloadToCache(`${WFCD_DROPS_BASE}/${WFCD_DROPS_FILE}`, dropsDest, {
      force: true,
      retries: 5,
      timeoutMs: 300_000,
    })
    files[`drops/${WFCD_DROPS_FILE}`] = {
      bytes: result.bytes,
      downloadedAt: new Date().toISOString(),
    }
  } else {
    const buffer = await readFile(dropsDest)
    files[`drops/${WFCD_DROPS_FILE}`] ??= {
      bytes: buffer.length,
      downloadedAt: new Date().toISOString(),
    }
  }
  lock.wfcd = { itemsRef: WFCD_ITEMS_REF, dropsRef: WFCD_DROPS_REF, files }
}

async function fetchDroptables(lock: FetchLock, force: boolean): Promise<void> {
  const dest = droptablesCachePath()
  if (!force && existsSync(dest)) {
    const buffer = await readFile(dest)
    if (buffer.length > 0) {
      lock.droptables ??= {
        url: DROPTABLES_URL,
        bytes: buffer.length,
        sha256: sha256Hex(buffer.toString('utf8')),
        downloadedAt: new Date().toISOString(),
      }
      return
    }
  }
  console.log('[fetch] official droptables')
  const text = await fetchText(DROPTABLES_URL, { retries: 4, timeoutMs: 600_000 })
  if (!text.includes('Warframe PC Drops')) {
    throw new Error('Unexpected droptables response (missing title)')
  }
  await mkdir(dirname(dest), { recursive: true })
  await writeFile(dest, text, 'utf8')
  lock.droptables = {
    url: DROPTABLES_URL,
    bytes: Buffer.byteLength(text),
    sha256: sha256Hex(text),
    downloadedAt: new Date().toISOString(),
  }
}

export interface FetchOptions {
  force?: boolean
}

async function fetchLibrarySources(lock: FetchLock, force: boolean): Promise<void> {
  await mkdir(join(CACHE_DIR, 'library'), { recursive: true })
  const paletteDest = paletteSourceCachePath()
  if (force || !existsSync(paletteDest)) {
    console.log('[fetch] library palettes source')
    const buffer = await fetchBuffer(PALETTE_URL, { retries: 5, timeoutMs: 300_000 })
    if (buffer.length === 0) throw new Error('Empty palette source response')
    await writeFile(paletteDest, buffer)
  }
  const paletteBuffer = await readFile(paletteDest)
  lock.library = {
    ...(lock.library ?? {}),
    palettes: {
      ref: PALETTE_REF,
      url: PALETTE_URL,
      bytes: paletteBuffer.length,
      sha256: sha256Hex(paletteBuffer.toString('utf8')),
      downloadedAt: lock.library?.palettes?.downloadedAt ?? new Date().toISOString(),
    },
  }
  const glyphDest = glyphSupplementalCachePath()
  if (force || !existsSync(glyphDest)) {
    console.log('[fetch] library browse.wf glyph supplemental')
    const text = await fetchText(GLYPH_SUPPLEMENTAL_URL, { retries: 8, timeoutMs: 180_000 })
    if (text.length === 0) throw new Error('Empty browse.wf glyph supplemental response')
    await writeFile(glyphDest, text)
  }
  const glyphBuffer = await readFile(glyphDest)
  lock.library.glyphSupplemental = {
    url: GLYPH_SUPPLEMENTAL_URL,
    bytes: glyphBuffer.length,
    sha256: sha256Hex(glyphBuffer.toString('utf8')),
    downloadedAt: lock.library.glyphSupplemental?.downloadedAt ?? new Date().toISOString(),
  }
}

export async function fetchAllSources(options: FetchOptions = {}): Promise<FetchLock> {
  const force = Boolean(options.force)
  const lock: FetchLock = (await readJsonFileOrNull<FetchLock>(fetchLockPath())) ?? {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  }
  await mkdir(CACHE_DIR, { recursive: true })
  await fetchPublicExports(lock, force)
  await fetchRawExports(lock, force)
  await fetchWfcd(lock, force)
  await fetchDroptables(lock, force)
  await fetchLibrarySources(lock, force)
  lock.updatedAt = new Date().toISOString()
  await writeJsonFile(fetchLockPath(), lock, true)
  return lock
}

export function missingCachedFiles(): string[] {
  const missing: string[] = []
  for (const req of requiredPublicExportFiles()) {
    if (!existsSync(publicExportCachePath(req.fileName))) missing.push(`public-export/${req.fileName}`)
  }
  for (const file of RAW_EXPORT_FILES) {
    if (!existsSync(rawExportCachePath(file))) missing.push(`raw-exports/${file}`)
  }
  for (const path of [...WFCD_EXTRA_FILES, ...WFCD_ITEM_FILES.map((f) => `${f}.json`)]) {
    if (!existsSync(wfcdItemCachePath(path))) missing.push(`wfcd/items/${path}`)
  }
  if (!existsSync(wfcdDropsCachePath())) missing.push(`wfcd/drops/${WFCD_DROPS_FILE}`)
  if (!existsSync(droptablesCachePath())) missing.push('droptables/droptables.html')
  if (!existsSync(paletteSourceCachePath())) missing.push('library/palettes-source.json')
  if (!existsSync(glyphSupplementalCachePath())) missing.push('library/browse-glyphs.json')
  return missing
}
