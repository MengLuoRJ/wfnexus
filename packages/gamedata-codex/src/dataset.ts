import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DATA_DIR, SCHEMA_VERSION } from './config.js'
import type { DroptableSection } from './sources/droptables.js'
import type {
  BuildReport,
  CatalogMeta,
  CatalogSnapshot,
  CodexMeta,
  CodexSnapshot,
  DatasetManifest,
  IdMap,
  ImageMap,
  InvigorationSnapshot,
  CraftingSnapshot,
  ComponentsSnapshot,
  CosmeticsSnapshot,
  CurrenciesSnapshot,
  ConsumablesSnapshot,
  RailjackSnapshot,
  LibraryGlyphsSnapshot,
  LibraryPalettesSnapshot,
  LibrarySnapshots,
  LibraryTitlesSnapshot,
  MarketSnapshot,
  RivenSnapshot,
  WorldstateHelpersSnapshot,
  ModuleFileEntry,
  RelicsMeta,
  RelicsSnapshot,
} from './types.js'
import { readJsonFile, writeJsonFile } from './util/fs.js'
import { sha256Hex } from './util/hash.js'

async function writeJsonArtifact(
  dataDir: string,
  relativePath: string,
  value: unknown,
): Promise<ModuleFileEntry> {
  const fullPath = join(dataDir, relativePath)
  await mkdir(dirname(fullPath), { recursive: true })
  const text = JSON.stringify(value)
  const tmp = `${fullPath}.tmp-${process.pid}`
  await writeFile(tmp, text, 'utf8')
  await rename(tmp, fullPath)
  return {
    file: relativePath,
    bytes: Buffer.byteLength(text),
    sha256: sha256Hex(text),
  }
}

export interface ShardFileMeta {
  key: string
  file: string
  count: number
  bytes: number
  sha256: string
}

interface JsonShardIndex<T = unknown> {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  shardKey: string
  shards: ShardFileMeta[]
  entries: T[]
}

function shardSlug(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'other'
}

function groupByShard<T>(
  entries: T[],
  keyFn: (entry: T) => string,
  order: string[] = [],
): { key: string; entries: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const entry of entries) {
    const key = shardSlug(keyFn(entry))
    const list = groups.get(key) ?? []
    list.push(entry)
    groups.set(key, list)
  }
  const orderIndex = new Map(order.map((key, index) => [key, index]))
  return [...groups.entries()]
    .sort((a, b) => {
      const ai = orderIndex.get(a[0]) ?? 999
      const bi = orderIndex.get(b[0]) ?? 999
      return ai - bi || a[0].localeCompare(b[0])
    })
    .map(([key, list]) => ({ key, entries: list }))
}

function modShardKey(mod: { type?: string | null; uniqueName?: string }): string {
  const type = String(mod.type ?? '')
  if (/Riven Mod$/i.test(type)) return 'rivens'
  if (/Focus Way/i.test(type)) return 'focus'
  if (/Mod Set Mod/i.test(type)) return 'sets'
  if (/Plexus Mod|Railjack Mod/i.test(type)) return 'railjack'
  if (/Tektolyst Artifact Mod/i.test(type)) return 'artifact'
  if (/Stance Mod/i.test(type)) return 'stances'
  if (/Companion/i.test(type)) return 'companions'
  if (/^Archwing Mod$|^Arch-Gun Mod$|^Arch-Melee Mod$/i.test(type)) return 'archwing'
  if (/^Warframe Mod$|^Necramech Mod$|^Parazon Mod$|^K-Drive Mod$|^Posture Mod$|^Transmutation Mod$|^Peculiar Mod$/i.test(type)) {
    return 'warframes'
  }
  if (/^Primary Mod$|^Shotgun Mod$/i.test(type)) return 'primary'
  if (/^Secondary Mod$/i.test(type)) return 'secondary'
  if (/^Melee Mod$/i.test(type)) return 'melee'
  return 'other'
}

async function writeShardGroups<T>(
  dataDir: string,
  baseDir: string,
  groups: { key: string; entries: T[] }[],
): Promise<{ shards: ShardFileMeta[]; files: Record<string, ModuleFileEntry> }> {
  const files: Record<string, ModuleFileEntry> = {}
  const shards: ShardFileMeta[] = []
  for (const group of groups) {
    const relativePath = `${baseDir}/${group.key}.json`
    const fileEntry = await writeJsonArtifact(dataDir, relativePath, group.entries)
    files[relativePath] = fileEntry
    shards.push({
      key: group.key,
      file: relativePath,
      count: group.entries.length,
      bytes: fileEntry.bytes,
      sha256: fileEntry.sha256,
    })
  }
  return { shards, files }
}

function makeShardIndex(
  dataVersion: string,
  generatedAt: string,
  shardKey: string,
  shards: ShardFileMeta[],
  entries: unknown[],
): JsonShardIndex {
  return {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    dataGeneratedAt: generatedAt,
    shardKey,
    shards,
    entries,
  }
}

export interface DroptablesEmitInput {
  sections: DroptableSection[]
  sourceUrl?: string
}

export interface EmitInputs {
  catalog: CatalogSnapshot
  codex: CodexSnapshot
  relics: RelicsSnapshot
  library?: LibrarySnapshots
  crafting?: CraftingSnapshot
  riven?: RivenSnapshot
  market?: MarketSnapshot
  worldstate?: WorldstateHelpersSnapshot
  invigoration?: InvigorationSnapshot
  components?: ComponentsSnapshot
  cosmetics?: CosmeticsSnapshot
  currencies?: CurrenciesSnapshot
  consumables?: ConsumablesSnapshot
  railjack?: RailjackSnapshot
  droptables?: DroptablesEmitInput
  ids: IdMap
  images: ImageMap
  report: BuildReport
  sources: DatasetManifest['sources']
  dataVersion: string
  generatedAt: string
}

export async function emitDataset(inputs: EmitInputs, dataDir = DATA_DIR): Promise<DatasetManifest> {
  const {
    catalog,
    codex,
    relics,
    library,
    crafting,
    riven,
    market,
    worldstate,
    invigoration,
    components,
    cosmetics,
    currencies,
    consumables,
    railjack,
    droptables,
    ids,
    images,
    report,
    sources,
    dataVersion,
    generatedAt,
  } = inputs

  const catalogMeta: Omit<CatalogSnapshot, 'items' | 'mods' | 'resources' | 'dropNames' | 'dropRows'> = {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    dataGeneratedAt: generatedAt,
    sources: catalog.sources,
    imageBaseUrl: catalog.imageBaseUrl,
    categories: catalog.categories,
    places: catalog.places,
    rarities: catalog.rarities,
  }
  const codexMeta: Omit<CodexSnapshot, 'entries'> = {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    dataGeneratedAt: generatedAt,
    sources: codex.sources,
    imageBaseUrl: codex.imageBaseUrl,
    categories: codex.categories,
    groups: codex.groups,
    factions: codex.factions,
  }
  const relicsMeta: Omit<RelicsSnapshot, 'items' | 'relics'> = {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    dataGeneratedAt: generatedAt,
    sources: relics.sources,
    refinements: relics.refinements,
    eras: relics.eras,
  }

  const catalogFiles: Record<string, ModuleFileEntry> = {}
  const codexFiles: Record<string, ModuleFileEntry> = {}
  const relicFiles: Record<string, ModuleFileEntry> = {}
  const droptableFiles: Record<string, ModuleFileEntry> = {}
  const libraryFiles: Record<string, ModuleFileEntry> = {}
  const craftingFiles: Record<string, ModuleFileEntry> = {}
  const rivenFiles: Record<string, ModuleFileEntry> = {}
  const marketFiles: Record<string, ModuleFileEntry> = {}
  const worldstateFiles: Record<string, ModuleFileEntry> = {}
  const invigorationFiles: Record<string, ModuleFileEntry> = {}
  const componentsFiles: Record<string, ModuleFileEntry> = {}
  const cosmeticsFiles: Record<string, ModuleFileEntry> = {}
  const currenciesFiles: Record<string, ModuleFileEntry> = {}
  const consumablesFiles: Record<string, ModuleFileEntry> = {}
  const railjackFiles: Record<string, ModuleFileEntry> = {}

  // Legacy aggregate files are replaced by access-boundary shards + lightweight indexes.
  for (const legacy of [
    'catalog/items.json',
    'catalog/mods.json',
    'codex/entries.json',
    'relics/relics.json',
    'cosmetics/entities.json',
    'worldstate/schedules.json',
  ]) {
    await rm(join(dataDir, legacy), { force: true })
  }
  for (const dir of [
    'catalog/items',
    'catalog/mods',
    'codex/categories',
    'relics/eras',
    'cosmetics',
    'worldstate/schedules',
  ]) {
    await rm(join(dataDir, dir), { recursive: true, force: true })
  }

  // Core meta files
  for (const [bucket, relativePath, value] of [
    [catalogFiles, 'catalog/meta.json', catalogMeta],
    [codexFiles, 'codex/meta.json', codexMeta],
    [relicFiles, 'relics/meta.json', relicsMeta],
  ] as [Record<string, ModuleFileEntry>, string, unknown][]) {
    bucket[relativePath] = await writeJsonArtifact(dataDir, relativePath, value)
  }

  // Catalog items: shard by category
  const itemShardOrder = catalog.categories.map((category) => shardSlug(category.key))
  const itemGroups = groupByShard(catalog.items, (item) => item.category, itemShardOrder)
  const itemShards = await writeShardGroups(dataDir, 'catalog/items', itemGroups)
  Object.assign(catalogFiles, itemShards.files)
  const itemShardFile = new Map(itemShards.shards.map((shard) => [shard.key, shard.file]))
  const itemIndexEntries = catalog.items.map((item) => ({
    id: item.id,
    uniqueName: item.uniqueName,
    nameEn: item.nameEn,
    nameZh: item.nameZh,
    nameCn: item.nameCn,
    category: item.category,
    type: item.type,
    imageUrl: item.imageUrl ?? null,
    shard: itemShardFile.get(shardSlug(item.category)) ?? null,
  }))
  catalogFiles['catalog/items/index.json'] = await writeJsonArtifact(
    dataDir,
    'catalog/items/index.json',
    makeShardIndex(dataVersion, generatedAt, 'category', itemShards.shards, itemIndexEntries),
  )

  // Catalog mods: shard by mod type group
  const modShardOrder = [
    'warframes', 'primary', 'secondary', 'melee', 'companions', 'stances', 'archwing',
    'rivens', 'focus', 'railjack', 'sets', 'artifact', 'other',
  ]
  const modGroups = groupByShard(catalog.mods, modShardKey, modShardOrder)
  const modShards = await writeShardGroups(dataDir, 'catalog/mods', modGroups)
  Object.assign(catalogFiles, modShards.files)
  const modShardFile = new Map(modShards.shards.map((shard) => [shard.key, shard.file]))
  const modIndexEntries = catalog.mods.map((mod) => ({
    id: mod.id,
    uniqueName: mod.uniqueName,
    nameEn: mod.nameEn,
    nameZh: mod.nameZh,
    nameCn: mod.nameCn,
    type: mod.type,
    rarity: mod.rarity,
    imageUrl: mod.imageUrl ?? null,
    shard: modShardFile.get(shardSlug(modShardKey(mod))) ?? null,
  }))
  catalogFiles['catalog/mods/index.json'] = await writeJsonArtifact(
    dataDir,
    'catalog/mods/index.json',
    makeShardIndex(dataVersion, generatedAt, 'type', modShards.shards, modIndexEntries),
  )

  catalogFiles['catalog/resources.json'] = await writeJsonArtifact(dataDir, 'catalog/resources.json', catalog.resources)
  catalogFiles['catalog/drop-names.json'] = await writeJsonArtifact(dataDir, 'catalog/drop-names.json', catalog.dropNames)
  catalogFiles['catalog/drop-rows.json'] = await writeJsonArtifact(dataDir, 'catalog/drop-rows.json', catalog.dropRows)

  // Codex: shard by category
  const codexGroups = groupByShard(codex.entries, (entry) => entry.category, codex.categories.map((category) => shardSlug(category.key)))
  const codexShards = await writeShardGroups(dataDir, 'codex/categories', codexGroups)
  Object.assign(codexFiles, codexShards.files)
  const codexShardFile = new Map(codexShards.shards.map((shard) => [shard.key, shard.file]))
  const codexIndexEntries = codex.entries.map((entry) => ({
    id: entry.id,
    uniqueName: entry.uniqueName,
    nameEn: entry.nameEn,
    nameZh: entry.nameZh,
    nameCn: entry.nameCn,
    category: entry.category,
    group: entry.group,
    icon: entry.icon ?? null,
    shard: codexShardFile.get(shardSlug(entry.category)) ?? null,
  }))
  codexFiles['codex/index.json'] = await writeJsonArtifact(
    dataDir,
    'codex/index.json',
    makeShardIndex(dataVersion, generatedAt, 'category', codexShards.shards, codexIndexEntries),
  )

  // Relics: shard by era
  const relicGroups = groupByShard(relics.relics, (relic) => relic.era, ['lith', 'meso', 'neo', 'axi', 'requiem', 'vanguard'])
  const relicShards = await writeShardGroups(dataDir, 'relics/eras', relicGroups)
  Object.assign(relicFiles, relicShards.files)
  const relicShardFile = new Map(relicShards.shards.map((shard) => [shard.key, shard.file]))
  const relicIndexEntries = relics.relics.map((relic) => ({
    id: relic.id,
    uniqueName: relic.uniqueName ?? null,
    legacyId: relic.legacyId ?? null,
    era: relic.era,
    code: relic.code,
    nameEn: relic.nameEn,
    nameZh: relic.nameZh,
    nameCn: relic.nameCn,
    vaulted: relic.vaulted,
    shard: relicShardFile.get(shardSlug(relic.era)) ?? null,
  }))
  relicFiles['relics/index.json'] = await writeJsonArtifact(
    dataDir,
    'relics/index.json',
    makeShardIndex(dataVersion, generatedAt, 'era', relicShards.shards, relicIndexEntries),
  )
  relicFiles['relics/items.json'] = await writeJsonArtifact(dataDir, 'relics/items.json', relics.items)

  if (library) {
    libraryFiles['library/glyphs.json'] = await writeJsonArtifact(dataDir, 'library/glyphs.json', library.glyphs)
    libraryFiles['library/palettes.json'] = await writeJsonArtifact(dataDir, 'library/palettes.json', library.palettes)
    libraryFiles['library/titles.json'] = await writeJsonArtifact(dataDir, 'library/titles.json', library.titles)
  }

  if (crafting) {
    const meta = {
      schemaVersion: crafting.schemaVersion,
      dataVersion,
      dataGeneratedAt: generatedAt,
      sources: crafting.sources,
      imageBaseUrl: crafting.imageBaseUrl,
      categories: crafting.categories,
    }
    craftingFiles['crafting/meta.json'] = await writeJsonArtifact(dataDir, 'crafting/meta.json', meta)
    craftingFiles['crafting/targets.json'] = await writeJsonArtifact(dataDir, 'crafting/targets.json', crafting.targets)
    craftingFiles['crafting/recipes.json'] = await writeJsonArtifact(dataDir, 'crafting/recipes.json', crafting.recipes)
    craftingFiles['crafting/nodes.json'] = await writeJsonArtifact(dataDir, 'crafting/nodes.json', crafting.nodes)
  }

  if (worldstate) {
    const meta = {
      schemaVersion: worldstate.schemaVersion,
      dataVersion,
      dataGeneratedAt: generatedAt,
      sources: worldstate.sources,
    }
    worldstateFiles['worldstate/meta.json'] = await writeJsonArtifact(dataDir, 'worldstate/meta.json', meta)
    worldstateFiles['worldstate/node-levels.json'] = await writeJsonArtifact(dataDir, 'worldstate/node-levels.json', worldstate.nodeLevels)
    worldstateFiles['worldstate/node-names.json'] = await writeJsonArtifact(dataDir, 'worldstate/node-names.json', worldstate.nodeNames)
    worldstateFiles['worldstate/hubs.json'] = await writeJsonArtifact(dataDir, 'worldstate/hubs.json', worldstate.hubs)
    worldstateFiles['worldstate/market-zh.json'] = await writeJsonArtifact(dataDir, 'worldstate/market-zh.json', worldstate.marketZh)
    worldstateFiles['worldstate/rewards.json'] = await writeJsonArtifact(dataDir, 'worldstate/rewards.json', worldstate.rewards)
    worldstateFiles['worldstate/schedules/arbitration.json'] = await writeJsonArtifact(
      dataDir,
      'worldstate/schedules/arbitration.json',
      worldstate.schedules.arbitration,
    )
    worldstateFiles['worldstate/schedules/incursions.json'] = await writeJsonArtifact(
      dataDir,
      'worldstate/schedules/incursions.json',
      worldstate.schedules.incursions,
    )
  }

  if (market) {
    const meta = {
      schemaVersion: market.schemaVersion,
      source: market.source,
      dataVersion: market.dataVersion,
      dataGeneratedAt: generatedAt,
      sources: market.sources,
      excludedTags: market.excludedTags,
    }
    marketFiles['market/meta.json'] = await writeJsonArtifact(dataDir, 'market/meta.json', meta)
    marketFiles['market/items.json'] = await writeJsonArtifact(dataDir, 'market/items.json', market.items)
  }

  if (riven) {
    const meta = {
      schemaVersion: riven.schemaVersion,
      dataVersion,
      dataGeneratedAt: generatedAt,
      sources: riven.sources,
      imageBaseUrl: riven.imageBaseUrl,
      rulesVersion: riven.rulesVersion,
      disposition: riven.disposition,
      maxRank: riven.maxRank,
      classes: riven.classes,
      shapes: riven.shapes,
      loadout: riven.loadout,
      rules: riven.rules,
    }
    rivenFiles['riven/meta.json'] = await writeJsonArtifact(dataDir, 'riven/meta.json', meta)
    rivenFiles['riven/stats.json'] = await writeJsonArtifact(dataDir, 'riven/stats.json', riven.stats)
    rivenFiles['riven/weapons.json'] = await writeJsonArtifact(dataDir, 'riven/weapons.json', riven.weapons)
  }

  if (invigoration) {
    const meta = {
      schemaVersion: invigoration.schemaVersion,
      dataVersion,
      dataGeneratedAt: generatedAt,
      sources: invigoration.sources,
      sourceVersion: invigoration.sourceVersion,
      poolHash: invigoration.poolHash,
    }
    invigorationFiles['invigoration/meta.json'] = await writeJsonArtifact(dataDir, 'invigoration/meta.json', meta)
    invigorationFiles['invigoration/pool.json'] = await writeJsonArtifact(dataDir, 'invigoration/pool.json', invigoration.pool)
    invigorationFiles['invigoration/buffs.json'] = await writeJsonArtifact(dataDir, 'invigoration/buffs.json', invigoration.buffs)
  }

  if (components) {
    componentsFiles['components/entities.json'] = await writeJsonArtifact(
      dataDir,
      'components/entities.json',
      components,
    )
  }
  if (cosmetics) {
    const meta = {
      schemaVersion: cosmetics.schemaVersion,
      dataVersion: cosmetics.dataVersion,
      dataGeneratedAt: cosmetics.dataGeneratedAt,
      sources: cosmetics.sources,
    }
    cosmeticsFiles['cosmetics/meta.json'] = await writeJsonArtifact(dataDir, 'cosmetics/meta.json', meta)
    const cosmeticOrder = [
      'scene', 'decoration', 'noggle', 'simulacrum', 'syandana', 'emote', 'stencil',
      'armor', 'skin', 'sigil', 'ephemera',
    ]
    const cosmeticGroups = groupByShard(cosmetics.entities, (entity) => entity.kind, cosmeticOrder)
    const cosmeticShards = await writeShardGroups(dataDir, 'cosmetics', cosmeticGroups)
    Object.assign(cosmeticsFiles, cosmeticShards.files)
    const cosmeticShardFile = new Map(cosmeticShards.shards.map((shard) => [shard.key, shard.file]))
    const cosmeticIndexEntries = cosmetics.entities.map((entity) => ({
      id: entity.id,
      uniqueName: entity.uniqueName,
      nameEn: entity.nameEn,
      nameZh: entity.nameZh,
      nameCn: entity.nameCn,
      kind: entity.kind,
      imageUrl: entity.imageUrl,
      tradable: entity.tradable,
      shard: cosmeticShardFile.get(shardSlug(entity.kind)) ?? null,
    }))
    cosmeticsFiles['cosmetics/index.json'] = await writeJsonArtifact(
      dataDir,
      'cosmetics/index.json',
      makeShardIndex(cosmetics.dataVersion, cosmetics.dataGeneratedAt, 'kind', cosmeticShards.shards, cosmeticIndexEntries),
    )
  }
  if (currencies) {
    currenciesFiles['currencies/currencies.json'] = await writeJsonArtifact(
      dataDir,
      'currencies/currencies.json',
      currencies,
    )
  }
  if (consumables) {
    consumablesFiles['consumables/entities.json'] = await writeJsonArtifact(
      dataDir,
      'consumables/entities.json',
      consumables,
    )
  }
  if (railjack) {
    railjackFiles['railjack/parts.json'] = await writeJsonArtifact(
      dataDir,
      'railjack/parts.json',
      railjack,
    )
  }

  let droptableCounts: Record<string, number> | undefined
  if (droptables) {
    const sectionMeta = droptables.sections.map((section) => ({
      id: section.id,
      title: section.title,
      count: section.entries.length,
    }))
    droptableCounts = {
      sections: droptables.sections.length,
      totalEntries: droptables.sections.reduce((sum, section) => sum + section.entries.length, 0),
    }
    droptableFiles['droptables/meta.json'] = await writeJsonArtifact(dataDir, 'droptables/meta.json', {
      schemaVersion: SCHEMA_VERSION,
      dataVersion,
      dataGeneratedAt: generatedAt,
      source: {
        url: droptables.sourceUrl ?? 'https://www.warframe.com/droptables',
        version: 'warframe.com/droptables',
      },
      sections: sectionMeta,
    })
    for (const section of droptables.sections) {
      const relativePath = `droptables/sections/${section.id}.json`
      droptableFiles[relativePath] = await writeJsonArtifact(dataDir, relativePath, section.entries)
      droptableCounts[section.id] = section.entries.length
    }
  }

  const shared: Record<string, ModuleFileEntry> = {}
  shared['ids.json'] = await writeJsonArtifact(dataDir, 'ids.json', ids)
  shared['images.json'] = await writeJsonArtifact(dataDir, 'images.json', images)
  shared['report.json'] = await writeJsonArtifact(dataDir, 'report.json', report)

  const manifest: DatasetManifest = {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    generatedAt,
    sources,
    modules: {
      catalog: {
        files: catalogFiles,
        counts: {
          items: catalog.items.length,
          mods: catalog.mods.length,
          resources: catalog.resources.length,
          dropNames: catalog.dropNames.length,
          dropRows: catalog.dropRows.length,
          places: catalog.places.length,
        },
      },
      codex: {
        files: codexFiles,
        counts: { entries: codex.entries.length },
      },
      relics: {
        files: relicFiles,
        counts: {
          relics: relics.relics.length,
          rewardItems: Object.keys(relics.items).length,
        },
      },
      ...(library
        ? {
            library: {
              files: libraryFiles,
              counts: {
                glyphs: library.glyphs.entries.length,
                palettes: library.palettes.palettes.length,
                titles: library.titles.entries.length,
                paletteColors: library.palettes.palettes.reduce(
                  (sum, palette) => sum + palette.colors.length,
                  0,
                ),
              },
            },
          }
        : {}),
      ...(crafting
        ? {
            crafting: {
              files: craftingFiles,
              counts: {
                targets: crafting.targets.length,
                recipes: Object.keys(crafting.recipes).length,
                nodes: Object.keys(crafting.nodes).length,
              },
            },
          }
        : {}),
      ...(riven
        ? {
            riven: {
              files: rivenFiles,
              counts: {
                weapons: riven.weapons.length,
                stats: riven.stats.length,
              },
            },
          }
        : {}),
      ...(market
        ? {
            market: {
              files: marketFiles,
              counts: { items: market.items.length },
            },
          }
        : {}),
      ...(worldstate
        ? {
            worldstate: {
              files: worldstateFiles,
              counts: {
                nodeLevels: Object.keys(worldstate.nodeLevels).length,
                nodeNames: Object.keys(worldstate.nodeNames?.cnByKey ?? {}).length,
                hubs: Object.keys(worldstate.hubs?.generated ?? {}).length,
                marketZh: Object.keys(worldstate.marketZh).length,
                sortieRewards: worldstate.rewards.sortie.length,
                bounties: Object.keys(worldstate.rewards.bounties).length,
                arbitrationEntries: worldstate.schedules.arbitration.entries.length,
                incursionEntries: worldstate.schedules.incursions.entries.length,
              },
            },
          }
        : {}),
      ...(invigoration
        ? {
            invigoration: {
              files: invigorationFiles,
              counts: {
                pool: invigoration.pool.length,
                buffs: invigoration.buffs.length,
              },
            },
          }
        : {}),
      ...(components
        ? {
            components: {
              files: componentsFiles,
              counts: { entities: components.entities.length },
            },
          }
        : {}),
      ...(cosmetics
        ? {
            cosmetics: {
              files: cosmeticsFiles,
              counts: { entities: cosmetics.entities.length },
            },
          }
        : {}),
      ...(currencies
        ? {
            currencies: {
              files: currenciesFiles,
              counts: { entities: currencies.entities.length },
            },
          }
        : {}),
      ...(consumables
        ? {
            consumables: {
              files: consumablesFiles,
              counts: { entities: consumables.entities.length },
            },
          }
        : {}),
      ...(railjack
        ? {
            railjack: {
              files: railjackFiles,
              counts: { entities: railjack.entities.length },
            },
          }
        : {}),
      ...(droptables
        ? { droptables: { files: droptableFiles, counts: droptableCounts ?? {} } }
        : {}),
    },
    shared,
  }
  await writeJsonFile(join(dataDir, 'index.json'), manifest, true)
  return manifest
}

async function readArtifact<T>(dataDir: string, relativePath: string): Promise<T> {
  return readJsonFile<T>(join(dataDir, relativePath))
}

async function readShardIndex(dataDir: string, relativePath: string): Promise<JsonShardIndex> {
  return readArtifact<JsonShardIndex>(dataDir, relativePath)
}

async function loadShardEntries<T>(dataDir: string, index: JsonShardIndex): Promise<T[]> {
  const shards = await Promise.all(
    index.shards.map((shard) => readArtifact<T[]>(dataDir, shard.file)),
  )
  return shards.flat()
}

export async function loadDatasetManifest(dataDir = DATA_DIR): Promise<DatasetManifest> {
  return readArtifact<DatasetManifest>(dataDir, 'index.json')
}

export async function loadCatalogSnapshot(dataDir = DATA_DIR): Promise<CatalogSnapshot> {
  const [meta, itemsIndex, modsIndex, resources, dropNames, dropRows] = await Promise.all([
    readArtifact<CatalogMeta>(dataDir, 'catalog/meta.json'),
    readShardIndex(dataDir, 'catalog/items/index.json'),
    readShardIndex(dataDir, 'catalog/mods/index.json'),
    readArtifact<CatalogSnapshot['resources']>(dataDir, 'catalog/resources.json'),
    readArtifact<CatalogSnapshot['dropNames']>(dataDir, 'catalog/drop-names.json'),
    readArtifact<CatalogSnapshot['dropRows']>(dataDir, 'catalog/drop-rows.json'),
  ])
  const [items, mods] = await Promise.all([
    loadShardEntries<CatalogSnapshot['items'][number]>(dataDir, itemsIndex),
    loadShardEntries<CatalogSnapshot['mods'][number]>(dataDir, modsIndex),
  ])
  mods.sort((a, b) => a.nameEn.localeCompare(b.nameEn) || a.id.localeCompare(b.id))
  return { ...meta, items, mods, resources, dropNames, dropRows }
}

export async function loadCodexSnapshot(dataDir = DATA_DIR): Promise<CodexSnapshot> {
  const [meta, index] = await Promise.all([
    readArtifact<CodexMeta>(dataDir, 'codex/meta.json'),
    readShardIndex(dataDir, 'codex/index.json'),
  ])
  const entries = await loadShardEntries<CodexSnapshot['entries'][number]>(dataDir, index)
  return { ...meta, entries }
}

export async function loadRelicsSnapshot(dataDir = DATA_DIR): Promise<RelicsSnapshot> {
  const [meta, items, index] = await Promise.all([
    readArtifact<RelicsMeta>(dataDir, 'relics/meta.json'),
    readArtifact<RelicsSnapshot['items']>(dataDir, 'relics/items.json'),
    readShardIndex(dataDir, 'relics/index.json'),
  ])
  const relics = await loadShardEntries<RelicsSnapshot['relics'][number]>(dataDir, index)
  return { ...meta, items, relics }
}

export async function loadCraftingSnapshot(dataDir = DATA_DIR): Promise<CraftingSnapshot> {
  const [meta, targets, recipes, nodes] = await Promise.all([
    readArtifact<Omit<CraftingSnapshot, 'targets' | 'recipes' | 'nodes'>>(dataDir, 'crafting/meta.json'),
    readArtifact<CraftingSnapshot['targets']>(dataDir, 'crafting/targets.json'),
    readArtifact<CraftingSnapshot['recipes']>(dataDir, 'crafting/recipes.json'),
    readArtifact<CraftingSnapshot['nodes']>(dataDir, 'crafting/nodes.json'),
  ])
  return { ...meta, targets, recipes, nodes }
}

export async function loadRivenSnapshot(dataDir = DATA_DIR): Promise<RivenSnapshot> {
  const [meta, stats, weapons] = await Promise.all([
    readArtifact<Omit<RivenSnapshot, 'stats' | 'weapons'>>(dataDir, 'riven/meta.json'),
    readArtifact<RivenSnapshot['stats']>(dataDir, 'riven/stats.json'),
    readArtifact<RivenSnapshot['weapons']>(dataDir, 'riven/weapons.json'),
  ])
  return { ...meta, stats, weapons }
}

export async function loadWorldstateHelpers(
  dataDir = DATA_DIR,
): Promise<WorldstateHelpersSnapshot> {
  const [meta, nodeLevels, nodeNames, hubs, marketZh, rewards, arbitration, incursions] = await Promise.all([
    readArtifact<Omit<WorldstateHelpersSnapshot, 'nodeLevels' | 'nodeNames' | 'hubs' | 'marketZh' | 'rewards' | 'schedules'>>(
      dataDir,
      'worldstate/meta.json',
    ),
    readArtifact<WorldstateHelpersSnapshot['nodeLevels']>(dataDir, 'worldstate/node-levels.json'),
    readArtifact<WorldstateHelpersSnapshot['nodeNames']>(dataDir, 'worldstate/node-names.json'),
    readArtifact<WorldstateHelpersSnapshot['hubs']>(dataDir, 'worldstate/hubs.json'),
    readArtifact<WorldstateHelpersSnapshot['marketZh']>(dataDir, 'worldstate/market-zh.json'),
    readArtifact<WorldstateHelpersSnapshot['rewards']>(dataDir, 'worldstate/rewards.json'),
    readArtifact<WorldstateHelpersSnapshot['schedules']['arbitration']>(
      dataDir,
      'worldstate/schedules/arbitration.json',
    ),
    readArtifact<WorldstateHelpersSnapshot['schedules']['incursions']>(
      dataDir,
      'worldstate/schedules/incursions.json',
    ),
  ])
  const schedules: WorldstateHelpersSnapshot['schedules'] = { arbitration, incursions }
  return { ...meta, nodeLevels, nodeNames, hubs, marketZh, rewards, schedules }
}

export async function loadInvigorationSnapshot(
  dataDir = DATA_DIR,
): Promise<InvigorationSnapshot> {
  const [meta, pool, buffs] = await Promise.all([
    readArtifact<Omit<InvigorationSnapshot, 'pool' | 'buffs'>>(dataDir, 'invigoration/meta.json'),
    readArtifact<InvigorationSnapshot['pool']>(dataDir, 'invigoration/pool.json'),
    readArtifact<InvigorationSnapshot['buffs']>(dataDir, 'invigoration/buffs.json'),
  ])
  return { ...meta, pool, buffs }
}

export async function loadComponentsSnapshot(dataDir = DATA_DIR): Promise<ComponentsSnapshot> {
  return readArtifact<ComponentsSnapshot>(dataDir, 'components/entities.json')
}

export async function loadCosmeticsSnapshot(dataDir = DATA_DIR): Promise<CosmeticsSnapshot> {
  const [meta, index] = await Promise.all([
    readArtifact<Omit<CosmeticsSnapshot, 'entities'>>(dataDir, 'cosmetics/meta.json'),
    readShardIndex(dataDir, 'cosmetics/index.json'),
  ])
  const entities = await loadShardEntries<CosmeticsSnapshot['entities'][number]>(dataDir, index)
  return { ...meta, entities }
}

export async function loadCurrenciesSnapshot(dataDir = DATA_DIR): Promise<CurrenciesSnapshot> {
  return readArtifact<CurrenciesSnapshot>(dataDir, 'currencies/currencies.json')
}

export async function loadConsumablesSnapshot(dataDir = DATA_DIR): Promise<ConsumablesSnapshot> {
  return readArtifact<ConsumablesSnapshot>(dataDir, 'consumables/entities.json')
}

export async function loadRailjackSnapshot(dataDir = DATA_DIR): Promise<RailjackSnapshot> {
  return readArtifact<RailjackSnapshot>(dataDir, 'railjack/parts.json')
}

export async function loadMarketSnapshot(dataDir = DATA_DIR): Promise<MarketSnapshot> {
  const [meta, items] = await Promise.all([
    readArtifact<Omit<MarketSnapshot, 'items'>>(dataDir, 'market/meta.json'),
    readArtifact<MarketSnapshot['items']>(dataDir, 'market/items.json'),
  ])
  return { ...meta, items }
}

export async function loadLibraryGlyphs(dataDir = DATA_DIR): Promise<LibraryGlyphsSnapshot> {
  return readArtifact<LibraryGlyphsSnapshot>(dataDir, 'library/glyphs.json')
}

export async function loadLibraryPalettes(dataDir = DATA_DIR): Promise<LibraryPalettesSnapshot> {
  return readArtifact<LibraryPalettesSnapshot>(dataDir, 'library/palettes.json')
}

export async function loadLibraryTitles(dataDir = DATA_DIR): Promise<LibraryTitlesSnapshot> {
  return readArtifact<LibraryTitlesSnapshot>(dataDir, 'library/titles.json')
}

export async function loadLibrarySnapshots(dataDir = DATA_DIR): Promise<LibrarySnapshots> {
  const [glyphs, palettes, titles] = await Promise.all([
    loadLibraryGlyphs(dataDir),
    loadLibraryPalettes(dataDir),
    loadLibraryTitles(dataDir),
  ])
  return { glyphs, palettes, titles }
}

export interface DroptablesMetaFile {
  schemaVersion: number
  dataVersion: string
  dataGeneratedAt: string
  source: { url: string; version: string }
  sections: { id: string; title: string; count: number }[]
}

export async function loadDroptablesMeta(dataDir = DATA_DIR): Promise<DroptablesMetaFile> {
  return readArtifact<DroptablesMetaFile>(dataDir, 'droptables/meta.json')
}

export async function loadDroptableSection(
  sectionId: string,
  dataDir = DATA_DIR,
): Promise<import('./sources/droptables.js').DroptableEntry[]> {
  return readArtifact<import('./sources/droptables.js').DroptableEntry[]>(
    dataDir,
    `droptables/sections/${sectionId}.json`,
  )
}

export async function loadDroptablesSections(dataDir = DATA_DIR): Promise<DroptableSection[]> {
  const meta = await loadDroptablesMeta(dataDir)
  const sections: DroptableSection[] = []
  for (const section of meta.sections) {
    const entries = await loadDroptableSection(section.id, dataDir)
    sections.push({ id: section.id, title: section.title, entries })
  }
  return sections
}

export async function loadIdMap(dataDir = DATA_DIR): Promise<IdMap> {
  return readArtifact<IdMap>(dataDir, 'ids.json')
}

export async function loadImageMap(dataDir = DATA_DIR): Promise<ImageMap> {
  return readArtifact<ImageMap>(dataDir, 'images.json')
}

export async function loadBuildReport(dataDir = DATA_DIR): Promise<BuildReport> {
  return readArtifact<BuildReport>(dataDir, 'report.json')
}

export async function verifyManifestFiles(dataDir = DATA_DIR): Promise<string[]> {
  const errors: string[] = []
  let manifest: DatasetManifest
  try {
    manifest = await loadDatasetManifest(dataDir)
  } catch (error) {
    return [`Unable to read index.json: ${error instanceof Error ? error.message : String(error)}`]
  }
  const allEntries: ModuleFileEntry[] = [
    ...Object.values(manifest.modules.catalog?.files ?? {}),
    ...Object.values(manifest.modules.codex?.files ?? {}),
    ...Object.values(manifest.modules.relics?.files ?? {}),
    ...Object.values(manifest.modules.library?.files ?? {}),
    ...Object.values(manifest.modules.droptables?.files ?? {}),
    ...Object.values(manifest.modules.crafting?.files ?? {}),
    ...Object.values(manifest.modules.riven?.files ?? {}),
    ...Object.values(manifest.modules.market?.files ?? {}),
    ...Object.values(manifest.modules.worldstate?.files ?? {}),
    ...Object.values(manifest.modules.invigoration?.files ?? {}),
    ...Object.values(manifest.modules.components?.files ?? {}),
    ...Object.values(manifest.modules.cosmetics?.files ?? {}),
    ...Object.values(manifest.modules.currencies?.files ?? {}),
    ...Object.values(manifest.modules.consumables?.files ?? {}),
    ...Object.values(manifest.modules.railjack?.files ?? {}),
    ...Object.values(manifest.shared ?? {}),
  ]
  for (const entry of allEntries) {
    try {
      const buffer = await readFile(join(dataDir, entry.file))
      if (buffer.length !== entry.bytes) {
        errors.push(`${entry.file}: size mismatch (${buffer.length} !== ${entry.bytes})`)
        continue
      }
      const digest = sha256Hex(buffer.toString('utf8'))
      if (digest !== entry.sha256) errors.push(`${entry.file}: sha256 mismatch`)
    } catch {
      errors.push(`${entry.file}: missing`)
    }
  }
  return errors
}
