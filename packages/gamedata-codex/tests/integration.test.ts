import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATA_DIR } from '../src/config.js'
import { compareDatasets } from '../src/diff.js'
import {
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadCraftingSnapshot,
  loadDatasetManifest,
  loadDroptablesSections,
  loadLibrarySnapshots,
  loadMarketSnapshot,
  loadRelicsSnapshot,
  loadRivenSnapshot,
  loadWorldstateHelpers,
  verifyManifestFiles,
} from '../src/dataset.js'
import {
  validateCatalogSnapshot,
  validateCodexSnapshot,
  validateCraftingSnapshot,
  validateLibrarySnapshots,
  validateMarketSnapshot,
  validateRelicsSnapshot,
  validateRivenSnapshot,
  validateWorldstateHelpers,
} from '../src/validate.js'

const hasData = existsSync(join(DATA_DIR, 'index.json'))

describe.skipIf(!hasData)('generated dataset integration', () => {
  it('passes all module validators and manifest hash checks', async () => {
    const manifest = await loadDatasetManifest(DATA_DIR)
    expect(manifest.modules.catalog?.counts.items).toBeGreaterThan(0)
    expect(await verifyManifestFiles(DATA_DIR)).toEqual([])

    const [catalog, codex, relics, library, crafting, riven, market, worldstate, droptables] =
      await Promise.all([
        loadCatalogSnapshot(DATA_DIR),
        loadCodexSnapshot(DATA_DIR),
        loadRelicsSnapshot(DATA_DIR),
        loadLibrarySnapshots(DATA_DIR),
        loadCraftingSnapshot(DATA_DIR),
        loadRivenSnapshot(DATA_DIR),
        loadMarketSnapshot(DATA_DIR),
        loadWorldstateHelpers(DATA_DIR),
        loadDroptablesSections(DATA_DIR),
      ])

    expect(catalog.items.every((item) => Boolean(item.nameCn))).toBe(true)
    expect(catalog.mods.every((mod) => Boolean(mod.nameCn))).toBe(true)
    expect(codex.entries.every((entry) => Boolean(entry.nameCn))).toBe(true)
    expect(relics.relics.every((relic) => Boolean(relic.nameCn))).toBe(true)
    expect(market.items.every((item) => Boolean(item.nameCn))).toBe(true)
    expect(validateCatalogSnapshot(catalog)).toEqual([])
    expect(validateCodexSnapshot(codex)).toEqual([])
    expect(validateRelicsSnapshot(relics)).toEqual([])
    expect(validateLibrarySnapshots(library)).toEqual([])
    expect(validateCraftingSnapshot(crafting)).toEqual([])
    expect(validateRivenSnapshot(riven)).toEqual([])
    expect(validateMarketSnapshot(market)).toEqual([])
    expect(validateWorldstateHelpers(worldstate)).toEqual([])
    expect(droptables.length).toBeGreaterThan(0)

    for (const relic of relics.relics) {
      for (const reward of relic.rewards) {
        expect(relics.items[reward.itemId]).toBeDefined()
      }
    }
  })

  it('reports no differences against itself', async () => {
    const diff = await compareDatasets(DATA_DIR, DATA_DIR)
    for (const module of Object.values(diff.modules)) {
      expect(module.addedCount).toBe(0)
      expect(module.removedCount).toBe(0)
    }
  })
})
