import type {
  CatalogSnapshot,
  CodexSnapshot,
  LibrarySnapshots,
  RelicsSnapshot,
} from './types.js'

function pushIfBlank(errors: string[], label: string, value: unknown): void {
  if (typeof value !== 'string' || value.trim() === '') errors.push(`${label} is blank`)
}

export function validateCatalogSnapshot(snapshot: CatalogSnapshot): string[] {
  const errors: string[] = []
  if (!Number.isInteger(snapshot.schemaVersion) || snapshot.schemaVersion < 1) {
    errors.push('catalog.schemaVersion is invalid')
  }
  if (!snapshot.dataVersion) errors.push('catalog.dataVersion is missing')
  if (!Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    errors.push('catalog.items is empty')
  }
  if (!Array.isArray(snapshot.mods) || snapshot.mods.length === 0) {
    errors.push('catalog.mods is empty')
  }
  if (!Array.isArray(snapshot.resources) || snapshot.resources.length === 0) {
    errors.push('catalog.resources is empty')
  }

  const seenIds = new Set<string>()
  const seenUniques = new Set<string>()
  const entityIds = new Set<string>()

  function checkEntity(
    kind: string,
    entry: { id: string; uniqueName: string; nameEn: string; nameZh: string },
  ): void {
    if (seenIds.has(entry.id)) errors.push(`duplicate id: ${entry.id}`)
    seenIds.add(entry.id)
    if (seenUniques.has(entry.uniqueName)) errors.push(`duplicate uniqueName: ${entry.uniqueName}`)
    seenUniques.add(entry.uniqueName)
    entityIds.add(entry.id)
    pushIfBlank(errors, `${kind} ${entry.id} nameEn`, entry.nameEn)
    pushIfBlank(errors, `${kind} ${entry.id} nameZh`, entry.nameZh)
  }

  for (const item of snapshot.items ?? []) {
    checkEntity('item', item)
    if (!item.category) errors.push(`item ${item.id} category is blank`)
    if (!Array.isArray(item.drops)) errors.push(`item ${item.id} drops is not an array`)
  }
  for (const mod of snapshot.mods ?? []) {
    checkEntity('mod', mod)
    if (!Array.isArray(mod.effects)) errors.push(`mod ${mod.id} effects is not an array`)
  }
  for (const resource of snapshot.resources ?? []) {
    checkEntity('resource', resource)
  }

  for (const [index, dropName] of (snapshot.dropNames ?? []).entries()) {
    if (!dropName.en) errors.push(`dropNames[${index}] has blank en`)
    if (dropName.entityId && !entityIds.has(dropName.entityId)) {
      errors.push(`dropNames[${index}] references missing entityId ${dropName.entityId}`)
    }
  }

  const placeCount = snapshot.places?.length ?? 0
  const rarityCount = snapshot.rarities?.length ?? 0
  const dropNameCount = snapshot.dropNames?.length ?? 0
  for (const [rowIndex, row] of (snapshot.dropRows ?? []).entries()) {
    if (!Array.isArray(row) || row.length < 3) {
      errors.push(`dropRows[${rowIndex}] is malformed`)
      continue
    }
    const [placeIdx, nameIdx, rarityIdx, chance] = row
    if (!Number.isInteger(placeIdx) || placeIdx < 0 || placeIdx >= placeCount) {
      errors.push(`dropRows[${rowIndex}] place index out of range: ${placeIdx}`)
    }
    if (!Number.isInteger(nameIdx) || nameIdx < 0 || nameIdx >= dropNameCount) {
      errors.push(`dropRows[${rowIndex}] name index out of range: ${nameIdx}`)
    }
    if (!Number.isInteger(rarityIdx) || rarityIdx < 0 || rarityIdx >= rarityCount) {
      errors.push(`dropRows[${rowIndex}] rarity index out of range: ${rarityIdx}`)
    }
    if (typeof chance !== 'number' || !Number.isFinite(chance) || chance < 0) {
      errors.push(`dropRows[${rowIndex}] chance is invalid: ${String(chance)}`)
    }
  }
  return errors
}

export function validateCodexSnapshot(snapshot: CodexSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entries) || snapshot.entries.length === 0) {
    errors.push('codex.entries is empty')
  }
  const seenIds = new Set<string>()
  const seenGroupUnique = new Set<string>()
  for (const entry of snapshot.entries ?? []) {
    if (seenIds.has(entry.id)) errors.push(`duplicate codex id: ${entry.id}`)
    seenIds.add(entry.id)
    const groupKey = `${entry.category}\u0000${entry.group}\u0000${entry.uniqueName}`
    if (seenGroupUnique.has(groupKey)) {
      errors.push(`duplicate codex uniqueName in group: ${entry.uniqueName}`)
    }
    seenGroupUnique.add(groupKey)
    pushIfBlank(errors, `codex ${entry.id} nameEn`, entry.nameEn)
    pushIfBlank(errors, `codex ${entry.id} nameZh`, entry.nameZh)
    pushIfBlank(errors, `codex ${entry.id} category`, entry.category)
  }
  return errors
}

export function validateRelicsSnapshot(snapshot: RelicsSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.relics) || snapshot.relics.length === 0) {
    errors.push('relics.relics is empty')
  }
  const refinementCount = snapshot.refinements?.length ?? 0
  const seenIds = new Set<string>()
  const itemIds = new Set(Object.keys(snapshot.items ?? {}))
  for (const relic of snapshot.relics ?? []) {
    if (seenIds.has(relic.id)) errors.push(`duplicate relic id: ${relic.id}`)
    seenIds.add(relic.id)
    pushIfBlank(errors, `relic ${relic.id} nameEn`, relic.nameEn)
    pushIfBlank(errors, `relic ${relic.id} nameZh`, relic.nameZh)
    if (!snapshot.eras.some((era) => era.key === relic.era)) {
      errors.push(`relic ${relic.id} has unknown era: ${relic.era}`)
    }
    for (const reward of relic.rewards ?? []) {
      if (!itemIds.has(reward.itemId)) {
        errors.push(`relic ${relic.id} reward references missing itemId ${reward.itemId}`)
      }
      if (!Array.isArray(reward.chances) || reward.chances.length !== refinementCount) {
        errors.push(`relic ${relic.id} reward ${reward.itemId} chances length mismatch`)
      }
    }
  }
  for (const [key, item] of Object.entries(snapshot.items ?? {})) {
    if (!key) errors.push('relic item has empty key')
    pushIfBlank(errors, `relic item ${key} en`, item.en)
    pushIfBlank(errors, `relic item ${key} zh`, item.zh)
  }
  return errors
}


export function validateLibrarySnapshots(library: LibrarySnapshots): string[] {
  const errors: string[] = []
  const glyphs = library.glyphs?.entries ?? []
  if (glyphs.length === 0) errors.push('library.glyphs.entries is empty')
  const glyphIds = new Set<string>()
  for (const entry of glyphs) {
    if (glyphIds.has(entry.id)) errors.push(`duplicate library glyph id: ${entry.id}`)
    glyphIds.add(entry.id)
    pushIfBlank(errors, `glyph ${entry.id} nameEn`, entry.nameEn)
    pushIfBlank(errors, `glyph ${entry.id} group`, entry.group)
  }
  const palettes = library.palettes?.palettes ?? []
  if (palettes.length === 0) errors.push('library.palettes is empty')
  const paletteIds = new Set<string>()
  for (const palette of palettes) {
    if (paletteIds.has(palette.id)) errors.push(`duplicate library palette id: ${palette.id}`)
    paletteIds.add(palette.id)
    pushIfBlank(errors, `palette ${palette.id} nameEn`, palette.nameEn)
    if (!Array.isArray(palette.colors) || palette.colors.length === 0) {
      errors.push(`palette ${palette.id} has no colors`)
    }
    if (palette.colors.length !== 90) {
      errors.push(`palette ${palette.id} has ${palette.colors.length} colors (expected 90)`)
    }
  }
  const titles = library.titles?.entries ?? []
  if (titles.length === 0) errors.push('library.titles.entries is empty')
  const titleIds = new Set<string>()
  for (const entry of titles) {
    if (titleIds.has(entry.id)) errors.push(`duplicate library title id: ${entry.id}`)
    titleIds.add(entry.id)
    pushIfBlank(errors, `title ${entry.id} nameEn`, entry.nameEn)
    pushIfBlank(errors, `title ${entry.id} titleEn`, entry.titleEn)
  }
  return errors
}

export function validateInvigorationSnapshot(
  snapshot: import('./types.js').InvigorationSnapshot,
): string[] {
  const errors: string[] = []
  if (!snapshot.sourceVersion) errors.push('invigoration.sourceVersion is missing')
  if (!snapshot.poolHash) errors.push('invigoration.poolHash is missing')
  if (!Array.isArray(snapshot.pool) || snapshot.pool.length === 0) {
    errors.push('invigoration.pool is empty')
  }
  const seenSuits = new Set<string>()
  for (const entry of snapshot.pool ?? []) {
    if (seenSuits.has(entry.uniqueName)) {
      errors.push(`duplicate invigoration pool suit: ${entry.uniqueName}`)
    }
    seenSuits.add(entry.uniqueName)
    pushIfBlank(errors, `invigoration pool ${entry.uniqueName} codename`, entry.codename)
    pushIfBlank(errors, `invigoration pool ${entry.uniqueName} nameEn`, entry.nameEn)
    pushIfBlank(errors, `invigoration pool ${entry.uniqueName} nameZh`, entry.nameZh)
    if (!entry.uniqueName.endsWith('BaseSuit')) {
      errors.push(`invigoration pool suit is not a base suit: ${entry.uniqueName}`)
    }
  }
  for (const required of [
    '/Lotus/Powersuits/IronFrame/IronFrameBaseSuit',
    '/Lotus/Powersuits/Alchemist/AlchemistBaseSuit',
  ]) {
    if (!seenSuits.has(required)) errors.push(`invigoration.pool is missing ${required}`)
  }
  const buffs = snapshot.buffs ?? []
  if (!Array.isArray(buffs)) errors.push('invigoration.buffs is not an array')
  const offensive = buffs.filter((buff) => buff.kind === 'offensive')
  const utility = buffs.filter((buff) => buff.kind === 'utility')
  if (offensive.length !== 9) {
    errors.push(`invigoration offensive buffs expected 9, got ${offensive.length}`)
  }
  if (utility.length !== 11) {
    errors.push(`invigoration utility buffs expected 11, got ${utility.length}`)
  }
  const seenBuffs = new Set<string>()
  for (const buff of buffs) {
    if (seenBuffs.has(buff.uniqueName)) {
      errors.push(`duplicate invigoration buff: ${buff.uniqueName}`)
    }
    seenBuffs.add(buff.uniqueName)
    pushIfBlank(errors, `invigoration buff ${buff.uniqueName} effectEn`, buff.effectEn)
    pushIfBlank(errors, `invigoration buff ${buff.uniqueName} effectZh`, buff.effectZh)
  }
  if (utility.filter((buff) => buff.energyBased).length !== 2) {
    errors.push('invigoration utility buffs must flag exactly 2 energy-based buffs')
  }
  return errors
}
