import { loadRawExport, loadWfcdItem } from '../sources/load.js'
import type {
  CatalogSnapshot,
  CraftingIngredient,
  CraftingNode,
  CraftingNodeDrop,
  CraftingRecipe,
  CraftingSnapshot,
  CraftingTarget,
  ComponentsSnapshot,
  SourceRef,
} from '../types.js'
import { RAW_EXPORT_VERSION, WFCD_ITEMS_VERSION } from '../config.js'
import { cleanText } from '../util/text.js'
import { cnNameForEn } from '../localization/cn.js'

type AnyRecord = Record<string, any>

const MAX_DROPS_PER_NODE = 5
const NOISE_BLUEPRINT = /(Conversion|Convert|Sortie|Upgraded|Quest|Gild)/i
const PACK_BLUEPRINT = /^(Hundred|Ten[A-Z])/

const ITEM_TYPE_ZH: Record<string, string> = {
  Warframe: '战甲',
  Necramech: '殁世机甲',
  Rifle: '步枪',
  Shotgun: '霰弹枪',
  Bow: '弓',
  Sniper: '狙击枪',
  Launcher: '发射器',
  Pistol: '手枪',
  'Dual Pistols': '双持手枪',
  Throwing: '投掷武器',
  Melee: '近战武器',
  'Zaw Component': '自制近战部件',
  Gear: '装备与道具',
  'Warframe Arcane': '战甲赋能',
  'Operator Arcane': '指挥官赋能',
  'Secondary Arcane': '副武器赋能',
  'Primary Arcane': '主武器赋能',
  'Melee Arcane': '近战赋能',
  'Amp Arcane': '增幅器赋能',
  'Zaw Arcane': '自制近战赋能',
  'Kitgun Arcane': '自制手枪赋能',
  'Bow Arcane': '弓赋能',
  Sentinel: '守护',
  'Companion Weapon': '守护武器',
  Pets: '同伴',
  'Pet Resource': '同伴资源',
  'Pet Parts': '同伴部件',
  Archwing: '曲翼',
  'Arch-Gun': '空战枪械',
  'Arch-Melee': '空战近战',
  'Landing Craft': '登陆艇',
  Fish: '鱼类',
  'Fish Bait': '鱼饵',
  Specter: '魅影',
  Key: '钥匙',
}

const RESOURCE_TYPE_ZH: Record<string, string> = {
  Resource: '资源',
  Gem: '宝石',
  'Cut Gem': '切割宝石',
  Plant: '植物',
  Alloy: '合金',
  'Fish Part': '鱼类部件',
  'Pet Resource': '同伴资源',
  Currency: '货币',
  'Equipment Adapter': '装备适配器',
  'Focus Lens': '专精晶体',
  'Conservation Tag': '保护标签',
  'Eidolon Shard': '夜灵碎片',
  'Ayatan Star': '阿耶檀星',
  Medallion: '奖章',
}

function humanize(uniqueName: string): string {
  const tail = uniqueName.split('/').filter(Boolean).pop() ?? uniqueName
  return tail
    .replace(/Item$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
}

function uniqueTopDrops(
  drops: Array<[number, number, number] | [number, number, number, number]>,
  places: string[],
): CraftingNodeDrop[] {
  const byPlace = new Map<string, { place: string; chance: number }>()
  for (const drop of drops) {
    const place = places[drop[0]]
    const chance = drop[2]
    if (!place || typeof chance !== 'number') continue
    const current = byPlace.get(place)
    if (!current || chance > current.chance) byPlace.set(place, { place, chance })
  }
  return [...byPlace.values()]
    .sort((a, b) => b.chance - a.chance || a.place.localeCompare(b.place))
    .slice(0, MAX_DROPS_PER_NODE)
}

function aggregateIngredients(ingredients: AnyRecord[] | undefined): CraftingIngredient[] {
  const counts = new Map<string, number>()
  for (const ingredient of ingredients ?? []) {
    if (!ingredient?.ItemType || !ingredient.ItemCount) continue
    const itemType = String(ingredient.ItemType)
    counts.set(itemType, (counts.get(itemType) ?? 0) + Number(ingredient.ItemCount))
  }
  return [...counts.entries()].map(([uniqueName, count]) => ({ uniqueName, count }))
}

function scoreCandidate(blueprint: string, recipe: AnyRecord, resultNameEn: string | undefined): number {
  const base = blueprint.split('/').pop() ?? blueprint
  let score = 0
  if (NOISE_BLUEPRINT.test(base)) score -= 1000
  if (resultNameEn) {
    const norm = resultNameEn.replace(/[^a-z0-9]/gi, '').toLowerCase()
    const stem = base.replace(/Blueprint$/i, '').toLowerCase()
    if (stem === norm) score += 500
    else if (norm && (stem.includes(norm) || norm.includes(stem))) score += 200
    if (PACK_BLUEPRINT.test(base) && norm.includes('large')) score -= 15
  } else if (PACK_BLUEPRINT.test(base)) {
    score -= 5
  }
  if (recipe.hidden) score -= 50
  if (recipe.excludeFromCodex) score -= 30
  if (recipe.excludeFromMarket) score -= 5
  return score
}

function pickCanonicalRecipes(
  rawRecipes: Record<string, AnyRecord>,
  resultNames: Map<string, string>,
): Record<string, CraftingRecipe> {
  const grouped = new Map<string, { blueprint: string; recipe: AnyRecord }[]>()
  for (const [blueprint, recipe] of Object.entries(rawRecipes)) {
    if (!recipe?.resultType) continue
    const resultType = String(recipe.resultType)
    const list = grouped.get(resultType) ?? []
    list.push({ blueprint, recipe })
    grouped.set(resultType, list)
  }
  const recipes: Record<string, CraftingRecipe> = {}
  for (const [resultType, candidates] of grouped) {
    const resultNameEn = resultNames.get(resultType)
    const usable = candidates.filter(
      ({ blueprint }) => !/ResourceBlueprint$/i.test(blueprint.split('/').pop() ?? ''),
    )
    if (usable.length === 0) continue
    const ranked = [...usable].sort((a, b) => {
      const scoreDiff =
        scoreCandidate(b.blueprint, b.recipe, resultNameEn) -
        scoreCandidate(a.blueprint, a.recipe, resultNameEn)
      if (scoreDiff !== 0) return scoreDiff
      const lengthDiff =
        (a.blueprint.split('/').pop() ?? '').length - (b.blueprint.split('/').pop() ?? '').length
      if (lengthDiff !== 0) return lengthDiff
      return a.blueprint.localeCompare(b.blueprint)
    })
    const picked = ranked[0]
    if (!picked) continue
    recipes[resultType] = {
      blueprint: picked.blueprint,
      credits: Number.isFinite(picked.recipe.buildPrice) ? Number(picked.recipe.buildPrice) : 0,
      buildTime: Number.isFinite(picked.recipe.buildTime) ? Number(picked.recipe.buildTime) : 0,
      ingredients: aggregateIngredients(picked.recipe.ingredients),
    }
  }
  return recipes
}

function classifyKind(uniqueName: string, exportResource: AnyRecord | null): string {
  const parent = exportResource?.parentName ?? ''
  if (
    /\/Types\/Recipes\//.test(uniqueName) ||
    /WarframeComponent/i.test(parent) ||
    /Recipe/i.test(parent)
  ) {
    return 'component'
  }
  if (
    /\/Items\/MiscItems\//.test(uniqueName) ||
    /\/Resources\//.test(uniqueName) ||
    /ResourceItem$/i.test(parent)
  ) {
    return 'resource'
  }
  if (/^\/(Lotus\/)?(Weapons|Powersuits|Characters)\//.test(uniqueName)) return 'item'
  return 'material'
}

function basename(path: unknown): string | null {
  if (typeof path !== 'string' || !path) return null
  return path.split('/').filter(Boolean).pop() ?? null
}

export interface CraftingBuildResult {
  snapshot: CraftingSnapshot
  sources: SourceRef[]
  stats: {
    targets: number
    recipes: number
    nodes: number
    resolvedFromCatalog: number
    resolvedFromExport: number
    resolvedFromWfcd: number
    resolvedFromComponents?: number
    unresolvedNames: number
  }
  warnings: string[]
}

export async function buildCraftingSnapshot(options: {
  catalog: CatalogSnapshot
  components?: ComponentsSnapshot
  dataVersion: string
  generatedAt: string
}): Promise<CraftingBuildResult> {
  const warnings: string[] = []
  const [rawRecipes, exportResources, dictEn, dictZh, wfcdZh] = await Promise.all([
    loadRawExport<Record<string, AnyRecord>>('ExportRecipes.json'),
    loadRawExport<Record<string, AnyRecord>>('ExportResources.json'),
    loadRawExport<Record<string, string>>('dict.en.json'),
    loadRawExport<Record<string, string>>('dict.zh.json'),
    loadWfcdItem<Record<string, AnyRecord>>('i18n/zh.json'),
  ])
  const catalog = options.catalog
  const catalogByUnique = new Map<string, { kind: 'item' | 'resource'; entity: AnyRecord }>()
  for (const item of catalog.items) catalogByUnique.set(item.uniqueName, { kind: 'item', entity: item })
  for (const resource of catalog.resources) {
    if (!catalogByUnique.has(resource.uniqueName)) {
      catalogByUnique.set(resource.uniqueName, { kind: 'resource', entity: resource })
    }
  }
  const componentByUnique = new Map<string, NonNullable<ComponentsSnapshot['entities'][number]>>()
  for (const component of options.components?.entities ?? []) componentByUnique.set(component.uniqueName, component)
  const resultNames = new Map<string, string>()
  for (const [uniqueName, entry] of catalogByUnique) resultNames.set(uniqueName, entry.entity.nameEn)
  for (const [uniqueName, component] of componentByUnique) resultNames.set(uniqueName, component.nameEn)
  for (const [uniqueName, resource] of Object.entries(exportResources)) {
    if (resultNames.has(uniqueName)) continue
    const label = resource?.name ? dictEn[resource.name] : null
    if (typeof label === 'string' && label.trim()) resultNames.set(uniqueName, label.trim())
  }

  const recipes = pickCanonicalRecipes(rawRecipes, resultNames)
  const allUniqueNames = new Set<string>()
  for (const uniqueName of Object.keys(recipes)) allUniqueNames.add(uniqueName)
  for (const recipe of Object.values(recipes)) {
    for (const ingredient of recipe.ingredients) allUniqueNames.add(ingredient.uniqueName)
  }

  const nodes: Record<string, CraftingNode> = {}
  let resolvedFromCatalog = 0
  let resolvedFromExport = 0
  let resolvedFromWfcd = 0
  let resolvedFromComponents = 0
  let unresolvedNames = 0

  for (const uniqueName of allUniqueNames) {
    const catalogEntry = catalogByUnique.get(uniqueName)
    const componentEntry = catalogEntry ? undefined : componentByUnique.get(uniqueName)
    const exportResource = exportResources[uniqueName] ?? null
    const wfcdEntry = wfcdZh[uniqueName] ?? null
    let nameEn: string
    let nameZh: string
    let kind: string
    let isPrime = false
    let entity: { kind: string; id: string; module?: string } | null = null
    let imageName: string | null = null
    let imageUrl: string | null = null
    let drops: CraftingNodeDrop[] = []

    if (componentEntry) {
      resolvedFromComponents += 1
      kind = 'component'
      nameEn = componentEntry.nameEn
      nameZh = componentEntry.nameZh
      isPrime = false
      entity = { kind: 'component', id: componentEntry.id, module: 'components' }
      imageName = componentEntry.imageName
      imageUrl = componentEntry.imageUrl
      drops = [...componentEntry.drops]
        .sort((a, b) => b.chance - a.chance || a.place.localeCompare(b.place))
        .slice(0, MAX_DROPS_PER_NODE)
        .map((drop) => ({ place: drop.place, chance: drop.chance }))
    } else if (catalogEntry) {
      resolvedFromCatalog += 1
      const record = catalogEntry.entity
      kind = catalogEntry.kind
      nameEn = record.nameEn || record.nameZh || humanize(uniqueName)
      nameZh = record.nameZh || record.nameEn || nameEn
      isPrime = catalogEntry.kind === 'item' ? Boolean(record.isPrime) : /prime/i.test(nameEn)
      entity = { kind: catalogEntry.kind, id: record.id }
      imageName = record.imageName ?? null
      imageUrl = record.imageUrl ?? null
      if (Array.isArray(record.drops) && record.drops.length) {
        drops = uniqueTopDrops(record.drops, catalog.places)
      }
    } else {
      kind = classifyKind(uniqueName, exportResource)
      const exportEn = exportResource?.name ? dictEn[exportResource.name] : null
      const exportZh = exportResource?.name ? dictZh[exportResource.name] : null
      const wfcdName = typeof wfcdEntry?.name === 'string' ? wfcdEntry.name.trim() : null
      if (typeof exportEn === 'string' && exportEn.trim()) resolvedFromExport += 1
      else if (wfcdName) resolvedFromWfcd += 1
      else unresolvedNames += 1
      nameEn = (typeof exportEn === 'string' && exportEn.trim()) || humanize(uniqueName)
      nameZh = (typeof exportZh === 'string' && exportZh.trim()) || wfcdName || nameEn
      isPrime = /prime/i.test(uniqueName) || /prime/i.test(nameEn)
      imageName = basename(exportResource?.icon)
      imageUrl = null
    }
    nodes[uniqueName] = {
      nameEn,
      nameZh,
      nameCn: cnNameForEn(nameEn, nameZh) ?? nameZh,
      kind,
      isPrime,
      entity,
      imageName,
      imageUrl,
      drops,
    }
  }

  const extraCategories = [
    { key: 'resources', en: 'Resources', zh: '资源' },
    { key: 'components', en: 'Components', zh: '部件' },
  ]
  const categories = [...catalog.categories, ...extraCategories]
  const categoryByKey = new Map(categories.map((entry) => [entry.key, entry]))
  const targets: CraftingTarget[] = []
  for (const uniqueName of Object.keys(recipes)) {
    const catalogEntry = catalogByUnique.get(uniqueName)
    if (catalogEntry) {
      const record = catalogEntry.entity
      const node = nodes[uniqueName]!
      const recipe = recipes[uniqueName]!
      const isResource = catalogEntry.kind === 'resource'
      const categoryKey = isResource ? 'resources' : (record.category as string)
      const category = categoryByKey.get(categoryKey) ?? extraCategories[0]!
      const type = (record.type as string) ?? (isResource ? 'Resource' : 'Gear')
      const typeNameZh = isResource
        ? (RESOURCE_TYPE_ZH[type] ?? ITEM_TYPE_ZH[type] ?? type)
        : (ITEM_TYPE_ZH[type] ?? type)
      targets.push({
        id: record.id as string,
        uniqueName,
        nameEn: node.nameEn,
        nameZh: node.nameZh,
        nameCn: node.nameCn,
        kind: catalogEntry.kind,
        categoryKey,
        categoryNameEn: category.en,
        categoryNameZh: category.zh,
        type,
        typeNameEn: type,
        typeNameZh,
        imageName: (record.imageName as string | null) ?? null,
        imageUrl: (record.imageUrl as string | null | undefined) ?? null,
        isPrime: node.isPrime,
        tradable: Boolean(record.tradable),
        credits: recipe.credits,
        buildTime: recipe.buildTime,
      })
      continue
    }
    const component = componentByUnique.get(uniqueName)
    if (!component) continue
    const node = nodes[uniqueName]!
    const recipe = recipes[uniqueName]!
    const typeName = component.kind === 'aspect' ? 'Aspect' : 'Part'
    targets.push({
      id: component.id,
      uniqueName,
      nameEn: node.nameEn,
      nameZh: node.nameZh,
      nameCn: node.nameCn,
      kind: 'component',
      categoryKey: 'components',
      categoryNameEn: 'Components',
      categoryNameZh: '部件',
      type: component.kind,
      typeNameEn: typeName,
      typeNameZh: component.kind === 'aspect' ? '形态' : '部件',
      imageName: component.imageName,
      imageUrl: component.imageUrl,
      isPrime: false,
      tradable: false,
      credits: recipe.credits,
      buildTime: recipe.buildTime,
    })
  }
  const categoryOrder = new Map(categories.map((entry, index) => [entry.key, index]))
  targets.sort(
    (a, b) =>
      (categoryOrder.get(a.categoryKey) ?? 99) - (categoryOrder.get(b.categoryKey) ?? 99) ||
      a.nameEn.localeCompare(b.nameEn) ||
      a.id.localeCompare(b.id),
  )

  if (unresolvedNames > 0) warnings.push(`Crafting nodes with unresolved names: ${unresolvedNames}`)
  const sources: SourceRef[] = [
    { id: 'raw-export-plus', version: RAW_EXPORT_VERSION },
    { id: 'wfcd-items', version: WFCD_ITEMS_VERSION },
    { id: 'catalog', version: options.dataVersion },
  ]
  const snapshot: CraftingSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    imageBaseUrl: '',
    categories,
    targets,
    recipes,
    nodes,
  }
  return {
    snapshot,
    sources,
    stats: {
      targets: targets.length,
      recipes: Object.keys(recipes).length,
      nodes: Object.keys(nodes).length,
      resolvedFromCatalog,
      resolvedFromExport,
      resolvedFromWfcd,
      resolvedFromComponents,
      unresolvedNames,
    },
    warnings,
  }
}
