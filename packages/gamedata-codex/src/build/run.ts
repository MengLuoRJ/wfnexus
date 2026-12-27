import {
  RAW_EXPORT_REF,
  RAW_EXPORT_BASE,
  SCHEMA_VERSION,
  WFCD_DROPS_BASE,
  WFCD_DROPS_REF,
  WFCD_ITEMS_BASE,
  WFCD_ITEMS_REF,
} from '../config.js'
import { loadDroptablesHtml, loadWfcdDrops } from '../sources/load.js'
import { parseDroptables, parseRelicLocations } from '../sources/droptables.js'
import { isCatalogDropEntry, normalizedDropRowKey, officialDropRowKey } from '../merge/drops.js'
import { buildCatalogSnapshot } from './catalog.js'
import { buildCodexSnapshot } from './codex.js'
import { buildRelicsSnapshot } from './relics.js'
import { buildLibrarySnapshots } from './library.js'
import { buildCraftingSnapshot } from './crafting.js'
import { attachComponentRecipes, buildExtendedEntities } from './extended.js'
import { buildRivenSnapshot, RIVEN_RULES_VERSION } from './riven.js'
import { buildMarketSnapshot } from './market.js'
import { buildWorldstateHelpers } from './worldstate.js'
import { buildInvigorationSnapshot } from './invigoration.js'
import { emitDataset, type EmitInputs } from '../dataset.js'
import { fetchLockPath, missingCachedFiles } from '../fetch.js'
import { buildIdMap, mergeIdMaps } from '../merge/ids.js'
import type {
  BuildReport,
  DatasetManifest,
  ImageMap,
  SourceRef,
} from '../types.js'
import { readJsonFileOrNull } from '../util/fs.js'
import type { FetchLock } from '../fetch.js'
import {
  validateCatalogSnapshot,
  validateCodexSnapshot,
  validateCraftingSnapshot,
  validateLibrarySnapshots,
  validateMarketSnapshot,
  validateRelicsSnapshot,
  validateRivenSnapshot,
  validateWorldstateHelpers,
  validateInvigorationSnapshot,
  validateComponentsSnapshot,
  validateCosmeticsSnapshot,
  validateCurrenciesSnapshot,
  validateConsumablesSnapshot,
  validateRailjackSnapshot,
  validateGlobalDropEntityRefs,
} from '../validate.js'

export async function resolveDataVersion(): Promise<string> {
  const lock = await readJsonFileOrNull<FetchLock>(fetchLockPath())
  const enIndex = lock?.publicExport?.locales?.en?.indexSha256?.slice(0, 8) ?? 'unfetched'
  const zhIndex = lock?.publicExport?.locales?.zh?.indexSha256?.slice(0, 8) ?? 'unfetched'
  const droptables = lock?.droptables?.sha256?.slice(0, 8) ?? 'nodroptables'
  const palettesSource = lock?.library?.palettes?.sha256?.slice(0, 8) ?? 'unfetched'
  const glyphSupplemental = lock?.library?.glyphSupplemental?.sha256?.slice(0, 8) ?? 'unfetched'
  const marketVersion = (lock?.market?.itemsVersion ?? 'unfetched')
    .replace(/[-:TZ.]/g, '')
    .slice(0, 12)
  const wsArb = lock?.worldstate?.arbitration?.sha256?.slice(0, 8) ?? 'unfetched'
  const wsInc = lock?.worldstate?.incursions?.sha256?.slice(0, 8) ?? 'unfetched'
  return [
    `public-export@${enIndex}/${zhIndex}`,
    `raw-export@${RAW_EXPORT_REF.slice(0, 8)}`,
    `wfcd-items@${WFCD_ITEMS_REF.slice(0, 8)}`,
    `wfcd-drops@${WFCD_DROPS_REF.slice(0, 8)}`,
    `droptables@${droptables}`,
    `library@${palettesSource}.${glyphSupplemental}`,
    RIVEN_RULES_VERSION,
    `market@${marketVersion}`,
    `worldstate@${wsArb}.${wsInc}`,
  ].join('+')
}

export function baseSources(): SourceRef[] {
  return [
    {
      id: 'public-export',
      version: 'content.warframe.com/PublicExport index_en/zh',
      url: 'https://content.warframe.com/PublicExport/index_en.txt.lzma',
    },
    {
      id: 'raw-export-plus',
      version: 'warframe-public-export-plus@8ca032d0',
      url: RAW_EXPORT_BASE,
    },
    {
      id: 'wfcd-items',
      version: 'warframe-items@1.1269.87',
      url: WFCD_ITEMS_BASE,
    },
    {
      id: 'wfcd-drops',
      version: 'warframe-drop-data@6e95fef8',
      url: WFCD_DROPS_BASE,
    },
    {
      id: 'droptables',
      version: 'warframe.com/droptables',
      url: 'https://www.warframe.com/droptables',
    },
    {
      id: 'palette-source',
      version: 'warframe-color-picker@4333548',
      url: 'https://cdn.jsdelivr.net/gh/AvroraPolnareff/warframe-color-picker@433354852482ade0c31525b76f82cfbeffac3eb2/v2/src/lib/assets/palettes.json',
    },
    {
      id: 'browse-glyph-supplemental',
      version: 'browse.wf/supplemental-data/glyphs.json',
      url: 'https://browse.wf/supplemental-data/glyphs.json',
    },
    { id: 'overrides', version: 'wfnexus self-maintained CN overrides' },
    {
      id: 'warframe-market',
      version: 'warframe.market/v2/items',
      url: 'https://api.warframe.market/v2/items',
    },
  ]
}

export interface RunBuildOptions {
  generatedAt?: string
  dataVersion?: string
  /** Skip cache completeness check (useful for tests with synthetic caches). */
  allowMissingCache?: boolean
}

export interface RunBuildResult {
  manifest: DatasetManifest
  report: BuildReport
  dataVersion: string
  generatedAt: string
}

export async function runBuild(options: RunBuildOptions = {}): Promise<RunBuildResult> {
  if (!options.allowMissingCache) {
    const missing = missingCachedFiles()
    if (missing.length > 0) {
      throw new Error(
        `Missing upstream cache files (${missing.length}):\n  ${missing.slice(0, 20).join('\n  ')}${missing.length > 20 ? '\n  ...' : ''}\nRun "pnpm --filter @wfnexus/gamedata-codex data:fetch" first.`,
      )
    }
  }
  const generatedAt = options.generatedAt ?? new Date().toISOString()
  const dataVersion = options.dataVersion ?? (await resolveDataVersion())
  const sources = baseSources()

  const catalogResult = await buildCatalogSnapshot({ dataVersion, generatedAt })
  catalogResult.snapshot.sources = sources

  const codexResult = await buildCodexSnapshot({
    dataVersion,
    generatedAt,
    catalog: catalogResult.snapshot,
  })
  codexResult.snapshot.sources = sources

  const relicsResult = await buildRelicsSnapshot({ dataVersion, generatedAt })
  relicsResult.snapshot.sources = sources

  const extendedResult = await buildExtendedEntities({
    catalog: catalogResult.snapshot,
    relics: relicsResult.snapshot,
    dataVersion,
    generatedAt,
  })
  for (const snapshot of [
    extendedResult.components,
    extendedResult.cosmetics,
    extendedResult.currencies,
    extendedResult.consumables,
    extendedResult.railjack,
  ]) {
    snapshot.sources = sources
  }

  const libraryResult = await buildLibrarySnapshots({
    dataVersion,
    generatedAt,
    catalog: catalogResult.snapshot,
  })
  libraryResult.glyphs.sources = sources
  libraryResult.palettes.sources = sources
  libraryResult.titles.sources = sources

  const craftingResult = await buildCraftingSnapshot({
    catalog: catalogResult.snapshot,
    components: extendedResult.components,
    dataVersion,
    generatedAt,
  })
  attachComponentRecipes(extendedResult.components, craftingResult.snapshot)
  const rivenResult = await buildRivenSnapshot({
    catalog: catalogResult.snapshot,
    dataVersion,
    generatedAt,
  })

  const marketResult = await buildMarketSnapshot({
    catalog: catalogResult.snapshot,
    generatedAt,
  })

  const worldstateResult = await buildWorldstateHelpers({
    catalog: catalogResult.snapshot,
    dataVersion,
    generatedAt,
  })

  const invigorationResult = await buildInvigorationSnapshot({
    catalog: catalogResult.snapshot,
    dataVersion,
    generatedAt,
  })

  const catalogErrors = validateCatalogSnapshot(catalogResult.snapshot)
  const codexErrors = validateCodexSnapshot(codexResult.snapshot)
  const relicErrors = validateRelicsSnapshot(relicsResult.snapshot)
  const libraryErrors = validateLibrarySnapshots({
    glyphs: libraryResult.glyphs,
    palettes: libraryResult.palettes,
    titles: libraryResult.titles,
  })
  const craftingErrors = validateCraftingSnapshot(craftingResult.snapshot)
  const rivenErrors = validateRivenSnapshot(rivenResult.snapshot)
  const marketErrors = validateMarketSnapshot(marketResult.snapshot)
  const worldstateErrors = validateWorldstateHelpers(worldstateResult.snapshot)
  const invigorationErrors = validateInvigorationSnapshot(invigorationResult)
  const componentErrors = validateComponentsSnapshot(extendedResult.components)
  const cosmeticErrors = validateCosmeticsSnapshot(extendedResult.cosmetics)
  const currencyErrors = validateCurrenciesSnapshot(extendedResult.currencies)
  const consumableErrors = validateConsumablesSnapshot(extendedResult.consumables)
  const railjackErrors = validateRailjackSnapshot(extendedResult.railjack)
  const globalRefErrors = validateGlobalDropEntityRefs({
    catalog: catalogResult.snapshot,
    components: extendedResult.components,
    cosmetics: extendedResult.cosmetics,
    currencies: extendedResult.currencies,
    consumables: extendedResult.consumables,
    railjack: extendedResult.railjack,
    relics: relicsResult.snapshot,
  })
  const validationErrors = [
    ...catalogErrors,
    ...codexErrors,
    ...relicErrors,
    ...libraryErrors,
    ...craftingErrors,
    ...rivenErrors,
    ...marketErrors,
    ...worldstateErrors,
    ...invigorationErrors,
    ...componentErrors,
    ...cosmeticErrors,
    ...currencyErrors,
    ...consumableErrors,
    ...railjackErrors,
    ...globalRefErrors,
  ]
  if (validationErrors.length > 0) {
    throw new Error(`Snapshot validation failed:\n  ${validationErrors.slice(0, 30).join('\n  ')}`)
  }

  const images: ImageMap = { generatedAt, entries: {} }
  let officialIcons = 0
  let wfcdIcons = 0
  let missingIcons = 0
  for (const entry of [
    ...catalogResult.snapshot.items,
    ...catalogResult.snapshot.mods,
    ...catalogResult.snapshot.resources,
  ]) {
    const url = entry.imageUrl ?? null
    const source = entry.imageSource ?? null
    images.entries[entry.uniqueName] = { url, source }
    if (source === 'official') officialIcons += 1
    else if (source === 'wfcd') wfcdIcons += 1
    else missingIcons += 1
  }
  catalogResult.stats.official.iconsMatched = officialIcons

  const ids = mergeIdMaps(generatedAt, [
    buildIdMap(
      [
        ...catalogResult.snapshot.items.map((item) => ({ id: item.id, uniqueName: item.uniqueName })),
        ...catalogResult.snapshot.mods.map((mod) => ({ id: mod.id, uniqueName: mod.uniqueName })),
        ...catalogResult.snapshot.resources.map((resource) => ({
          id: resource.id,
          uniqueName: resource.uniqueName,
        })),
        ...codexResult.snapshot.entries.map((entry) => ({
          id: entry.id,
          uniqueName: entry.uniqueName,
        })),
        ...relicsResult.snapshot.relics.map((relic) => ({
          id: relic.id,
          uniqueName: relic.uniqueName ?? undefined,
          legacyIds: relic.legacyId ? [relic.legacyId] : [],
        })),
        ...Object.entries(relicsResult.snapshot.items).map(([id, item]) => ({
          id,
          uniqueName: item.uniqueName ?? undefined,
        })),
        ...extendedResult.components.entities.map((entity) => ({
          id: entity.id,
          uniqueName: entity.uniqueName,
        })),
        ...extendedResult.cosmetics.entities.map((entity) => ({
          id: entity.id,
          uniqueName: entity.uniqueName,
        })),
        ...extendedResult.currencies.entities.map((entity) => ({
          id: entity.id,
          uniqueName: entity.uniqueName,
        })),
        ...extendedResult.consumables.entities.map((entity) => ({
          id: entity.id,
          uniqueName: entity.uniqueName,
        })),
      ],
      generatedAt,
    ),
  ])

  const droptableSections = parseDroptables(await loadDroptablesHtml())
  const droptableCounts: Record<string, number> = {}
  let droptableEntries = 0
  for (const section of droptableSections) {
    droptableCounts[section.id] = section.entries.length
    droptableEntries += section.entries.length
  }
  const catalogDropNameSet = new Set(catalogResult.snapshot.dropNames.map((entry) => entry.en.toLowerCase()))
  const catalogPlaceSet = new Set(catalogResult.snapshot.places.map((place) => place.toLowerCase()))
  const officialNames = new Set<string>()
  const officialPlaces = new Set<string>()
  let matchedEntries = 0
  for (const section of droptableSections) {
    for (const entry of section.entries) {
      officialNames.add(entry.item.toLowerCase())
      if (catalogDropNameSet.has(entry.item.toLowerCase())) matchedEntries += 1
      if (entry.source) {
        officialPlaces.add(
          (entry.rotation ? `${entry.source}, ${entry.rotation}` : entry.source).toLowerCase(),
        )
      }
    }
  }
  let matchedNames = 0
  for (const name of officialNames) if (catalogDropNameSet.has(name)) matchedNames += 1
  let matchedPlaces = 0
  for (const place of officialPlaces) if (catalogPlaceSet.has(place)) matchedPlaces += 1
  const officialRowSet = new Set<string>()
  for (const section of droptableSections) {
    for (const entry of section.entries) {
      if (isCatalogDropEntry(entry)) officialRowSet.add(officialDropRowKey(entry))
    }
  }
  const wfcdDropsRaw = await loadWfcdDrops<Array<{ place?: string; item?: string; rarity?: string; chance?: number }>>()
  const wfcdRowSet = new Set<string>()
  for (const row of wfcdDropsRaw) {
    if (typeof row?.place !== 'string' || typeof row?.item !== 'string') continue
    const chance = Number(row.chance)
    if (!Number.isFinite(chance)) continue
    wfcdRowSet.add(
      normalizedDropRowKey({
        place: row.place,
        item: row.item,
        rarity: String(row.rarity ?? 'Common'),
        chance,
      }),
    )
  }
  let overlapDropRows = 0
  for (const key of officialRowSet) if (wfcdRowSet.has(key)) overlapDropRows += 1
  const report: BuildReport = {
    generatedAt,
    dataVersion,
    catalog: catalogResult.stats,
    codex: codexResult.stats,
    relics: relicsResult.stats,
    library: libraryResult.stats,
    crafting: craftingResult.stats,
    riven: rivenResult.stats,
    market: marketResult.stats,
    worldstate: worldstateResult.stats,
    droptables: {
      sections: droptableSections.length,
      totalEntries: droptableEntries,
      counts: droptableCounts,
      relicLocationRelics: parseRelicLocations(droptableSections).size,
      wfcdReconciliation: {
        officialNames: officialNames.size,
        matchedNames,
        matchedEntries,
        officialPlaces: officialPlaces.size,
        matchedPlaces,
        officialDropRows: officialRowSet.size,
        wfcdDropRows: wfcdRowSet.size,
        overlapDropRows,
        officialOnlyDropRows: officialRowSet.size - overlapDropRows,
      },
    },
    images: { official: officialIcons, wfcd: wfcdIcons, missing: missingIcons },
    entities: {
      components: extendedResult.components.entities.length,
      cosmetics: extendedResult.cosmetics.entities.length,
      currencies: extendedResult.currencies.entities.length,
      consumables: extendedResult.consumables.entities.length,
      railjack: extendedResult.railjack.entities.length,
      linkedDrops: extendedResult.linkedDrops,
      unlinkedDrops: extendedResult.unlinkedDrops,
    },
    warnings: [
      ...catalogResult.warnings,
      ...codexResult.warnings,
      ...relicsResult.warnings,
      ...libraryResult.warnings,
      ...craftingResult.warnings,
      ...rivenResult.warnings,
      ...marketResult.warnings,
      ...worldstateResult.warnings,
      ...extendedResult.warnings,
    ],
  }

  const inputs: EmitInputs = {
    catalog: catalogResult.snapshot,
    codex: codexResult.snapshot,
    relics: relicsResult.snapshot,
    library: {
      glyphs: libraryResult.glyphs,
      palettes: libraryResult.palettes,
      titles: libraryResult.titles,
    },
    crafting: craftingResult.snapshot,
    riven: rivenResult.snapshot,
    market: marketResult.snapshot,
    worldstate: worldstateResult.snapshot,
    invigoration: invigorationResult,
    components: extendedResult.components,
    cosmetics: extendedResult.cosmetics,
    currencies: extendedResult.currencies,
    consumables: extendedResult.consumables,
    railjack: extendedResult.railjack,
    droptables: {
      sections: droptableSections,
      sourceUrl: 'https://www.warframe.com/droptables',
    },
    ids,
    images,
    report,
    sources,
    dataVersion,
    generatedAt,
  }
  const manifest = await emitDataset(inputs)
  return { manifest, report, dataVersion, generatedAt }
}

export { SCHEMA_VERSION }
