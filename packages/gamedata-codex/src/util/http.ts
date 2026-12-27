import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import lzma from 'lzma'

export interface FetchTextOptions {
  timeoutMs?: number
  retries?: number
  cache?: boolean
  headers?: Record<string, string>
}

const DEFAULT_USER_AGENT = 'WFNexus-GamedataCodex/0.1 (+https://wfnexus.net)'

export async function fetchBuffer(
  url: string,
  options: FetchTextOptions = {},
): Promise<Buffer> {
  const retries = options.retries ?? 5
  const timeoutMs = options.timeoutMs ?? 600_000
  let lastError: unknown
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          accept: '*/*',
          'user-agent': DEFAULT_USER_AGENT,
          ...options.headers,
        },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      lastError = error
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * attempt, 5000)))
      }
    }
  }
  throw new Error(
    `Failed to download ${url}: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  )
}

export async function fetchText(
  url: string,
  options: FetchTextOptions = {},
): Promise<string> {
  const buffer = await fetchBuffer(url, options)
  return buffer.toString('utf8')
}

export async function fetchJson<T = unknown>(
  url: string,
  options: FetchTextOptions = {},
): Promise<T> {
  const buffer = await fetchBuffer(url, options)
  const text = buffer.toString('utf8')
  try {
    return JSON.parse(text) as T
  } catch (error) {
    throw new Error(
      `Invalid JSON from ${url}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

export function decompressLzma(input: Uint8Array | Buffer): string {
  const output = lzma.decompress(input)
  if (typeof output === 'string') return output
  return Buffer.from(output).toString('utf8')
}

export async function downloadToCache(
  url: string,
  destination: string,
  options: FetchTextOptions & { force?: boolean } = {},
): Promise<{ downloaded: boolean; bytes: number }> {
  if (!options.force && existsSync(destination)) {
    const existing = await readFile(destination)
    if (existing.length > 0) return { downloaded: false, bytes: existing.length }
  }
  const buffer = await fetchBuffer(url, options)
  if (buffer.length === 0) throw new Error(`Empty response from ${url}`)
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, buffer)
  return { downloaded: true, bytes: buffer.length }
}


export interface RangeDownloadOptions extends FetchTextOptions {
  force?: boolean
  chunkSize?: number
  concurrency?: number
}

async function probeTotalSize(url: string, timeoutMs: number): Promise<number | null> {
  try {
    const response = await fetch(url, {
      headers: {
        accept: '*/*',
        'user-agent': DEFAULT_USER_AGENT,
        range: 'bytes=0-0',
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok && response.status !== 206) return null
    const contentRange = response.headers.get('content-range')
    if (!contentRange) return null
    const total = Number(contentRange.split('/').pop())
    return Number.isFinite(total) && total > 0 ? total : null
  } catch {
    return null
  }
}

async function fetchRangeChunk(
  url: string,
  start: number,
  end: number,
  timeoutMs: number,
  retries: number,
): Promise<Buffer> {
  const expected = end - start + 1
  let lastError: unknown
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          accept: '*/*',
          'user-agent': DEFAULT_USER_AGENT,
          range: `bytes=${start}-${end}`,
        },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (response.status !== 206 && !response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`)
      }
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length !== expected) {
        throw new Error(`short range read: ${buffer.length}/${expected}`)
      }
      return buffer
    } catch (error) {
      lastError = error
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(500 * attempt, 3000)))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/**
 * Downloads a large file with ranged parallel requests when the server supports
 * range requests; falls back to a single streaming request otherwise.
 */
export async function downloadWithRangesToCache(
  url: string,
  destination: string,
  options: RangeDownloadOptions = {},
): Promise<{ downloaded: boolean; bytes: number }> {
  if (!options.force && existsSync(destination)) {
    const existing = await readFile(destination)
    if (existing.length > 0) return { downloaded: false, bytes: existing.length }
  }
  const retries = options.retries ?? 5
  const timeoutMs = options.timeoutMs ?? 120_000
  const chunkSize = options.chunkSize ?? 64 * 1024
  const concurrency = Math.max(1, options.concurrency ?? 6)
  const total = await probeTotalSize(url, Math.min(timeoutMs, 45_000))
  let buffer: Buffer
  if (total && total > chunkSize) {
    try {
      const chunks: Buffer[] = new Array(Math.ceil(total / chunkSize))
      let next = 0
      const worker = async (): Promise<void> => {
        while (true) {
          const index = next
          next += 1
          const start = index * chunkSize
          if (start >= total) return
          const end = Math.min(total - 1, start + chunkSize - 1)
          chunks[index] = await fetchRangeChunk(url, start, end, Math.min(timeoutMs, 60_000), retries)
        }
      }
      await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, () => worker()))
      buffer = Buffer.concat(chunks)
      if (buffer.length !== total) throw new Error(`range download size mismatch ${buffer.length}/${total}`)
    } catch (error) {
      console.warn(`[http] ranged download failed for ${url}, falling back to full request: ${String(error)}`)
      buffer = await fetchBuffer(url, { retries, timeoutMs })
    }
  } else {
    buffer = await fetchBuffer(url, { retries, timeoutMs })
  }
  if (buffer.length === 0) throw new Error(`Empty response from ${url}`)
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, buffer)
  return { downloaded: true, bytes: buffer.length }
}
