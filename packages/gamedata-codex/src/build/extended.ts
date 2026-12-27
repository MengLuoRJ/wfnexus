import { loadOfficialManifest, loadPublicExport, loadRawExport, loadWfcdItem } from '../sources/load.js'
import { officialAssetUrl } from '../merge/images.js'
import { cnNameForEn, localizeCnText } from '../localization/cn.js'
import { hashId } from '../util/hash.js'
import { cleanOfficialName, cleanOfficialZhDescription, cleanOfficialZhName, cleanText, normalizeName } from '../util/text.js'
import type {
  CatalogSnapshot,
  ComponentEntity,
  ComponentsSnapshot,
  CraftingSnapshot,
  ConsumableEntity,
  ConsumablesSnapshot,
  CosmeticEntity,
  CosmeticsSnapshot,
  CurrencyEntity,
  CurrenciesSnapshot,
  EntityRef,
  NamedDrop,
  RailjackPartEntity,
  RailjackSnapshot,
  RelicsSnapshot,
  SourceRef,
} from '../types.js'

// biome-ignore lint/suspicious/noExplicitAny: official/WFCD payloads are dynamic JSON
type AnyRecord = Record<string, any>

function basename(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  return value.split('/').filter(Boolean).pop()?.split('!')[0] ?? null
}

function byNameEn(entries: AnyRecord[] | undefined): Map<string, AnyRecord> {
  const map = new Map<string, AnyRecord>()
  for (const entry of entries ?? []) {
    if (entry && typeof entry.uniqueName === 'string') map.set(entry.uniqueName, entry)
  }
  return map
}

function localNameCloud(zhName: string | null, zhDesc: string | null, enName: string, enDesc: string): {
  nameZh: string
  nameCn: string
  descriptionZh: string
  descriptionCn: string
} {
  const nameZh = cleanOfficialZhName(zhName) || enName
  const nameCn = cnNameForEn(enName, nameZh) ?? localizeCnText(nameZh) ?? nameZh
  const descriptionZh = cleanOfficialZhDescription(zhDesc) || enDesc
  const descriptionCn = localizeCnText(descriptionZh)
  return { nameZh, nameCn, descriptionZh, descriptionCn }
}

function itemRef(id: string): EntityRef {
  return { module: 'catalog', kind: 'item', id }
}

function buildComponents(
  catalog: CatalogSnapshot,
  resourcesEn: AnyRecord[],
  resourcesZh: AnyRecord[],
  rawRecipes: Record<string, AnyRecord>,
  manifest: Map<string, string>,
): ComponentEntity[] {
  const enMap = byNameEn(resourcesEn)
  const zhMap = byNameEn(resourcesZh)
  const itemByName = new Map<string, AnyRecord>()
  for (const item of catalog.items) {
    if (!itemByName.has(item.nameEn.toLowerCase())) itemByName.set(item.nameEn.toLowerCase(), item)
  }
  const equinox = itemByName.get('equinox')
  const landingParents: Record<string, string> = {
    Mantys: 'mantis',
    Gyroscope: 'xiphos',
    BlueSky: 'scimitar',
    ZarimanShip: 'parallax',
    DefaultShip: 'liset',
  }

  const candidates = resourcesEn.filter((entry) => {
    const name = cleanText(entry?.name)
    const uniqueName = String(entry?.uniqueName ?? '')
    return /^Equinox (Day|Night) /i.test(name) || uniqueName.includes('/LandingCraftRecipes/')
  })

  const entities: ComponentEntity[] = []
  const aspects = new Map<string, ComponentEntity>()
  const seen = new Set<string>()

  for (const en of candidates) {
    const uniqueName = String(en?.uniqueName ?? '')
    if (!uniqueName || seen.has(uniqueName)) continue
    seen.add(uniqueName)
    const zh = zhMap.get(uniqueName)
    const nameEn = cleanOfficialName(en?.name) || basename(uniqueName) || uniqueName
    const descEn = cleanText(en?.description)
    const descZh = cleanOfficialZhDescription(zh?.description)
    const names = localNameCloud(cleanText(zh?.name), descZh, nameEn, descEn)
    const isEquinox = /^Equinox (Day|Night) /i.test(nameEn)
    const variantMatch = /^Equinox (Day|Night) /i.exec(nameEn)
    const variant = variantMatch ? variantMatch[1]!.toLowerCase() : null
    const isAspect = /Aspect$/i.test(nameEn)
    const slotMatch = /(Neuroptics|Chassis|Systems|Fuselage|Engines|Avionics)\b/i.exec(nameEn)
    const slot = slotMatch ? slotMatch[1]!.toLowerCase() : isAspect ? 'aspect' : null
    const textureLocation = manifest.get(uniqueName)
    const parentName = basename(en?.parentName)
    const landingPrefix = Object.keys(landingParents).find((prefix) => uniqueName.includes(`/${prefix}/`))
    const landingItem = landingPrefix
      ? itemByName.get(landingParents[landingPrefix]!)
      : parentName
        ? undefined
        : undefined
    let parent: EntityRef | null = null
    if (isEquinox && equinox) {
      if (isAspect) parent = itemRef(equinox.id)
      else if (variant) parent = null // filled after aspects are known
    } else if (landingItem) {
      parent = itemRef(landingItem.id)
    }
    const entity: ComponentEntity = {
      id: hashId('component', uniqueName),
      uniqueName,
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      kind: isAspect ? 'aspect' : 'part',
      parent,
      slot,
      variant,
      blueprintName: `${nameEn} Blueprint`,
      recipe: null,
      drops: [],
      imageName: textureLocation ? basename(textureLocation) : null,
      imageUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      imageSource: textureLocation ? 'official' : null,
      dataSource: 'official',
    }
    if (isEquinox && isAspect && variant) aspects.set(variant, entity)
    entities.push(entity)
  }

  for (const entity of entities) {
    if (entity.parent || !entity.variant || !/^Equinox /i.test(entity.nameEn)) continue
    const aspect = aspects.get(entity.variant)
    if (aspect) entity.parent = { module: 'components', kind: 'component', id: aspect.id }
  }

  const dropEnSet = new Set(catalog.dropNames.map((entry) => entry.en))
  const resourceByUnique = new Map(catalog.resources.map((resource) => [resource.uniqueName, resource]))
  for (const resource of catalog.resources) {
    if (resource.uniqueName.startsWith('/Lotus/Types/')) {
      resourceByUnique.set(`/Lotus/StoreItems/Types/${resource.uniqueName.slice('/Lotus/Types/'.length)}`, resource)
    } else if (resource.uniqueName.startsWith('/Lotus/StoreItems/Types/')) {
      resourceByUnique.set(`/Lotus/Types/${resource.uniqueName.slice('/Lotus/StoreItems/Types/'.length)}`, resource)
    }
  }
  for (const [blueprint, recipe] of Object.entries(rawRecipes)) {
    if (!manifest.has(blueprint)) continue
    const resultType = typeof recipe?.resultType === 'string' ? recipe.resultType : ''
    const resource = resourceByUnique.get(resultType) ?? resourceByUnique.get(resultType.replace('/Lotus/StoreItems/Types/', '/Lotus/Types/'))
    if (!resource) continue
    const nameEn = `${resource.nameEn} Blueprint`
    if (!dropEnSet.has(nameEn)) continue
    if (entities.some((entity) => entity.uniqueName === blueprint)) continue
    const textureLocation = manifest.get(blueprint)
    const nameZh = `${resource.nameZh} 蓝图`
    const nameCn = `${resource.nameCn ?? resource.nameZh} 蓝图`
    entities.push({
      id: hashId('component', blueprint),
      uniqueName: blueprint,
      nameEn,
      nameZh,
      nameCn,
      descriptionEn: resource.descriptionEn,
      descriptionZh: resource.descriptionZh,
      descriptionCn: resource.descriptionCn || resource.descriptionZh || undefined,
      kind: 'blueprint',
      parent: { module: 'catalog', kind: 'resource', id: resource.id },
      slot: null,
      variant: null,
      blueprintName: nameEn,
      recipe: null,
      drops: [],
      imageName: textureLocation ? basename(textureLocation) : null,
      imageUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      imageSource: textureLocation ? 'official' : null,
      dataSource: 'official',
    })
  }
  return entities
}

function buildCosmetics(
  resourcesEn: AnyRecord[],
  resourcesZh: AnyRecord[],
  dictEn: Record<string, string>,
  dictZh: Record<string, string>,
  manifest: Map<string, string>,
): CosmeticEntity[] {
  const zhMap = byNameEn(resourcesZh)
  const entities: CosmeticEntity[] = []
  const seenNames = new Set<string>()

  for (const en of resourcesEn) {
    const uniqueName = String(en?.uniqueName ?? '')
    const name = cleanText(en?.name)
    if (!uniqueName || !name) continue
    const isScene = uniqueName.includes('/PhotoboothTile') || /\bScene$/i.test(name)
    const isShipDeco = uniqueName.includes('/ShipDecos/')
    if (!isScene && !isShipDeco) continue
    const kind = isShipDeco
      ? /Noggle|BobbleHead/i.test(name) || /BobbleHead/i.test(uniqueName)
        ? 'noggle'
        : 'decoration'
      : 'scene'
    const normalized = normalizeName(name)
    if (seenNames.has(normalized)) continue
    seenNames.add(normalized)
    const zh = zhMap.get(uniqueName)
    const nameEn = cleanOfficialName(name) || name
    const descEn = cleanText(en?.description)
    const names = localNameCloud(cleanText(zh?.name), zh?.description, nameEn, descEn)
    const textureLocation = manifest.get(uniqueName)
    entities.push({
      id: hashId('cos', uniqueName),
      uniqueName,
      kind,
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      imageName: textureLocation ? basename(textureLocation) : null,
      imageUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      imageSource: textureLocation ? 'official' : null,
      tradable: Boolean(en?.tradable),
      recipe: null,
      drops: [],
      dataSource: 'official',
    })
  }

  for (const [key, rawName] of Object.entries(dictEn)) {
    if (!key.endsWith('Name')) continue
    if (!/(Ephemera|Sigil|Armor)/i.test(key) || /Challenge|Unlock/i.test(key)) continue
    const nameEn = cleanText(rawName)
    if (!nameEn || /CHALLENGE|UNLOCKED/i.test(nameEn)) continue
    const normalized = normalizeName(nameEn)
    if (seenNames.has(normalized)) continue
    const kind: CosmeticEntity['kind'] = /Ephemera/i.test(key) || /Ephemera/i.test(nameEn)
      ? 'ephemera'
      : /Sigil/i.test(key) || /Sigil/i.test(nameEn)
        ? 'sigil'
        : 'armor'
    const descKey = key.replace(/Name$/, 'Desc')
    const descEn = cleanText(dictEn[descKey])
    const rawZhName = dictZh[key]
    const rawZhDesc = dictZh[descKey]
    const names = localNameCloud(rawZhName, rawZhDesc, nameEn, descEn)
    if (kind !== 'armor' && !/Ephemera|Sigil/i.test(nameEn)) continue
    seenNames.add(normalized)
    entities.push({
      id: hashId('cos', `${kind}:${nameEn}`),
      uniqueName: null,
      kind,
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      imageName: null,
      imageUrl: null,
      imageSource: null,
      tradable: false,
      recipe: null,
      drops: [],
      dataSource: 'official-dict',
    })
  }
  return entities
}

function buildCurrencies(catalog: CatalogSnapshot): CurrencyEntity[] {
  const byUnique = new Map(catalog.resources.map((resource) => [resource.uniqueName, resource]))
  const kuva = catalog.resources.find((resource) => resource.uniqueName === '/Lotus/Types/Items/MiscItems/Kuva')
  const aya = catalog.resources.find((resource) => resource.uniqueName === '/Lotus/Types/Items/MiscItems/SchismKey')
  const fromResource = (
    key: string,
    en: string,
    zh: string,
    cn: string,
    resource = byUnique.get(`/Lotus/Types/Items/MiscItems/${en}`),
  ): CurrencyEntity => ({
    id: hashId('cur', key),
    key,
    uniqueName: resource?.uniqueName ?? null,
    nameEn: resource?.nameEn || en,
    nameZh: resource?.nameZh || zh,
    nameCn: resource?.nameCn || cn,
    descriptionEn: resource?.descriptionEn || '',
    descriptionZh: resource?.descriptionZh || '',
    descriptionCn: resource?.descriptionCn || resource?.descriptionZh || undefined,
    imageUrl: resource?.imageUrl ?? null,
    imageSource: resource?.imageSource ?? null,
    ...(resource ? { resourceId: resource.id } : {}),
    drops: [],
    dataSource: resource ? 'official' : 'official-dict',
  })
  return [
    fromResource('credits', 'Credits', '星币', '星币'),
    fromResource('endo', 'Endo', '内融核心', '内融核心'),
    fromResource('kuva', 'Kuva', '赤毒', '赤毒', kuva),
    fromResource('aya', 'Aya', '阿耶精华', '阿耶精华', aya),
    fromResource('hollars', 'Höllars', '霍拉币', '霍拉币'),
    fromResource('bits', 'Bits', '位元币', '位元币'),
  ]
}

const BOOSTER_PATTERN = /^(?:(\d+) Day )?(Affinity|Resource Drop Chance|Mod Drop Chance|Resource|Credit) Booster$/

function buildConsumables(catalog: CatalogSnapshot, manifest: Map<string, string>): ConsumableEntity[] {
  const slugs: Record<string, string> = {
    Affinity: 'AffinityBooster',
    'Resource Drop Chance': 'ResourceDropChanceBooster',
    'Mod Drop Chance': 'ModDropChanceBooster',
    Resource: 'ResourceAmountBooster',
    Credit: 'CreditBooster',
  }
  const entities: ConsumableEntity[] = []
  const seen = new Set<string>()
  for (const drop of catalog.dropNames) {
    if (drop.entity) continue
    const match = BOOSTER_PATTERN.exec(drop.en)
    if (!match) continue
    if (seen.has(drop.en)) continue
    seen.add(drop.en)
    const days = match[1] ? Number(match[1]) : null
    const slug = slugs[match[2]!]!
    const candidateKeys = days === null
      ? [`/Lotus/Types/StoreItems/Boosters/${slug}StoreItem`]
      : [`/Lotus/Types/StoreItems/Boosters/${slug}${days}DayStoreItem`]
    const uniqueName = candidateKeys.find((key) => manifest.has(key)) ?? null
    const textureLocation = uniqueName ? manifest.get(uniqueName) : undefined
    entities.push({
      id: hashId('con', drop.en.toLowerCase()),
      uniqueName,
      kind: 'booster',
      nameEn: drop.en,
      nameZh: drop.zh,
      nameCn: drop.cn,
      descriptionEn: '',
      descriptionZh: '',
      descriptionCn: undefined,
      durationDays: days,
      iconUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      iconSource: textureLocation ? 'official' : null,
      drops: [],
      dataSource: textureLocation ? 'official' : 'official-dict',
    })
  }
  return entities
}

function buildRailjack(dictEn: Record<string, string>, dictZh: Record<string, string>): RailjackPartEntity[] {
  const entities: RailjackPartEntity[] = []
  const seen = new Set<string>()
  const keyPattern = /^\/Lotus\/Language\/CrewShip\/(.+)_Name$/
  for (const [key, value] of Object.entries(dictEn)) {
    const match = keyPattern.exec(key)
    if (!match) continue
    const nameEn = cleanText(value)
    if (!nameEn || !/\bMK\s+(I|II|III|IV)\b/i.test(nameEn)) continue
    const normalized = normalizeName(nameEn)
    if (seen.has(normalized)) continue
    seen.add(normalized)
    const baseKey = match[1]!
    const descEn = cleanText(dictEn[`/Lotus/Language/CrewShip/${baseKey}_Desc`])
    const rawZhName = dictZh[key]
    const rawZhDesc = dictZh[`/Lotus/Language/CrewShip/${baseKey}_Desc`]
    const names = localNameCloud(rawZhName, rawZhDesc, nameEn, descEn)
    const houseMatch = /^(Lavan|Vidar|Zetki)\b/i.exec(nameEn)
    const house = houseMatch ? (houseMatch[1]!.charAt(0).toUpperCase() + houseMatch[1]!.slice(1).toLowerCase()) as RailjackPartEntity['house'] : null
    const markMatch = /\bMK\s+(IV|III|II|I)\b/i.exec(nameEn)
    const mark = markMatch ? markMatch[1]!.toUpperCase() as RailjackPartEntity['mark'] : null
    const category: RailjackPartEntity['category'] = /Engines?/i.test(nameEn)
      ? 'engine'
      : /Reactor/i.test(nameEn)
        ? 'reactor'
        : /Plating|Hull/i.test(nameEn)
          ? 'plating'
          : /Shield/i.test(nameEn)
            ? 'shield'
            : /Photor|Laith|Cryophon|Apoc|Carcinnox|Vort|Glazio|Talyn|Pulsar/i.test(nameEn)
              ? 'weapon'
              : 'other'
    entities.push({
      id: hashId('rail', nameEn.toLowerCase()),
      uniqueName: null,
      key: nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      house,
      category,
      mark,
      imageUrl: null,
      drops: [],
      dataSource: 'official-dict',
    })
  }
  return entities
}

function parseQuantity(value: string): number | undefined {
  const n = Number(value.replace(/,/g, ''))
  return Number.isFinite(n) ? n : undefined
}

function matchCurrency(en: string): { key: string; quantity?: number } | null {
  let m = /^(\d+)X ([\d,]+) Credits Cache$/i.exec(en)
  if (m) {
    const units = parseQuantity(m[2]!)
    return { key: 'credits', ...(units !== undefined ? { quantity: Number(m[1]) * units } : {}) }
  }
  m = /^([\d,]+) Credits Cache$/i.exec(en)
  if (m) return { key: 'credits', ...(parseQuantity(m[1]!) !== undefined ? { quantity: parseQuantity(m[1]!) } : {}) }
  m = /^([\d,]+) Credits$/i.exec(en)
  if (m) return { key: 'credits', ...(parseQuantity(m[1]!) !== undefined ? { quantity: parseQuantity(m[1]!) } : {}) }
  m = /^([\d,]+) Endo$/i.exec(en)
  if (m) return { key: 'endo', ...(parseQuantity(m[1]!) !== undefined ? { quantity: parseQuantity(m[1]!) } : {}) }
  m = /^(\d+)X ([\d,]+) Höllars Cache$/i.exec(en)
  if (m) {
    const units = parseQuantity(m[2]!)
    return { key: 'hollars', ...(units !== undefined ? { quantity: Number(m[1]) * units } : {}) }
  }
  m = /^([\d,]+) Höllars Cache$/i.exec(en)
  if (m) return { key: 'hollars', ...(parseQuantity(m[1]!) !== undefined ? { quantity: parseQuantity(m[1]!) } : {}) }
  m = /^(\d+)X ([\d,]+) Bits Cache$/i.exec(en)
  if (m) {
    const units = parseQuantity(m[2]!)
    return { key: 'bits', ...(units !== undefined ? { quantity: Number(m[1]) * units } : {}) }
  }
  m = /^([\d,]+) Bits Cache$/i.exec(en)
  if (m) return { key: 'bits', ...(parseQuantity(m[1]!) !== undefined ? { quantity: parseQuantity(m[1]!) } : {}) }
  return null
}

function addNamedDrop(list: NamedDrop[], drop: NamedDrop, seen: Set<string>): void {
  const key = `${drop.place}|${drop.rarity}|${drop.chance}`
  if (seen.has(key)) return
  seen.add(key)
  list.push(drop)
}

function sortDrops(list: NamedDrop[]): NamedDrop[] {
  return list.sort((a, b) => b.chance - a.chance || a.place.localeCompare(b.place))
}

export interface ExtendedBuildResult {
  components: ComponentsSnapshot
  cosmetics: CosmeticsSnapshot
  currencies: CurrenciesSnapshot
  consumables: ConsumablesSnapshot
  railjack: RailjackSnapshot
  linkedDrops: number
  unlinkedDrops: number
  warnings: string[]
}

export async function buildExtendedEntities(options: {
  catalog: CatalogSnapshot
  relics: RelicsSnapshot
  dataVersion: string
  generatedAt: string
}): Promise<ExtendedBuildResult> {
  const [resourcesEnPayload, resourcesZhPayload, dictEn, dictZh, manifest, wfcdZh, rawRecipes] = await Promise.all([
    loadPublicExport<{ ExportResources?: AnyRecord[] }>('ExportResources', 'en'),
    loadPublicExport<{ ExportResources?: AnyRecord[] }>('ExportResources', 'zh'),
    loadRawExport<Record<string, string>>('dict.en.json'),
    loadRawExport<Record<string, string>>('dict.zh.json'),
    loadOfficialManifest(),
    loadWfcdItem<Record<string, AnyRecord>>('i18n/zh.json'),
    loadRawExport<Record<string, AnyRecord>>('ExportRecipes.json'),
  ])
  void wfcdZh
  const resourcesEn = resourcesEnPayload?.ExportResources ?? []
  const resourcesZh = resourcesZhPayload?.ExportResources ?? []

  const componentEntities = buildComponents(options.catalog, resourcesEn, resourcesZh, rawRecipes, manifest)
  const cosmeticEntities = buildCosmetics(resourcesEn, resourcesZh, dictEn, dictZh, manifest)
  const currencyEntities = buildCurrencies(options.catalog)
  const consumableEntities = buildConsumables(options.catalog, manifest)
  const railjackEntities = buildRailjack(dictEn, dictZh)

  const componentByName = new Map<string, ComponentEntity>()
  for (const entity of componentEntities) {
    componentByName.set(normalizeName(entity.nameEn), entity)
    if (entity.blueprintName) componentByName.set(normalizeName(entity.blueprintName), entity)
  }
  const cosmeticByName = new Map<string, CosmeticEntity>()
  for (const entity of cosmeticEntities) cosmeticByName.set(normalizeName(entity.nameEn), entity)
  const cosmeticByDropName = new Map<string, CosmeticEntity>()
  for (const [name, entity] of cosmeticByName) {
    cosmeticByDropName.set(name, entity)
    cosmeticByDropName.set(`${name} blueprint`, entity)
  }
  const currencyByKey = new Map(currencyEntities.map((entity) => [entity.key, entity]))
  const consumableByName = new Map(consumableEntities.map((entity) => [normalizeName(entity.nameEn), entity]))
  const railjackByName = new Map(railjackEntities.map((entity) => [normalizeName(entity.nameEn), entity]))
  const relicByLegacyId = new Map<string, RelicsSnapshot['relics'][number]>()
  for (const relic of options.relics.relics) {
    if (relic.legacyId) relicByLegacyId.set(relic.legacyId.toLowerCase(), relic)
  }
  const relicByName = new Map<string, RelicsSnapshot['relics'][number]>()
  for (const relic of options.relics.relics) {
    relicByName.set(normalizeName(`${relic.nameEn} Relic`), relic)
  }

  const componentDrops = new Map<string, NamedDrop[]>()
  const componentSeen = new Map<string, Set<string>>()
  const cosmeticDrops = new Map<string, NamedDrop[]>()
  const cosmeticSeen = new Map<string, Set<string>>()
  const currencyDrops = new Map<string, NamedDrop[]>()
  const currencySeen = new Map<string, Set<string>>()
  const consumableDrops = new Map<string, NamedDrop[]>()
  const consumableSeen = new Map<string, Set<string>>()
  const railjackDrops = new Map<string, NamedDrop[]>()
  const railjackSeen = new Map<string, Set<string>>()

  for (const dropName of options.catalog.dropNames) {
    const raw = dropName.en
    const normalized = normalizeName(raw)
    let entity: EntityRef | null = dropName.entity
    let quantity: number | undefined = dropName.quantity
    let blueprint = Boolean(dropName.blueprint)
    let localized: { nameZh: string; nameCn: string } | null = null

    const component = componentByName.get(normalized)
    if (component && (!entity || (entity.module === 'catalog' && entity.kind === 'item'))) {
      entity = { module: 'components', kind: 'component', id: component.id }
      blueprint = normalized === normalizeName(component.blueprintName ?? '') || / Blueprint$/i.test(raw)
      localized = { nameZh: component.nameZh, nameCn: component.nameCn ?? component.nameZh }
    }
    if (!entity) {
      const currencyMatch = matchCurrency(raw)
      if (currencyMatch) {
        const currency = currencyByKey.get(currencyMatch.key)
        if (currency) {
          entity = { module: 'currencies', kind: 'currency', id: currency.id }
          quantity = currencyMatch.quantity
        }
      }
    }
    if (!entity) {
      const relicMatch = /^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+(.+?)\s+Relic(?:\s*\([^)]*\))?$/i.exec(raw)
      if (relicMatch) {
        const legacyId = `${relicMatch[1]!.toLowerCase()}-${relicMatch[2]!.toLowerCase()}`
        const relic = relicByLegacyId.get(legacyId) ?? relicByName.get(normalizeName(`${relicMatch[1]} ${relicMatch[2]} Relic`))
        if (relic) entity = { module: 'relics', kind: 'relic', id: relic.id }
      }
    }
    if (!entity) {
      const consumable = consumableByName.get(normalized)
      if (consumable) {
        entity = { module: 'consumables', kind: 'consumable', id: consumable.id }
        localized = { nameZh: consumable.nameZh, nameCn: consumable.nameCn ?? consumable.nameZh }
      }
    }
    if (!entity) {
      const cosmetic = cosmeticByDropName.get(normalized)
      if (cosmetic) {
        entity = { module: 'cosmetics', kind: 'cosmetic', id: cosmetic.id }
        blueprint = / Blueprint$/i.test(raw)
        localized = { nameZh: cosmetic.nameZh, nameCn: cosmetic.nameCn ?? cosmetic.nameZh }
      }
    }
    if (!entity) {
      const railjack = railjackByName.get(normalized)
      if (railjack) {
        entity = { module: 'railjack', kind: 'railjack', id: railjack.id }
        localized = { nameZh: railjack.nameZh, nameCn: railjack.nameCn ?? railjack.nameZh }
      }
    }

    if (entity && entity !== dropName.entity) {
      dropName.entity = entity
      if (quantity !== undefined) dropName.quantity = quantity
      if (blueprint) dropName.blueprint = true
      if (localized && entity.module !== 'catalog' && entity.module !== 'relics' && entity.module !== 'currencies') {
        const zhSuffix = blueprint && !/蓝图$/.test(localized.nameZh) ? ' 蓝图' : ''
        const cnSuffix = blueprint && !/蓝图$/.test(localized.nameCn) ? ' 蓝图' : ''
        dropName.zh = `${localized.nameZh}${zhSuffix}`
        dropName.cn = `${localized.nameCn}${cnSuffix}`
      }
    }
  }

  // Attach named drop rows to all newly linked module entities.
  for (const row of options.catalog.dropRows) {
    const nameEntry = options.catalog.dropNames[row[1]!]
    if (!nameEntry?.entity) continue
    const module = nameEntry.entity.module
    if (module === 'catalog') continue
    const place = options.catalog.places[row[0]!]
    const rarity = options.catalog.rarities[row[2]!]
    const chance = row[3]!
    if (!place || !rarity) continue
    const drop: NamedDrop = { place, rarity, chance }
    const store = module === 'components'
      ? componentDrops
      : module === 'cosmetics'
        ? cosmeticDrops
        : module === 'currencies'
          ? currencyDrops
          : module === 'consumables'
            ? consumableDrops
            : module === 'railjack'
              ? railjackDrops
              : null
    if (!store) continue
    const seenStore = module === 'components'
      ? componentSeen
      : module === 'cosmetics'
        ? cosmeticSeen
        : module === 'currencies'
          ? currencySeen
          : module === 'consumables'
            ? consumableSeen
            : railjackSeen
    let list = store.get(nameEntry.entity.id)
    if (!list) {
      list = []
      store.set(nameEntry.entity.id, list)
    }
    let seen = seenStore.get(nameEntry.entity.id)
    if (!seen) {
      seen = new Set()
      seenStore.set(nameEntry.entity.id, seen)
    }
    addNamedDrop(list, drop, seen)
  }

  for (const entity of componentEntities) entity.drops = sortDrops(componentDrops.get(entity.id) ?? [])
  for (const entity of cosmeticEntities) entity.drops = sortDrops(cosmeticDrops.get(entity.id) ?? [])
  for (const entity of currencyEntities) entity.drops = sortDrops(currencyDrops.get(entity.id) ?? [])
  for (const entity of consumableEntities) entity.drops = sortDrops(consumableDrops.get(entity.id) ?? [])
  for (const entity of railjackEntities) entity.drops = sortDrops(railjackDrops.get(entity.id) ?? [])

  const linkedDrops = options.catalog.dropNames.filter((entry) => Boolean(entry.entity)).length
  const unlinkedDrops = options.catalog.dropNames.length - linkedDrops
  const sources: SourceRef[] = [
    { id: 'public-export', version: 'ExportResources en/zh + ExportManifest' },
    { id: 'raw-export-plus', version: 'dict.en/zh (ExportResources, CrewShip, Cosmetics)' },
    { id: 'overrides', version: 'wfnexus self-maintained CN terminology' },
  ]
  const base = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
  }
  return {
    components: { ...base, entities: componentEntities },
    cosmetics: { ...base, entities: cosmeticEntities },
    currencies: { ...base, entities: currencyEntities },
    consumables: { ...base, entities: consumableEntities },
    railjack: { ...base, entities: railjackEntities },
    linkedDrops,
    unlinkedDrops,
    warnings: [],
  }
}


export function attachComponentRecipes(components: ComponentsSnapshot, crafting: CraftingSnapshot): void {
  for (const entity of components.entities) {
    const recipe = crafting.recipes[entity.uniqueName]
    if (!recipe) continue
    entity.recipe = {
      credits: recipe.credits,
      buildTime: recipe.buildTime,
      items: recipe.ingredients.map((ingredient) => {
        const node = crafting.nodes[ingredient.uniqueName]
        const ref = node?.entity
          ? {
              entity: {
                module: (node.entity.module ?? 'catalog') as EntityRef['module'],
                kind: node.entity.kind as EntityRef['kind'],
                id: node.entity.id,
              },
            }
          : {}
        return {
          uniqueName: ingredient.uniqueName,
          nameEn: node?.nameEn ?? ingredient.uniqueName.split('/').pop() ?? ingredient.uniqueName,
          nameZh: node?.nameZh ?? node?.nameEn ?? ingredient.uniqueName,
          nameCn: node?.nameCn,
          count: ingredient.count,
          ...ref,
        }
      }),
    }
  }
}
