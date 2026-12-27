import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function readJsonFile<T>(path: string): Promise<T> {
  const text = await readFile(path, 'utf8')
  return JSON.parse(text) as T
}

export async function readJsonFileOrNull<T>(path: string): Promise<T | null> {
  try {
    return await readJsonFile<T>(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function writeJsonFile(path: string, value: unknown, pretty = false): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const text = pretty ? `${JSON.stringify(value, null, 2)}\n` : JSON.stringify(value)
  const tmp = `${path}.tmp-${process.pid}`
  await writeFile(tmp, text, 'utf8')
  await rename(tmp, path)
}

export async function exists(path: string): Promise<boolean> {
  try {
    await readFile(path)
    return true
  } catch {
    return false
  }
}
