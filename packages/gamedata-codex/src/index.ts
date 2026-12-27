export * from './types.js'

export {
  CACHE_DIR,
  DATA_DIR,
  PACKAGE_ROOT,
  PUBLIC_EXPORT_TARGETS,
  RAW_EXPORT_FILES,
  WFCD_EXTRA_FILES,
  WFCD_ITEM_FILES,
  RAW_EXPORT_VERSION,
  WFCD_ITEMS_VERSION,
  WFCD_DROPS_VERSION,
} from './config.js'

export {
  fetchAllSources,
  missingCachedFiles,
  parseIndexEntries,
  publicExportCachePath,
  publicExportFileName,
  publicIndexPath,
  rawExportCachePath,
  wfcdDropsCachePath,
  wfcdItemCachePath,
  droptablesCachePath,
} from './fetch.js'

export {
  ImageResolver,
  OFFICIAL_ASSET_BASE,
  WFCD_IMAGE_REMAP,
  officialAssetUrl,
  remapWfcdImageName,
  wfcdImageUrl,
} from './merge/images.js'
export { buildIdMap, mergeIdMaps } from './merge/ids.js'
export {
  DUPLICATE_DROP_SECTIONS,
  NON_DROP_SECTIONS,
  isCatalogDropEntry,
  normalizeDroptablePlace,
  normalizeDroptableRarity,
  normalizedDropRowKey,
  officialDropRowKey,
  officialEntryPlace,
} from './merge/drops.js'

export { buildCatalogSnapshot } from './build/catalog.js'
export { arcaneDisplayName, renderArcaneLevelStats, renderArcaneNode } from './sources/arcane-text.js'
export { buildCodexSnapshot } from './build/codex.js'
export { buildRelicsSnapshot } from './build/relics.js'
export { buildLibrarySnapshots } from './build/library.js'
export { buildInvigorationSnapshot, INVIGORATION_BUFFS } from './build/invigoration.js'
export { runBuild, resolveDataVersion } from './build/run.js'
export {
  emitDataset,
  loadBuildReport,
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadDatasetManifest,
  loadDroptableSection,
  loadDroptablesMeta,
  loadDroptablesSections,
  loadIdMap,
  loadImageMap,
  loadInvigorationSnapshot,
  loadLibraryGlyphs,
  loadLibraryPalettes,
  loadLibrarySnapshots,
  loadLibraryTitles,
  loadRelicsSnapshot,
  verifyManifestFiles,
} from './dataset.js'

export type {
  DroptableEntry,
  DroptableRelicBlock,
  DroptableRelicLocation,
  DroptableRelicRewardRow,
  DroptableSection,
  RefinementState,
} from './sources/droptables.js'
export {
  parseDroptables,
  parseRelicRefinementBlocks,
  relicBlocksFromSections,
  parseRelicLocations,
  parseRelicLocationsFromHtml,
  indexRelicBlocks,
  REFINEMENT_STATES,
} from './sources/droptables.js'

export {
  validateCatalogSnapshot,
  validateCodexSnapshot,
  validateLibrarySnapshots,
  validateRelicsSnapshot,
  validateInvigorationSnapshot,
} from './validate.js'

export { hashId, sha1Hex, sha256Hex } from './util/hash.js'
export {
  cleanOfficialName,
  cleanOfficialZhName,
  cleanPlace,
  cleanText,
  finiteNumber,
  humanizeVariant,
  normalizeName,
  round,
  roundChance,
} from './util/text.js'
