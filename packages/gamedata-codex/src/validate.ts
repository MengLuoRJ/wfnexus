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
    entry: {
      id: string
      uniqueName: string
      nameEn: string
      nameZh: string
      dataSource?: string
    },
  ): void {
    if (seenIds.has(entry.id)) errors.push(`duplicate id: ${entry.id}`)
    seenIds.add(entry.id)
    if (seenUniques.has(entry.uniqueName)) errors.push(`duplicate uniqueName: ${entry.uniqueName}`)
    seenUniques.add(entry.uniqueName)
    entityIds.add(entry.id)
    pushIfBlank(errors, `${kind} ${entry.id} nameEn`, entry.nameEn)
    pushIfBlank(errors, `${kind} ${entry.id} nameZh`, entry.nameZh)
    if (entry.dataSource !== 'official' && entry.dataSource !== 'wfcd') {
      errors.push(`${kind} ${entry.id} dataSource is invalid: ${String(entry.dataSource)}`)
    }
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
    pushIfBlank(errors, `dropNames[${index}] cn`, dropName.cn)
    if (dropName.entity?.module === 'catalog' && !entityIds.has(dropName.entity.id)) {
      errors.push(`dropNames[${index}] references missing catalog entityId ${dropName.entity.id}`)
    }
    if (dropName.entity && (!dropName.entity.module || !dropName.entity.kind || !dropName.entity.id)) {
      errors.push(`dropNames[${index}] has malformed entity ref`)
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

export function validateCraftingSnapshot(snapshot: import('./types.js').CraftingSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.targets) || snapshot.targets.length === 0) {
    errors.push('crafting.targets is empty')
  }
  if (!snapshot.recipes || Object.keys(snapshot.recipes).length === 0) {
    errors.push('crafting.recipes is empty')
  }
  if (!snapshot.nodes || Object.keys(snapshot.nodes).length === 0) {
    errors.push('crafting.nodes is empty')
  }
  const seenIds = new Set<string>()
  const seenUniques = new Set<string>()
  for (const target of snapshot.targets ?? []) {
    if (seenIds.has(target.id)) errors.push(`duplicate crafting target id: ${target.id}`)
    seenIds.add(target.id)
    if (seenUniques.has(target.uniqueName)) {
      errors.push(`duplicate crafting target uniqueName: ${target.uniqueName}`)
    }
    seenUniques.add(target.uniqueName)
    pushIfBlank(errors, `crafting target ${target.id} nameEn`, target.nameEn)
    if (!snapshot.recipes[target.uniqueName]) {
      errors.push(`crafting target ${target.uniqueName} has no recipe`)
    }
    if (!snapshot.nodes[target.uniqueName]) {
      errors.push(`crafting target ${target.uniqueName} has no node`)
    }
  }
  for (const [resultType, recipe] of Object.entries(snapshot.recipes ?? {})) {
    if (!recipe.blueprint) errors.push(`crafting recipe ${resultType} has no blueprint`)
    for (const ingredient of recipe.ingredients ?? []) {
      if (!snapshot.nodes[ingredient.uniqueName]) {
        errors.push(`crafting recipe ${resultType} references missing node: ${ingredient.uniqueName}`)
      }
      if (!Number.isFinite(ingredient.count) || ingredient.count <= 0) {
        errors.push(`crafting recipe ${resultType} has invalid ingredient count`)
      }
    }
  }
  for (const key of Object.keys(snapshot.nodes ?? {})) {
    const node = snapshot.nodes[key]!
    pushIfBlank(errors, `crafting node ${key} nameEn`, node.nameEn)
    pushIfBlank(errors, `crafting node ${key} nameZh`, node.nameZh)
    for (const drop of node.drops ?? []) {
      if (!drop.place || !Number.isFinite(drop.chance)) {
        errors.push(`crafting node ${key} has invalid drop entry`)
      }
    }
  }
  return errors
}

export function validateRivenSnapshot(snapshot: import('./types.js').RivenSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.weapons) || snapshot.weapons.length === 0) {
    errors.push('riven.weapons is empty')
  }
  if (!Array.isArray(snapshot.stats) || snapshot.stats.length === 0) {
    errors.push('riven.stats is empty')
  }
  if (!Array.isArray(snapshot.shapes) || snapshot.shapes.length === 0) {
    errors.push('riven.shapes is empty')
  }
  if (!Array.isArray(snapshot.classes) || snapshot.classes.length === 0) {
    errors.push('riven.classes is empty')
  }
  if (!Number.isFinite(snapshot.disposition)) errors.push('riven.disposition is invalid')
  if (!Number.isInteger(snapshot.maxRank) || snapshot.maxRank <= 0) {
    errors.push('riven.maxRank is invalid')
  }
  if (
    !snapshot.loadout ||
    !Array.isArray(snapshot.loadout.mods) ||
    !Array.isArray(snapshot.loadout.arcanes)
  ) {
    errors.push('riven.loadout is invalid')
  }
  if (
    !snapshot.rules ||
    !Array.isArray(snapshot.rules.qualityGradeThresholds) ||
    typeof snapshot.rules.curseScoringDefault !== 'string'
  ) {
    errors.push('riven.rules is invalid')
  }
  const seenWeaponIds = new Set<string>()
  const seenWeaponNames = new Set<string>()
  for (const weapon of snapshot.weapons ?? []) {
    if (seenWeaponIds.has(weapon.id)) errors.push(`duplicate riven weapon id: ${weapon.id}`)
    seenWeaponIds.add(weapon.id)
    const nameKey = weapon.nameEn.toLowerCase()
    if (seenWeaponNames.has(nameKey)) errors.push(`duplicate riven weapon name: ${weapon.nameEn}`)
    seenWeaponNames.add(nameKey)
    pushIfBlank(errors, `riven weapon ${weapon.id} nameEn`, weapon.nameEn)
    if (!snapshot.classes.includes(weapon.rivenClass)) {
      errors.push(`riven weapon ${weapon.id} has unknown class: ${weapon.rivenClass}`)
    }
  }
  const seenStatIds = new Set<string>()
  for (const stat of snapshot.stats ?? []) {
    if (seenStatIds.has(stat.id)) errors.push(`duplicate riven stat id: ${stat.id}`)
    seenStatIds.add(stat.id)
    pushIfBlank(errors, `riven stat ${stat.id} nameEn`, stat.nameEn)
  }
  return errors
}

export function validateMarketSnapshot(snapshot: import('./types.js').MarketSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    errors.push('market.items is empty')
  }
  const seenIds = new Set<string>()
  const seenSlugs = new Set<string>()
  for (const item of snapshot.items ?? []) {
    if (seenIds.has(item.id)) errors.push(`duplicate market item id: ${item.id}`)
    seenIds.add(item.id)
    if (seenSlugs.has(item.slug)) errors.push(`duplicate market item slug: ${item.slug}`)
    seenSlugs.add(item.slug)
    pushIfBlank(errors, `market item ${item.id} slug`, item.slug)
    pushIfBlank(errors, `market item ${item.id} nameEn`, item.nameEn)
    if (!Array.isArray(item.tags)) errors.push(`market item ${item.id} tags is not an array`)
    if (item.libraryRef && (!item.libraryRef.kind || !item.libraryRef.id)) {
      errors.push(`market item ${item.id} has invalid libraryRef`)
    }
  }
  return errors
}

export function validateWorldstateHelpers(snapshot: import('./types.js').WorldstateHelpersSnapshot): string[] {
  const errors: string[] = []
  if (!snapshot.nodeLevels || typeof snapshot.nodeLevels !== 'object' || Object.keys(snapshot.nodeLevels).length === 0) {
    errors.push('worldstate.nodeLevels is empty')
  }
  for (const [node, pair] of Object.entries(snapshot.nodeLevels ?? {})) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((value) => Number.isFinite(value))) {
      errors.push(`worldstate nodeLevels invalid for ${node}`)
    }
  }
  if (!snapshot.nodeNames || typeof snapshot.nodeNames !== 'object') errors.push('worldstate.nodeNames missing')
  if (!snapshot.hubs || typeof snapshot.hubs !== 'object') errors.push('worldstate.hubs missing')
  if (!snapshot.marketZh || typeof snapshot.marketZh !== 'object') errors.push('worldstate.marketZh missing')
  if (!snapshot.rewards || !Array.isArray(snapshot.rewards.sortie)) {
    errors.push('worldstate.rewards missing')
  } else {
    for (const row of snapshot.rewards.sortie) {
      if (!row.cn) errors.push(`worldstate sortie reward ${row.item} has blank cn`)
    }
    for (const [hubId, levels] of Object.entries(snapshot.rewards.bounties ?? {})) {
      for (const [levelKey, level] of Object.entries(levels ?? {})) {
        for (const rows of Object.values(level?.rotations ?? {})) {
          for (const row of rows ?? []) {
            if (!row.cn) errors.push(`worldstate ${hubId}/${levelKey} reward ${row.item} has blank cn`)
          }
        }
      }
    }
  }
  if (!snapshot.schedules?.arbitration?.entries || !Array.isArray(snapshot.schedules.arbitration.entries)) {
    errors.push('worldstate.schedules.arbitration missing')
  }
  if (!snapshot.schedules?.incursions?.entries || !Array.isArray(snapshot.schedules.incursions.entries)) {
    errors.push('worldstate.schedules.incursions missing')
  }
  for (const entry of snapshot.schedules?.arbitration?.entries ?? []) {
    if (!Number.isFinite(entry.startSeconds) || !entry.nodeKey) {
      errors.push('worldstate arbitration schedule entry is invalid')
      break
    }
  }
  for (const entry of snapshot.schedules?.incursions?.entries ?? []) {
    if (!Number.isFinite(entry.startSeconds) || !Array.isArray(entry.nodes)) {
      errors.push('worldstate incursion schedule entry is invalid')
      break
    }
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


export function validateComponentsSnapshot(snapshot: import('./types.js').ComponentsSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entities) || snapshot.entities.length === 0) {
    errors.push('components.entities is empty')
  }
  const ids = new Set<string>()
  for (const entity of snapshot.entities ?? []) {
    if (ids.has(entity.id)) errors.push(`duplicate component id: ${entity.id}`)
    ids.add(entity.id)
    pushIfBlank(errors, `component ${entity.id} nameEn`, entity.nameEn)
    pushIfBlank(errors, `component ${entity.id} nameZh`, entity.nameZh)
    for (const drop of entity.drops ?? []) {
      if (!drop.place || !Number.isFinite(drop.chance)) errors.push(`component ${entity.id} has invalid drop`)
    }
  }
  return errors
}

export function validateCosmeticsSnapshot(snapshot: import('./types.js').CosmeticsSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entities) || snapshot.entities.length === 0) {
    errors.push('cosmetics.entities is empty')
  }
  const ids = new Set<string>()
  for (const entity of snapshot.entities ?? []) {
    if (ids.has(entity.id)) errors.push(`duplicate cosmetic id: ${entity.id}`)
    ids.add(entity.id)
    pushIfBlank(errors, `cosmetic ${entity.id} nameEn`, entity.nameEn)
    pushIfBlank(errors, `cosmetic ${entity.id} nameZh`, entity.nameZh)
    for (const drop of entity.drops ?? []) {
      if (!drop.place || !Number.isFinite(drop.chance)) errors.push(`cosmetic ${entity.id} has invalid drop`)
    }
  }
  return errors
}

export function validateCurrenciesSnapshot(snapshot: import('./types.js').CurrenciesSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entities) || snapshot.entities.length === 0) {
    errors.push('currencies.entities is empty')
  }
  const ids = new Set<string>()
  for (const entity of snapshot.entities ?? []) {
    if (ids.has(entity.id)) errors.push(`duplicate currency id: ${entity.id}`)
    ids.add(entity.id)
    pushIfBlank(errors, `currency ${entity.id} key`, entity.key)
    pushIfBlank(errors, `currency ${entity.id} nameEn`, entity.nameEn)
    pushIfBlank(errors, `currency ${entity.id} nameZh`, entity.nameZh)
  }
  return errors
}

export function validateConsumablesSnapshot(snapshot: import('./types.js').ConsumablesSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entities) || snapshot.entities.length === 0) {
    errors.push('consumables.entities is empty')
  }
  const ids = new Set<string>()
  for (const entity of snapshot.entities ?? []) {
    if (ids.has(entity.id)) errors.push(`duplicate consumable id: ${entity.id}`)
    ids.add(entity.id)
    pushIfBlank(errors, `consumable ${entity.id} nameEn`, entity.nameEn)
    pushIfBlank(errors, `consumable ${entity.id} nameZh`, entity.nameZh)
  }
  return errors
}

export function validateRailjackSnapshot(snapshot: import('./types.js').RailjackSnapshot): string[] {
  const errors: string[] = []
  if (!Array.isArray(snapshot.entities) || snapshot.entities.length === 0) {
    errors.push('railjack.entities is empty')
  }
  const ids = new Set<string>()
  for (const entity of snapshot.entities ?? []) {
    if (ids.has(entity.id)) errors.push(`duplicate railjack id: ${entity.id}`)
    ids.add(entity.id)
    pushIfBlank(errors, `railjack ${entity.id} nameEn`, entity.nameEn)
    pushIfBlank(errors, `railjack ${entity.id} nameZh`, entity.nameZh)
  }
  return errors
}

export function validateGlobalDropEntityRefs(input: {
  catalog: import('./types.js').CatalogSnapshot
  components?: import('./types.js').ComponentsSnapshot
  cosmetics?: import('./types.js').CosmeticsSnapshot
  currencies?: import('./types.js').CurrenciesSnapshot
  consumables?: import('./types.js').ConsumablesSnapshot
  railjack?: import('./types.js').RailjackSnapshot
  relics?: import('./types.js').RelicsSnapshot
}): string[] {
  const errors: string[] = []
  const modules: Record<string, Set<string>> = {
    catalog: new Set([
      ...(input.catalog.items ?? []).map((x) => x.id),
      ...(input.catalog.mods ?? []).map((x) => x.id),
      ...(input.catalog.resources ?? []).map((x) => x.id),
    ]),
    components: new Set((input.components?.entities ?? []).map((x) => x.id)),
    cosmetics: new Set((input.cosmetics?.entities ?? []).map((x) => x.id)),
    currencies: new Set((input.currencies?.entities ?? []).map((x) => x.id)),
    consumables: new Set((input.consumables?.entities ?? []).map((x) => x.id)),
    railjack: new Set((input.railjack?.entities ?? []).map((x) => x.id)),
    relics: new Set((input.relics?.relics ?? []).map((x) => x.id)),
  }
  for (const entry of input.catalog.dropNames ?? []) {
    const ref = entry.entity
    if (!ref) continue
    const ids = modules[ref.module]
    if (!ids) {
      errors.push(`dropName ${entry.en} references unknown module ${ref.module}`)
    } else if (!ids.has(ref.id)) {
      errors.push(`dropName ${entry.en} references missing ${ref.module} entity ${ref.id}`)
    }
  }
  return errors
}
