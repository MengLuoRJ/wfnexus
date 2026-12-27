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
  verifyCache,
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
export { localizeUnlinkedDropNameZh } from './merge/drop-names.js'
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
export { buildCraftingSnapshot } from './build/crafting.js'
export { attachComponentRecipes, buildExtendedEntities } from './build/extended.js'
export { buildRivenSnapshot, RIVEN_RULES_VERSION, RIVEN_DISPOSITION, RIVEN_MAX_RANK } from './build/riven.js'
export { buildMarketSnapshot } from './build/market.js'
export { buildWorldstateHelpers } from './build/worldstate.js'
export { buildInvigorationSnapshot, INVIGORATION_BUFFS } from './build/invigoration.js'
export { runBuild, resolveDataVersion } from './build/run.js'
export { compareDatasets, type DatasetDiff, type ModuleDiff } from './diff.js'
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
  loadCraftingSnapshot,
  loadComponentsSnapshot,
  loadCosmeticsSnapshot,
  loadCurrenciesSnapshot,
  loadConsumablesSnapshot,
  loadRailjackSnapshot,
  loadLibraryGlyphs,
  loadLibraryPalettes,
  loadLibrarySnapshots,
  loadLibraryTitles,
  loadMarketSnapshot,
  loadRivenSnapshot,
  loadWorldstateHelpers,
  loadInvigorationSnapshot,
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

export { hashId, sha1Hex, sha256Hex } from './util/hash.js'
export {
  applyCnTermReplacements,
  cnCoverageStats,
  cnNameForEn,
  explicitCnName,
  localizeCnText,
} from './localization/cn.js'
export {
  cnEntityStrings,
  cnStringsCoverage,
  type CnAbilityStrings,
  type CnEntityStrings,
} from './localization/cn-strings.js'
export {
  cleanOfficialName,
  cleanOfficialZhDescription,
  cleanOfficialZhName,
  cleanPlace,
  cleanText,
  finiteNumber,
  humanizeVariant,
  normalizeName,
  round,
  roundChance,
} from './util/text.js'
