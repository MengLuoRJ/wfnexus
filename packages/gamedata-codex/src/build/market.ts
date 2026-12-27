import { readJsonFile } from '../util/fs.js'
import {
  marketItemsCachePath,
  marketVersionsCachePath,
} from '../fetch.js'
import { WM_API_BASE, WM_ITEMS_LANGUAGE } from '../config.js'
import { cnNameForEn } from '../localization/cn.js'
import type {
  CatalogSnapshot,
  MarketItem,
  MarketLibraryRef,
  MarketModMeta,
  MarketSnapshot,
  SourceRef,
} from '../types.js'

type AnyRecord = Record<string, any>

const EXCLUDED_TAGS = new Set(['riven', 'riven_mod', 'veiled_riven'])

function normalizeName(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function cleanEffectText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.split('\\n').join('\n').trim()
  return trimmed || null
}

function decodeVersion(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  try {
    return Buffer.from(value, 'base64').toString('utf8')
  } catch {
    return null
  }
}

export interface MarketBuildResult {
  snapshot: MarketSnapshot
  sources: SourceRef[]
  stats: { items: number; excluded: number; wmVersion: string }
  warnings: string[]
}

export async function buildMarketSnapshot(options: {
  catalog: CatalogSnapshot
  generatedAt: string
}): Promise<MarketBuildResult> {
  const warnings: string[] = []
  const [versions, itemsPayload] = await Promise.all([
    readJsonFile<{ data?: { collections?: { items?: string }; updatedAt?: string } }>(
      marketVersionsCachePath(),
    ),
    readJsonFile<{ data?: AnyRecord[] }>(marketItemsCachePath()),
  ])

  const wmVersion =
    decodeVersion(versions?.data?.collections?.items) ??
    versions?.data?.updatedAt ??
    options.generatedAt

  const imageUrlByUnique = new Map<string, string | null>()
  const libraryByUnique = new Map<string, MarketLibraryRef>()
  const modMetaByUnique = new Map<string, MarketModMeta>()
  const modImageUrlByName = new Map<string, string | null>()
  const entityImageUrlByName = new Map<string, string | null>()
  const libraryByModName = new Map<string, MarketLibraryRef>()
  const libraryByEntityName = new Map<string, MarketLibraryRef>()
  const modMetaByName = new Map<string, MarketModMeta>()

  for (const [kind, group] of [
    ['item', options.catalog.items],
    ['mod', options.catalog.mods],
    ['resource', options.catalog.resources],
  ] as const) {
    for (const entry of group ?? []) {
      if (!entry.uniqueName) continue
      const iconUrl = entry.imageUrl ?? null
      if (iconUrl) imageUrlByUnique.set(entry.uniqueName, iconUrl)
      const libraryRef: MarketLibraryRef | null = entry.id ? { kind, id: entry.id } : null
      if (libraryRef) libraryByUnique.set(entry.uniqueName, libraryRef)
      const nameKey = normalizeName(entry.nameEn)
      if (kind === 'mod') {
        const mod = entry as (typeof options.catalog.mods)[number]
        const lastEffect = Array.isArray(mod.effects) && mod.effects.length
          ? mod.effects[mod.effects.length - 1]
          : null
        const modMeta: MarketModMeta = {
          rarityKey: mod.rarity ?? null,
          typeName: mod.compatName || mod.type || '',
          baseDrain: mod.baseDrain ?? null,
          fusionLimit: mod.fusionLimit ?? null,
          compatName: mod.compatName ?? null,
          polarity: mod.polarity ?? null,
          effectZh: cleanEffectText(lastEffect?.zh ?? mod.descriptionZh),
          effectEn: cleanEffectText(lastEffect?.en ?? mod.descriptionEn),
        }
        modMetaByUnique.set(entry.uniqueName, modMeta)
        if (nameKey) {
          modMetaByName.set(nameKey, modMeta)
          if (libraryRef) libraryByModName.set(nameKey, libraryRef)
          if (iconUrl) modImageUrlByName.set(nameKey, iconUrl)
        }
      } else if (nameKey) {
        if (libraryRef) libraryByEntityName.set(nameKey, libraryRef)
        if (iconUrl) entityImageUrlByName.set(nameKey, iconUrl)
      }
    }
  }

  const items: MarketItem[] = []
  let excluded = 0
  for (const item of itemsPayload?.data ?? []) {
    if (!item || typeof item !== 'object') continue
    const tags: string[] = Array.isArray(item.tags) ? item.tags.map(String) : []
    if (tags.some((tag) => EXCLUDED_TAGS.has(tag))) {
      excluded += 1
      continue
    }
    const zh = item.i18n?.[WM_ITEMS_LANGUAGE] ?? {}
    const en = item.i18n?.en ?? {}
    const nameEn = String(en.name ?? zh.name ?? item.slug ?? '')
    const nameZh = String(zh.name ?? en.name ?? item.slug ?? '')
    const tagSet = new Set(tags)
    const nameKey = normalizeName(nameEn)
    const isMod = tagSet.has('mod')
    const iconUrl =
      imageUrlByUnique.get(String(item.gameRef ?? '')) ??
      (isMod ? modImageUrlByName.get(nameKey) : entityImageUrlByName.get(nameKey)) ??
      null
    const libraryRef =
      libraryByUnique.get(String(item.gameRef ?? '')) ??
      (isMod ? libraryByModName.get(nameKey) : libraryByEntityName.get(nameKey)) ??
      null
    const modMeta = isMod
      ? (modMetaByUnique.get(String(item.gameRef ?? '')) ?? modMetaByName.get(nameKey) ?? null)
      : null
    items.push({
      id: String(item.id ?? ''),
      slug: String(item.slug ?? ''),
      gameRef: String(item.gameRef ?? ''),
      tags,
      nameEn,
      nameZh,
      nameCn: cnNameForEn(nameEn, nameZh) ?? nameZh,
      iconUrl,
      maxRank: typeof item.maxRank === 'number' ? item.maxRank : null,
      bulkTradable: Boolean(item.bulkTradable),
      subtypes: Array.isArray(item.subtypes) ? item.subtypes.map(String) : [],
      maxAmberStars: typeof item.maxAmberStars === 'number' ? item.maxAmberStars : null,
      maxCyanStars: typeof item.maxCyanStars === 'number' ? item.maxCyanStars : null,
      vaulted: Boolean(item.vaulted),
      ducats: typeof item.ducats === 'number' ? item.ducats : null,
      libraryRef,
      modMeta,
    })
  }
  items.sort((a, b) => a.slug.localeCompare(b.slug))
  if (items.length === 0) warnings.push('Warframe Market item payload returned no items')
  if (items.some((item) => !item.libraryRef)) {
    warnings.push(
      `Market items without catalog libraryRef: ${items.filter((item) => !item.libraryRef).length}`,
    )
  }

  const sources: SourceRef[] = [
    {
      id: 'warframe-market',
      version: wmVersion,
      url: `${WM_API_BASE}/items`,
    },
    { id: 'catalog', version: options.catalog.dataVersion },
  ]
  const snapshot: MarketSnapshot = {
    schemaVersion: 2,
    source: 'warframe.market/v2/items',
    dataVersion: wmVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    excludedTags: [...EXCLUDED_TAGS],
    items,
  }
  return {
    snapshot,
    sources,
    stats: { items: items.length, excluded, wmVersion },
    warnings,
  }
}
