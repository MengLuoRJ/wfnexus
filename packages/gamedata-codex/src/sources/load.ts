import { readFile } from 'node:fs/promises'
import {
  CATEGORY_ORDER,
  type PublicLocale,
} from '../config.js'
import {
  droptablesCachePath,
  publicExportCachePath,
  rawExportCachePath,
  wfcdDropsCachePath,
  wfcdItemCachePath,
} from '../fetch.js'
import type { LocalizedLabel } from '../types.js'
import { readJsonFile } from '../util/fs.js'

export async function loadPublicExport<T = unknown>(
  baseName: string,
  locale: PublicLocale = 'en',
): Promise<T> {
  const fileName = baseName.endsWith('.json') ? baseName : `${baseName}_${locale}.json`
  return readJsonFile<T>(publicExportCachePath(fileName))
}

export async function loadPublicExportOrNull<T = unknown>(
  baseName: string,
  locale: PublicLocale = 'en',
): Promise<T | null> {
  try {
    return await loadPublicExport<T>(baseName, locale)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function loadRawExport<T = unknown>(file: string): Promise<T> {
  return readJsonFile<T>(rawExportCachePath(file))
}

export async function loadWfcdItem<T = unknown>(relativePath: string): Promise<T> {
  return readJsonFile<T>(wfcdItemCachePath(relativePath))
}

export async function loadWfcdDrops<T = unknown>(): Promise<T> {
  return readJsonFile<T>(wfcdDropsCachePath())
}

export async function loadDroptablesHtml(): Promise<string> {
  return readFile(droptablesCachePath(), 'utf8')
}

export interface OfficialManifestEntry {
  uniqueName: string
  textureLocation: string
}

export async function loadOfficialManifest(): Promise<Map<string, string>> {
  try {
    const raw = await loadPublicExport<{ Manifest?: OfficialManifestEntry[] }>(
      'ExportManifest.json',
      'en',
    )
    const map = new Map<string, string>()
    for (const entry of raw.Manifest ?? []) {
      if (entry && typeof entry.uniqueName === 'string' && typeof entry.textureLocation === 'string') {
        map.set(entry.uniqueName, entry.textureLocation)
      }
    }
    return map
  } catch {
    return new Map()
  }
}

export const CATEGORIES: (LocalizedLabel & { key: string })[] = [
  { key: 'warframes', en: 'Warframes', zh: '战甲' },
  { key: 'primary', en: 'Primary Weapons', zh: '主武器' },
  { key: 'secondary', en: 'Secondary Weapons', zh: '副武器' },
  { key: 'melee', en: 'Melee Weapons', zh: '近战武器' },
  { key: 'companions', en: 'Companions', zh: '同伴' },
  { key: 'archwing', en: 'Archwing', zh: '曲翼与空战' },
  { key: 'arcanes', en: 'Arcanes', zh: '赋能' },
  { key: 'landingCraft', en: 'Landing Crafts', zh: '登陆艇' },
  { key: 'gear', en: 'Gear', zh: '装备与道具' },
]

export { CATEGORY_ORDER }
