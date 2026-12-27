#!/usr/bin/env node
import process from 'node:process'
import { DATA_DIR, CACHE_DIR, SCHEMA_VERSION } from './config.js'
import { fetchAllSources, missingCachedFiles, verifyCache } from './fetch.js'
import { runBuild } from './build/run.js'
import { compareDatasets } from './diff.js'
import {
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadCraftingSnapshot,
  loadComponentsSnapshot,
  loadCosmeticsSnapshot,
  loadCurrenciesSnapshot,
  loadConsumablesSnapshot,
  loadDatasetManifest,
  loadRailjackSnapshot,
  loadLibrarySnapshots,
  loadMarketSnapshot,
  loadRivenSnapshot,
  loadWorldstateHelpers,
  loadRelicsSnapshot,
  loadInvigorationSnapshot,
  verifyManifestFiles,
} from './dataset.js'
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
} from './validate.js'

function usage(): void {
  console.log(
    [
      'wfnexus-gamedata - WFNexus gamedata-codex pipeline',
      '',
      'Commands:',
      '  fetch [--force]   Fetch official PublicExport, droptables, raw exports and WFCD sources into cache',
      '  build             Build split snapshots (catalog, codex, relics, ids, images, report) from cache',
      '  verify            Verify generated dataset integrity and schema',
      '  verify-cache      Verify upstream cache files, shapes and fetch-lock hashes',
      '  diff <dirA> <dirB> Compare two generated dataset directories',
      '  status            Show cache and dataset status',
      '',
      `Cache: ${CACHE_DIR}`,
      `Data:  ${DATA_DIR}`,
      `Schema: ${SCHEMA_VERSION}`,
    ].join('\n'),
  )
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2)
  const flags = new Set(rest)
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    usage()
    return
  }

  if (command === 'fetch') {
    const force = flags.has('--force')
    const lock = await fetchAllSources({ force })
    console.log(
      JSON.stringify(
        {
          updatedAt: lock.updatedAt,
          publicExportFiles: Object.keys(lock.publicExport?.files ?? {}).length,
          rawExportFiles: Object.keys(lock.rawExports?.files ?? {}).length,
          wfcdFiles: Object.keys(lock.wfcd?.files ?? {}).length,
          droptables: lock.droptables?.bytes ?? 0,
          missing: missingCachedFiles(),
        },
        null,
        2,
      ),
    )
    return
  }

  if (command === 'build') {
    const result = await runBuild({
      generatedAt: process.env.WFNEXUS_CODEX_GENERATED_AT || undefined,
    })
    console.log(`Built dataset ${result.dataVersion} -> ${DATA_DIR}`)
    console.log(JSON.stringify(result.report, null, 2))
    return
  }

  if (command === 'verify') {
    const manifestErrors = await verifyManifestFiles()
    const manifest = await loadDatasetManifest()
    const [
      catalog,
      codex,
      relics,
      library,
      crafting,
      components,
      cosmetics,
      currencies,
      consumables,
      railjack,
      riven,
      market,
      worldstate,
      invigoration,
    ] = await Promise.all([
      loadCatalogSnapshot(),
      loadCodexSnapshot(),
      loadRelicsSnapshot(),
      manifest.modules.library ? loadLibrarySnapshots() : Promise.resolve(null),
      manifest.modules.crafting ? loadCraftingSnapshot() : Promise.resolve(null),
      manifest.modules.components ? loadComponentsSnapshot() : Promise.resolve(null),
      manifest.modules.cosmetics ? loadCosmeticsSnapshot() : Promise.resolve(null),
      manifest.modules.currencies ? loadCurrenciesSnapshot() : Promise.resolve(null),
      manifest.modules.consumables ? loadConsumablesSnapshot() : Promise.resolve(null),
      manifest.modules.railjack ? loadRailjackSnapshot() : Promise.resolve(null),
      manifest.modules.riven ? loadRivenSnapshot() : Promise.resolve(null),
      manifest.modules.market ? loadMarketSnapshot() : Promise.resolve(null),
      manifest.modules.worldstate ? loadWorldstateHelpers() : Promise.resolve(null),
      manifest.modules.invigoration ? loadInvigorationSnapshot() : Promise.resolve(null),
    ])
    const errors = [
      ...manifestErrors,
      ...validateCatalogSnapshot(catalog),
      ...validateCodexSnapshot(codex),
      ...validateRelicsSnapshot(relics),
      ...(library ? validateLibrarySnapshots(library) : []),
      ...(crafting ? validateCraftingSnapshot(crafting) : []),
      ...(riven ? validateRivenSnapshot(riven) : []),
      ...(market ? validateMarketSnapshot(market) : []),
      ...(worldstate ? validateWorldstateHelpers(worldstate) : []),
      ...(invigoration ? validateInvigorationSnapshot(invigoration) : []),
      ...(components ? validateComponentsSnapshot(components) : []),
      ...(cosmetics ? validateCosmeticsSnapshot(cosmetics) : []),
      ...(currencies ? validateCurrenciesSnapshot(currencies) : []),
      ...(consumables ? validateConsumablesSnapshot(consumables) : []),
      ...(railjack ? validateRailjackSnapshot(railjack) : []),
      ...validateGlobalDropEntityRefs({ catalog, components: components ?? undefined, cosmetics: cosmetics ?? undefined, currencies: currencies ?? undefined, consumables: consumables ?? undefined, railjack: railjack ?? undefined, relics }),
    ]
    if (errors.length > 0) {
      console.error(`Verification failed (${errors.length} errors):`)
      for (const error of errors.slice(0, 50)) console.error(`  - ${error}`)
      process.exitCode = 1
      return
    }
    console.log(
      `Verified ${manifest.dataVersion}: items=${catalog.items.length} mods=${catalog.mods.length} resources=${catalog.resources.length} dropRows=${catalog.dropRows.length} codex=${codex.entries.length} relics=${relics.relics.length} glyphs=${library?.glyphs.entries.length ?? 0} palettes=${library?.palettes.palettes.length ?? 0} titles=${library?.titles.entries.length ?? 0} craftingTargets=${crafting?.targets.length ?? 0} rivenWeapons=${riven?.weapons.length ?? 0} marketItems=${market?.items.length ?? 0} worldstateNodes=${worldstate ? Object.keys(worldstate.nodeLevels).length : 0} invigorationPool=${invigoration?.pool.length ?? 0} invigorationBuffs=${invigoration?.buffs.length ?? 0} components=${components?.entities.length ?? 0} cosmetics=${cosmetics?.entities.length ?? 0} currencies=${currencies?.entities.length ?? 0} consumables=${consumables?.entities.length ?? 0} railjack=${railjack?.entities.length ?? 0}`,
    )
    return
  }

  if (command === 'verify-cache') {
    const result = await verifyCache()
    if (!result.ok) {
      console.error(`Cache verification failed (${result.errors.length} errors):`)
      for (const error of result.errors.slice(0, 50)) console.error(`  - ${error}`)
      process.exitCode = 1
      return
    }
    console.log(`Cache verified: ${result.checkedFiles} files`)
    return
  }

  if (command === 'diff') {
    const [dirA, dirB] = rest
    if (!dirA || !dirB) {
      console.error('Usage: diff <dirA> <dirB>')
      process.exitCode = 1
      return
    }
    const diff = await compareDatasets(dirA, dirB)
    console.log(JSON.stringify(diff, null, 2))
    return
  }

  if (command === 'status') {
    const missing = missingCachedFiles()
    let manifest: Awaited<ReturnType<typeof loadDatasetManifest>> | null = null
    try {
      manifest = await loadDatasetManifest()
    } catch {
      manifest = null
    }
    console.log(
      JSON.stringify(
        {
          cacheDir: CACHE_DIR,
          dataDir: DATA_DIR,
          cacheMissingCount: missing.length,
          cacheMissingSample: missing.slice(0, 10),
          dataset: manifest
            ? { dataVersion: manifest.dataVersion, generatedAt: manifest.generatedAt, modules: manifest.modules }
            : null,
        },
        null,
        2,
      ),
    )
    return
  }

  usage()
  process.exitCode = 1
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error))
  process.exitCode = 1
})
