import type { DroptableEntry } from '../sources/droptables.js'

export const DUPLICATE_DROP_SECTIONS = new Set(['modByDrop', 'blueprintByDrop', 'resourceByDrop'])
export const NON_DROP_SECTIONS = new Set(['relicRewards'])

/**
 * Official droptables page uses a wider rarity vocabulary than WFCD.
 * Normalize the display labels to the rarity keys used by the catalog snapshot.
 */
export function normalizeDroptableRarity(rarity: string): string {
  const trimmed = rarity.trim()
  switch (trimmed.toLowerCase()) {
    case 'very common':
      return 'Common'
    case 'ultra rare':
      return 'Rare'
    case 'beyond legendary (under review)':
      return 'Legendary'
    default:
      return trimmed
  }
}

/**
 * Normalize places for WFCD reconciliation: drop HTML tags, the "Event: " prefix
 * and the " Extra" suffix used by the official page for secondary drop tables.
 */
export function normalizeDroptablePlace(place: string): string {
  return place
    .replace(/<[^>]+>/g, '')
    .replace(/^Event:\s*/i, '')
    .replace(/\s+Extra$/i, '')
    .trim()
}

export function isCatalogDropEntry(
  entry: Pick<DroptableEntry, 'section'>,
): boolean {
  return !NON_DROP_SECTIONS.has(entry.section) && !DUPLICATE_DROP_SECTIONS.has(entry.section)
}

export function officialEntryPlace(entry: Pick<DroptableEntry, 'source' | 'rotation' | 'group'>): string {
  const source = entry.source ?? entry.group ?? ''
  return entry.rotation ? `${source}, ${entry.rotation}` : source
}

export function normalizedDropRowKey(input: {
  place: string
  item: string
  rarity: string
  chance: number
}): string {
  return [
    normalizeDroptablePlace(input.place).toLowerCase(),
    input.item.trim().toLowerCase(),
    normalizeDroptableRarity(input.rarity).toLowerCase(),
    String(input.chance),
  ].join('|')
}

export function officialDropRowKey(entry: DroptableEntry): string {
  return normalizedDropRowKey({
    place: officialEntryPlace(entry),
    item: entry.item,
    rarity: entry.rarity,
    chance: entry.chance,
  })
}

export interface MergedDropRow {
  place: string
  item: string
  rarity: string
  chance: number
  source: 'official' | 'wfcd'
}

function cleanDropPlace(value: unknown): string {
  return String(value ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/^Event:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Official droptables rows take precedence; WFCD rows not represented in the
 * official page are appended so sources not published there (syndicates, conclave,
 * railjack extras, legacy events, ...) keep their coverage.
 */
export function mergeDropSources(
  sections: { entries: DroptableEntry[] }[],
  wfcdDrops: Array<Record<string, unknown>>,
): MergedDropRow[] {
  const rows: MergedDropRow[] = []
  const seen = new Set<string>()
  for (const section of sections) {
    for (const entry of section.entries) {
      if (!isCatalogDropEntry(entry)) continue
      const place = cleanDropPlace(officialEntryPlace(entry))
      const item = entry.item.trim()
      const rarity = normalizeDroptableRarity(entry.rarity)
      const chance = Number(entry.chance)
      if (!place || !item || !Number.isFinite(chance)) continue
      const key = normalizedDropRowKey({ place, item, rarity, chance })
      if (seen.has(key)) continue
      seen.add(key)
      rows.push({ place, item, rarity, chance, source: 'official' })
    }
  }
  for (const raw of wfcdDrops) {
    if (!raw || typeof raw !== 'object') continue
    const place = cleanDropPlace(raw.place)
    const item = typeof raw.item === 'string' ? raw.item.trim() : ''
    const chance = Number(raw.chance)
    if (!place || !item || !Number.isFinite(chance)) continue
    const rarity = normalizeDroptableRarity(String(raw.rarity ?? 'Common'))
    const key = normalizedDropRowKey({ place, item, rarity, chance })
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({ place, item, rarity, chance, source: 'wfcd' })
  }
  return rows
}
