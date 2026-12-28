import { fetchDrops, fetchItems, fetchMods, fetchResources } from '@/api/database'
import { fetchCodexEntries, type CodexCategory } from '@/api/codex'
import { fetchLibraryGlyphs, fetchLibraryPalettes, fetchLibraryTitles } from '@/api/library'
import type { WorldStateLang } from '@/api/worldstate'

export type LibrarySearchKind =
  | 'item'
  | 'mod'
  | 'resource'
  | 'drop'
  | 'codex'
  | 'glyph'
  | 'palette'
  | 'title'

export interface LibrarySearchResult {
  key: string
  kind: LibrarySearchKind
  id: string
  name: string
  subtitle: string
  imageUrl: string | null
  preview?: string[]
  category?: CodexCategory
  query?: string
}

const LIMIT_PER_KIND = 6

const CODEX_CATEGORIES: CodexCategory[] = [
  'enemies',
  'fish',
  'conservation',
  'objects',
  'lore',
  'quests',
]

function settled<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch(() => fallback)
}

export async function searchLibrary(
  lang: WorldStateLang,
  query: string,
): Promise<LibrarySearchResult[]> {
  const q = query.trim()
  if (!q) return []
  const [items, mods, resources, drops, codexLists, glyphs, palettes, titles] = await Promise.all([
    settled(fetchItems(lang, { q, page: 1 }), null),
    settled(fetchMods(lang, { q, page: 1 }), null),
    settled(fetchResources(lang, { q, page: 1 }), null),
    settled(fetchDrops(lang, { q, page: 1 }), null),
    Promise.all(
      CODEX_CATEGORIES.map((category) =>
        settled(fetchCodexEntries(lang, { category, q, page: 1 }), null),
      ),
    ),
    settled(fetchLibraryGlyphs(lang, { q, page: 1 }), null),
    settled(fetchLibraryPalettes(lang, { q }), null),
    settled(fetchLibraryTitles(lang, { q, page: 1 }), null),
  ])

  const results: LibrarySearchResult[] = []

  for (const entry of items?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `item-${entry.id}`,
      kind: 'item',
      id: entry.id,
      name: entry.name,
      subtitle: entry.categoryName || entry.typeName,
      imageUrl: entry.imageUrl,
    })
  }
  for (const entry of mods?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `mod-${entry.id}`,
      kind: 'mod',
      id: entry.id,
      name: entry.name,
      subtitle: entry.typeName,
      imageUrl: entry.imageUrl,
    })
  }
  for (const entry of resources?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `resource-${entry.id}`,
      kind: 'resource',
      id: entry.id,
      name: entry.name,
      subtitle: entry.typeName,
      imageUrl: entry.imageUrl,
    })
  }
  for (const entry of drops?.groups.slice(0, LIMIT_PER_KIND) ?? []) {
    const first = entry.drops[0]
    if (!first) continue
    results.push({
      key: `drop-${entry.place}`,
      kind: 'drop',
      id: entry.place,
      name: entry.place,
      subtitle: entry.drops
        .slice(0, 3)
        .map((drop) => drop.item)
        .join(' · '),
      imageUrl: null,
      query: q,
    })
  }
  const seenCodex = new Set<string>()
  for (const list of codexLists) {
    for (const entry of list?.items.slice(0, LIMIT_PER_KIND) ?? []) {
      const signature = `${entry.name}|${entry.groupName}`
      if (seenCodex.has(signature)) continue
      seenCodex.add(signature)
      results.push({
        key: `codex-${entry.id}`,
        kind: 'codex',
        id: entry.id,
        name: entry.name,
        subtitle: `${entry.categoryName} · ${entry.groupName}`,
        imageUrl: entry.imageUrl,
        category: entry.category,
      })
    }
  }
  for (const entry of glyphs?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `glyph-${entry.id}`,
      kind: 'glyph',
      id: entry.id,
      name: entry.name,
      subtitle: entry.groupName,
      imageUrl: entry.imageUrl,
    })
  }
  for (const entry of palettes?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `palette-${entry.id}`,
      kind: 'palette',
      id: entry.id,
      name: entry.name,
      subtitle: entry.nameEn,
      imageUrl: null,
      preview: entry.preview.slice(0, 10),
    })
  }
  for (const entry of titles?.items.slice(0, LIMIT_PER_KIND) ?? []) {
    results.push({
      key: `title-${entry.id}`,
      kind: 'title',
      id: entry.id,
      name: entry.name,
      subtitle: entry.titleTemplate,
      imageUrl: null,
    })
  }

  const order: LibrarySearchKind[] = [
    'item',
    'mod',
    'resource',
    'drop',
    'codex',
    'glyph',
    'palette',
    'title',
  ]
  return results.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
}
