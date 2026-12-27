import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
export const DATA_DIR = process.env.WFNEXUS_CODEX_DATA_DIR
  ? resolve(process.env.WFNEXUS_CODEX_DATA_DIR)
  : resolve(PACKAGE_ROOT, 'data')
export const CACHE_DIR = process.env.WFNEXUS_CODEX_CACHE_DIR
  ? resolve(process.env.WFNEXUS_CODEX_CACHE_DIR)
  : resolve(PACKAGE_ROOT, '.cache', 'upstream')

export const SCHEMA_VERSION = 1

export const SOURCE_VERSIONS = {
  publicExport: 'content.warframe.com/PublicExport',
  rawExportPlus: 'warframe-public-export-plus@8ca032d0',
  wfcdItems: 'warframe-items@1.1269.87',
  wfcdDrops: 'warframe-drop-data@6e95fef8',
  droptables: 'warframe.com/droptables',
} as const

export const WFCD_ITEMS_REF = 'a4ee6215fd471469ecf33df14d62a720bea37d61'
export const WFCD_ITEMS_VERSION = 'warframe-items@1.1269.87'
export const WFCD_ITEMS_BASE = `https://cdn.jsdelivr.net/gh/WFCD/warframe-items@${WFCD_ITEMS_REF}/data/json`
export const WFCD_IMAGE_BASE = `https://cdn.jsdelivr.net/gh/WFCD/warframe-items@${WFCD_ITEMS_REF}/data/img/`

export const WFCD_DROPS_REF = '6e95fef8c4aa2f083688d0e3aefa3ea1ffd7b264'
export const WFCD_DROPS_VERSION = 'warframe-drop-data@6e95fef8'
export const WFCD_DROPS_BASE = `https://cdn.jsdelivr.net/gh/WFCD/warframe-drop-data@${WFCD_DROPS_REF}/data`

export const RAW_EXPORT_REF = '8ca032d0c3379476c8623d7361ad057a569d0ecc'
export const RAW_EXPORT_VERSION = 'warframe-public-export-plus@8ca032d0'
export const RAW_EXPORT_BASE = `https://cdn.jsdelivr.net/gh/calamity-inc/warframe-public-export-plus@${RAW_EXPORT_REF}`

export const PUBLIC_EXPORT_BASES = [
  'https://content.warframe.com/PublicExport',
  'https://origin.warframe.com/PublicExport',
] as const
export const PUBLIC_EXPORT_MANIFEST_PATH = 'Manifest'

export const DROPTABLES_URL = 'https://www.warframe.com/droptables'

export const PALETTE_REF = '433354852482ade0c31525b76f82cfbeffac3eb2'
export const PALETTE_VERSION = 'warframe-color-picker@4333548'
export const PALETTE_URL = `https://cdn.jsdelivr.net/gh/AvroraPolnareff/warframe-color-picker@${PALETTE_REF}/v2/src/lib/assets/palettes.json`
export const GLYPH_SUPPLEMENTAL_URL = 'https://browse.wf/supplemental-data/glyphs.json'
export const WM_API_BASE = 'https://api.warframe.market/v2'
export const WM_USER_AGENT = 'WFNexus-GamedataCodex/0.1 (+https://wfnexus.net)'
export const WM_ITEMS_LANGUAGE = 'zh-hans'
export const ARBITRATION_SCHEDULE_URL = 'https://browse.wf/arbys.txt'
export const INCURSIONS_SCHEDULE_URL = 'https://browse.wf/sp-incursions.txt'
export const OVERRIDES_DIR = resolve(PACKAGE_ROOT, 'overrides')

export type PublicLocale = 'en' | 'zh'

export interface PublicExportTarget {
  /** file prefix, e.g. ExportWarframes */
  name: string
  locales: PublicLocale[]
}

export const PUBLIC_EXPORT_TARGETS: PublicExportTarget[] = [
  { name: 'ExportWarframes', locales: ['en', 'zh'] },
  { name: 'ExportWeapons', locales: ['en', 'zh'] },
  { name: 'ExportUpgrades', locales: ['en', 'zh'] },
  { name: 'ExportRecipes', locales: ['en'] },
  { name: 'ExportResources', locales: ['en', 'zh'] },
  { name: 'ExportSentinels', locales: ['en', 'zh'] },
  { name: 'ExportGear', locales: ['en', 'zh'] },
  { name: 'ExportKeys', locales: ['en', 'zh'] },
  { name: 'ExportRegions', locales: ['en'] },
  { name: 'ExportRelicArcane', locales: ['en'] },
  { name: 'ExportManifest.json', locales: ['en'] },
]

export const RAW_EXPORT_FILES = [
  'ExportWarframes.json',
  'ExportWeapons.json',
  'ExportUpgrades.json',
  'ExportResources.json',
  'ExportRecipes.json',
  'ExportArcanes.json',
  'ExportRelics.json',
  'ExportRewards.json',
  'ExportImages.json',
  'ExportEnemies.json',
  'ExportAnimals.json',
  'ExportCodex.json',
  'ExportKeys.json',
  'dict.en.json',
  'dict.zh.json',
] as const

export const WFCD_ITEM_FILES = [
  'Warframes',
  'Primary',
  'Secondary',
  'Melee',
  'Sentinels',
  'SentinelWeapons',
  'Pets',
  'Archwing',
  'Arch-Gun',
  'Arch-Melee',
  'Arcanes',
  'Gear',
] as const

export const WFCD_EXTRA_FILES = [
  'i18n/zh.json',
  'Mods.json',
  'Resources.json',
  'Misc.json',
  'Components.json',
  'Enemy.json',
  'Fish.json',
  'Quests.json',
  'Relics.json',
  'Glyphs.json',
  'Honoria.json',
] as const

export const WFCD_DROPS_FILE = 'all.slim.json'

export const CATEGORY_ORDER = [
  'warframes',
  'primary',
  'secondary',
  'melee',
  'companions',
  'archwing',
  'arcanes',
  'landingCraft',
  'gear',
] as const
