import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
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
  LibraryGlyphsSnapshot,
  LibraryPalettesSnapshot,
  LibrarySnapshots,
  LibraryTitlesSnapshot,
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

export interface DroptablesEmitInput {
  sections: DroptableSection[]
  sourceUrl?: string
}

export interface EmitInputs {
  catalog: CatalogSnapshot
  codex: CodexSnapshot
  relics: RelicsSnapshot
  library?: LibrarySnapshots
  invigoration?: InvigorationSnapshot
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
    invigoration,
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
  const invigorationFiles: Record<string, ModuleFileEntry> = {}

  const entries: [Record<string, ModuleFileEntry>, string, unknown][] = [
    [catalogFiles, 'catalog/meta.json', catalogMeta],
    [catalogFiles, 'catalog/items.json', catalog.items],
    [catalogFiles, 'catalog/mods.json', catalog.mods],
    [catalogFiles, 'catalog/resources.json', catalog.resources],
    [catalogFiles, 'catalog/drop-names.json', catalog.dropNames],
    [catalogFiles, 'catalog/drop-rows.json', catalog.dropRows],
    [codexFiles, 'codex/meta.json', codexMeta],
    [codexFiles, 'codex/entries.json', codex.entries],
    [relicFiles, 'relics/meta.json', relicsMeta],
    [relicFiles, 'relics/items.json', relics.items],
    [relicFiles, 'relics/relics.json', relics.relics],
  ]

  for (const [bucket, relativePath, value] of entries) {
    const entry = await writeJsonArtifact(dataDir, relativePath, value)
    bucket[relativePath] = entry
  }

  if (library) {
    libraryFiles['library/glyphs.json'] = await writeJsonArtifact(dataDir, 'library/glyphs.json', library.glyphs)
    libraryFiles['library/palettes.json'] = await writeJsonArtifact(dataDir, 'library/palettes.json', library.palettes)
    libraryFiles['library/titles.json'] = await writeJsonArtifact(dataDir, 'library/titles.json', library.titles)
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

export async function loadDatasetManifest(dataDir = DATA_DIR): Promise<DatasetManifest> {
  return readArtifact<DatasetManifest>(dataDir, 'index.json')
}

export async function loadCatalogSnapshot(dataDir = DATA_DIR): Promise<CatalogSnapshot> {
  const [meta, items, mods, resources, dropNames, dropRows] = await Promise.all([
    readArtifact<CatalogMeta>(dataDir, 'catalog/meta.json'),
    readArtifact<CatalogSnapshot['items']>(dataDir, 'catalog/items.json'),
    readArtifact<CatalogSnapshot['mods']>(dataDir, 'catalog/mods.json'),
    readArtifact<CatalogSnapshot['resources']>(dataDir, 'catalog/resources.json'),
    readArtifact<CatalogSnapshot['dropNames']>(dataDir, 'catalog/drop-names.json'),
    readArtifact<CatalogSnapshot['dropRows']>(dataDir, 'catalog/drop-rows.json'),
  ])
  return { ...meta, items, mods, resources, dropNames, dropRows }
}

export async function loadCodexSnapshot(dataDir = DATA_DIR): Promise<CodexSnapshot> {
  const [meta, entries] = await Promise.all([
    readArtifact<CodexMeta>(dataDir, 'codex/meta.json'),
    readArtifact<CodexSnapshot['entries']>(dataDir, 'codex/entries.json'),
  ])
  return { ...meta, entries }
}

export async function loadRelicsSnapshot(dataDir = DATA_DIR): Promise<RelicsSnapshot> {
  const [meta, items, relics] = await Promise.all([
    readArtifact<RelicsMeta>(dataDir, 'relics/meta.json'),
    readArtifact<RelicsSnapshot['items']>(dataDir, 'relics/items.json'),
    readArtifact<RelicsSnapshot['relics']>(dataDir, 'relics/relics.json'),
  ])
  return { ...meta, items, relics }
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
    ...Object.values(manifest.modules.invigoration?.files ?? {}),
    ...Object.values(manifest.modules.droptables?.files ?? {}),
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
