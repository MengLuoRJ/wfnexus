import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadCraftingSnapshot,
  loadDatasetManifest,
  loadDroptablesMeta,
  loadLibrarySnapshots,
  loadMarketSnapshot,
  loadRelicsSnapshot,
  loadRivenSnapshot,
  loadWorldstateHelpers,
  loadInvigorationSnapshot,
} from './dataset.js'

export interface ModuleDiff {
  before?: number
  after?: number
  delta?: number
  addedCount: number
  removedCount: number
  added: string[]
  removed: string[]
}

export interface DatasetDiff {
  a: { dataVersion: string; generatedAt: string } | null
  b: { dataVersion: string; generatedAt: string } | null
  modules: Record<string, ModuleDiff>
}

const MAX_LIST = 100

async function safeLoad<T>(dir: string, marker: string, loader: (dir: string) => Promise<T>): Promise<T | null> {
  if (!existsSync(join(dir, marker))) return null
  try {
    return await loader(dir)
  } catch {
    return null
  }
}

function diffKeys(before: string[] | null, after: string[] | null): ModuleDiff {
  if (!before && !after) return { addedCount: 0, removedCount: 0, added: [], removed: [] }
  const a = new Set(before ?? [])
  const b = new Set(after ?? [])
  const added = [...b].filter((key) => !a.has(key))
  const removed = [...a].filter((key) => !b.has(key))
  return {
    ...(before ? { before: a.size } : {}),
    ...(after ? { after: b.size } : {}),
    ...(before && after ? { delta: b.size - a.size } : {}),
    addedCount: added.length,
    removedCount: removed.length,
    added: added.slice(0, MAX_LIST),
    removed: removed.slice(0, MAX_LIST),
  }
}

export async function compareDatasets(dirA: string, dirB: string): Promise<DatasetDiff> {
  const manifestA = await safeLoad(dirA, 'index.json', loadDatasetManifest)
  const manifestB = await safeLoad(dirB, 'index.json', loadDatasetManifest)

  const [catA, catB] = await Promise.all([
    safeLoad(dirA, 'catalog/meta.json', loadCatalogSnapshot),
    safeLoad(dirB, 'catalog/meta.json', loadCatalogSnapshot),
  ])
  const [codexA, codexB] = await Promise.all([
    safeLoad(dirA, 'codex/meta.json', loadCodexSnapshot),
    safeLoad(dirB, 'codex/meta.json', loadCodexSnapshot),
  ])
  const [relA, relB] = await Promise.all([
    safeLoad(dirA, 'relics/meta.json', loadRelicsSnapshot),
    safeLoad(dirB, 'relics/meta.json', loadRelicsSnapshot),
  ])
  const [libA, libB] = await Promise.all([
    safeLoad(dirA, 'library/glyphs.json', loadLibrarySnapshots),
    safeLoad(dirB, 'library/glyphs.json', loadLibrarySnapshots),
  ])
  const [craftA, craftB] = await Promise.all([
    safeLoad(dirA, 'crafting/meta.json', loadCraftingSnapshot),
    safeLoad(dirB, 'crafting/meta.json', loadCraftingSnapshot),
  ])
  const [rivenA, rivenB] = await Promise.all([
    safeLoad(dirA, 'riven/meta.json', loadRivenSnapshot),
    safeLoad(dirB, 'riven/meta.json', loadRivenSnapshot),
  ])
  const [marketA, marketB] = await Promise.all([
    safeLoad(dirA, 'market/meta.json', loadMarketSnapshot),
    safeLoad(dirB, 'market/meta.json', loadMarketSnapshot),
  ])
  const [wsA, wsB] = await Promise.all([
    safeLoad(dirA, 'worldstate/meta.json', loadWorldstateHelpers),
    safeLoad(dirB, 'worldstate/meta.json', loadWorldstateHelpers),
  ])
  const [dtA, dtB] = await Promise.all([
    safeLoad(dirA, 'droptables/meta.json', loadDroptablesMeta),
    safeLoad(dirB, 'droptables/meta.json', loadDroptablesMeta),
  ])
  const [invA, invB] = await Promise.all([
    safeLoad(dirA, 'invigoration/meta.json', loadInvigorationSnapshot),
    safeLoad(dirB, 'invigoration/meta.json', loadInvigorationSnapshot),
  ])

  const modules: Record<string, ModuleDiff> = {}
  modules.catalogItems = diffKeys(
    catA?.items.map((item) => item.uniqueName) ?? null,
    catB?.items.map((item) => item.uniqueName) ?? null,
  )
  modules.catalogMods = diffKeys(
    catA?.mods.map((mod) => mod.uniqueName) ?? null,
    catB?.mods.map((mod) => mod.uniqueName) ?? null,
  )
  modules.catalogResources = diffKeys(
    catA?.resources.map((resource) => resource.uniqueName) ?? null,
    catB?.resources.map((resource) => resource.uniqueName) ?? null,
  )
  modules.codex = diffKeys(
    codexA?.entries.map((entry) => `${entry.category}/${entry.group}/${entry.uniqueName}`) ?? null,
    codexB?.entries.map((entry) => `${entry.category}/${entry.group}/${entry.uniqueName}`) ?? null,
  )
  modules.relics = diffKeys(
    relA?.relics.map((relic) => relic.uniqueName ?? relic.legacyId ?? relic.id) ?? null,
    relB?.relics.map((relic) => relic.uniqueName ?? relic.legacyId ?? relic.id) ?? null,
  )
  modules.libraryGlyphs = diffKeys(
    libA?.glyphs.entries.map((entry) => entry.uniqueName) ?? null,
    libB?.glyphs.entries.map((entry) => entry.uniqueName) ?? null,
  )
  modules.libraryPalettes = diffKeys(
    libA?.palettes.palettes.map((palette) => palette.id) ?? null,
    libB?.palettes.palettes.map((palette) => palette.id) ?? null,
  )
  modules.libraryTitles = diffKeys(
    libA?.titles.entries.map((entry) => entry.uniqueName) ?? null,
    libB?.titles.entries.map((entry) => entry.uniqueName) ?? null,
  )
  modules.craftingTargets = diffKeys(
    craftA?.targets.map((target) => target.uniqueName) ?? null,
    craftB?.targets.map((target) => target.uniqueName) ?? null,
  )
  modules.rivenWeapons = diffKeys(
    rivenA?.weapons.map((weapon) => weapon.uniqueName ?? weapon.id) ?? null,
    rivenB?.weapons.map((weapon) => weapon.uniqueName ?? weapon.id) ?? null,
  )
  modules.marketItems = diffKeys(
    marketA?.items.map((item) => item.slug) ?? null,
    marketB?.items.map((item) => item.slug) ?? null,
  )
  modules.worldstateNodes = diffKeys(
    wsA ? Object.keys(wsA.nodeLevels) : null,
    wsB ? Object.keys(wsB.nodeLevels) : null,
  )
  modules.droptableSections = diffKeys(
    dtA?.sections.map((section) => section.id) ?? null,
    dtB?.sections.map((section) => section.id) ?? null,
  )
  modules.invigorationPool = diffKeys(
    invA?.pool.map((entry) => entry.uniqueName) ?? null,
    invB?.pool.map((entry) => entry.uniqueName) ?? null,
  )

  return {
    a: manifestA ? { dataVersion: manifestA.dataVersion, generatedAt: manifestA.generatedAt } : null,
    b: manifestB ? { dataVersion: manifestB.dataVersion, generatedAt: manifestB.generatedAt } : null,
    modules,
  }
}
