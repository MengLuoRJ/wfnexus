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

function parseBlueprintDropName(raw: string): { base: string; quantity?: number } | null {
  if (!/ Blueprint$/i.test(raw)) return null
  let base = raw.replace(/ Blueprint$/i, '').trim()
  let quantity: number | undefined
  let m = /^(\d+)X\s+(.+)$/i.exec(base)
  if (m) {
    quantity = Number(m[1])
    base = m[2]!.trim()
  }
  m = /^(.+?)\s+[xX](\d+)$/.exec(base)
  if (m) {
    const n = Number(m[2])
    quantity = quantity === undefined ? n : quantity * n
    base = m[1]!.trim()
  }
  m = /^(.+?)\s+\(x(\d+)\)$/i.exec(base)
  if (m) {
    const n = Number(m[2])
    quantity = quantity === undefined ? n : quantity * n
    base = m[1]!.trim()
  }
  return base ? { base, ...(quantity !== undefined ? { quantity } : {}) } : null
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
  wfcdMisc: AnyRecord[],
  wfcdZh: Record<string, AnyRecord>,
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

  for (const raw of wfcdMisc) {
    if (!raw || !['Amp', 'K-Drive Component', 'Ship Segment'].includes(String(raw.type ?? ''))) continue
    const uniqueName = typeof raw.uniqueName === 'string' ? raw.uniqueName : ''
    const rawName = cleanText(raw.name)
    if (!uniqueName || !rawName || seen.has(uniqueName)) continue
    seen.add(uniqueName)
    const zh = wfcdZh[uniqueName] ?? {}
    const nameEn = cleanOfficialName(rawName) || rawName
    const descEn = cleanText(raw.description)
    const descZh = cleanOfficialZhDescription(zh.description)
    const names = localNameCloud(cleanText(zh.name), descZh, nameEn, descEn)
    const textureLocation = manifest.get(uniqueName)
    const kind = raw.type === 'Amp' ? /(Prism|Scaffold|Brace)/i.exec(nameEn)?.[1]?.toLowerCase() : null
    const kdriveSlot = /(Deck|Front|Engine|Jet)$/i.exec(uniqueName)?.[1]?.toLowerCase() ?? null
    const slot = (raw.type === 'Ship Segment' ? 'segment' : raw.type === 'K-Drive Component' ? kdriveSlot : kind) ?? null
    entities.push({
      id: hashId('component', uniqueName),
      uniqueName,
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      kind: 'part',
      parent: null,
      slot,
      variant: raw.type === 'Amp' ? 'amp' : raw.type === 'K-Drive Component' ? 'k-drive' : 'ship',
      blueprintName: `${nameEn} Blueprint`,
      recipe: null,
      drops: [],
      imageName: textureLocation ? basename(textureLocation) : cleanText(raw.imageName) || null,
      imageUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      imageSource: textureLocation ? 'official' : null,
      dataSource: textureLocation ? 'official' : 'wfcd',
    })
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
  const itemByUnique = new Map(catalog.items.map((item) => [item.uniqueName, item]))
  const targetByName = new Map<string, { ref: EntityRef; entity: AnyRecord }>()
  for (const resource of catalog.resources) {
    if (!targetByName.has(normalizeName(resource.nameEn))) {
      targetByName.set(normalizeName(resource.nameEn), {
        ref: { module: 'catalog', kind: 'resource', id: resource.id },
        entity: resource,
      })
    }
  }
  for (const item of catalog.items) {
    if (!targetByName.has(normalizeName(item.nameEn))) {
      targetByName.set(normalizeName(item.nameEn), {
        ref: { module: 'catalog', kind: 'item', id: item.id },
        entity: item,
      })
    }
  }
  const recipeCandidatesByResult = new Map<string, string[]>()
  for (const [blueprint, recipe] of Object.entries(rawRecipes)) {
    if (!manifest.has(blueprint) || !/Blueprint$/i.test(blueprint)) continue
    const resultType = typeof recipe?.resultType === 'string' ? recipe.resultType : ''
    if (!resultType) continue
    const list = recipeCandidatesByResult.get(resultType) ?? []
    list.push(blueprint)
    recipeCandidatesByResult.set(resultType, list)
  }
  const createdBlueprintFor = new Set<string>()
  for (const drop of catalog.dropNames) {
    if (drop.entity) continue
    const parsed = parseBlueprintDropName(drop.en)
    if (!parsed) continue
    const target = targetByName.get(normalizeName(parsed.base))
    if (!target) continue
    const { entity: targetEntity } = target
    const targetUniqueName = targetEntity.uniqueName
    if (createdBlueprintFor.has(targetUniqueName)) continue
    const ref = resourceByUnique.get(targetUniqueName) ?? itemByUnique.get(targetUniqueName)
    const recipeKeys = recipeCandidatesByResult.get(targetUniqueName) ?? recipeCandidatesByResult.get(
      targetUniqueName.startsWith('/Lotus/Types/')
        ? targetUniqueName.replace('/Lotus/Types/', '/Lotus/StoreItems/Types/')
        : targetUniqueName.startsWith('/Lotus/StoreItems/Types/')
          ? targetUniqueName.replace('/Lotus/StoreItems/Types/', '/Lotus/Types/')
          : targetUniqueName,
    ) ?? []
    const blueprint = recipeKeys.sort((a, b) => a.length - b.length || a.localeCompare(b))[0]
    if (!blueprint || !ref) continue
    if (entities.some((entity) => entity.uniqueName === blueprint)) {
      createdBlueprintFor.add(targetUniqueName)
      continue
    }
    createdBlueprintFor.add(targetUniqueName)
    const textureLocation = manifest.get(blueprint)
    const nameEn = `${targetEntity.nameEn} Blueprint`
    const nameZh = `${targetEntity.nameZh} 蓝图`
    const nameCn = `${targetEntity.nameCn ?? targetEntity.nameZh} 蓝图`
    entities.push({
      id: hashId('component', blueprint),
      uniqueName: blueprint,
      nameEn,
      nameZh,
      nameCn,
      descriptionEn: targetEntity.descriptionEn,
      descriptionZh: targetEntity.descriptionZh,
      descriptionCn: targetEntity.descriptionCn || targetEntity.descriptionZh || undefined,
      kind: 'blueprint',
      parent: target.ref,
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
  catalog: CatalogSnapshot,
  resourcesEn: AnyRecord[],
  resourcesZh: AnyRecord[],
  wfcdMisc: AnyRecord[],
  wfcdZh: Record<string, AnyRecord>,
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

  for (const raw of wfcdMisc) {
    if (!raw || raw.type !== 'Simulacrum') continue
    const uniqueName = typeof raw.uniqueName === 'string' ? raw.uniqueName : ''
    const rawName = cleanText(raw.name)
    if (!uniqueName || !rawName) continue
    const normalized = normalizeName(rawName)
    if (seenNames.has(normalized)) continue
    seenNames.add(normalized)
    const zh = wfcdZh[uniqueName] ?? {}
    const nameEn = cleanOfficialName(rawName) || rawName
    const descEn = cleanText(raw.description)
    const names = localNameCloud(cleanText(zh.name), zh.description, nameEn, descEn)
    const textureLocation = manifest.get(uniqueName)
    entities.push({
      id: hashId('cos', uniqueName),
      uniqueName,
      kind: 'simulacrum',
      nameEn,
      nameZh: names.nameZh,
      nameCn: names.nameCn,
      descriptionEn: descEn,
      descriptionZh: names.descriptionZh,
      descriptionCn: names.descriptionCn || undefined,
      imageName: textureLocation ? basename(textureLocation) : cleanText(raw.imageName) || null,
      imageUrl: textureLocation ? officialAssetUrl(textureLocation) : null,
      imageSource: textureLocation ? 'official' : null,
      tradable: false,
      recipe: null,
      drops: [],
      dataSource: textureLocation ? 'official' : 'wfcd',
    })
  }

  for (const [key, rawName] of Object.entries(dictEn)) {
    if (!key.endsWith('Name')) continue
    const valueEn = cleanText(rawName)
    if (!valueEn || /CHALLENGE|UNLOCKED/i.test(valueEn)) continue
    const isShipDeco = /^\/Lotus\/Language\/ShipDecorations\/.*Name$/i.test(key) && !/Desc$/i.test(key)
    const isEmote = /^\/Lotus\/Language\/Emotes\/.*Name$/i.test(key) || /EmoteName$/i.test(key)
    const isSyandana = /Syandana/i.test(valueEn) && !/Challenge|Bundle|Collection|Pack|Unlock/i.test(key + valueEn)
    if (!isShipDeco && !isEmote && !isSyandana) continue
    const kind: CosmeticEntity['kind'] = isEmote
      ? 'emote'
      : isSyandana
        ? 'syandana'
        : /WallpaperName$|Stencil/i.test(key + valueEn)
          ? 'stencil'
          : 'decoration'
    const normalized = normalizeName(valueEn)
    if (seenNames.has(normalized)) continue
    const descKey = key.replace(/Name$/, 'Desc')
    const descEn = cleanText(dictEn[descKey])
    const names = localNameCloud(dictZh[key], dictZh[descKey], valueEn, descEn)
    seenNames.add(normalized)
    entities.push({
      id: hashId('cos', `${kind}:${valueEn}`),
      uniqueName: null,
      kind,
      nameEn: valueEn,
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

  for (const [key, rawName] of Object.entries(dictEn)) {
    if (!key.endsWith('Name')) continue
    if (!/(Ephemera|Sigil|Armor|Armour|Skin|Cuirass|Pauldrons|Greaves|Mask|Apparel|Helmet|Hood|Bodysuit|Leggings|Guard Arm|Guard Chest|Guard Leg)/i.test(key) || /Challenge|Unlock|Desc/i.test(key)) continue
    const nameEn = cleanText(rawName)
    if (!nameEn || /CHALLENGE|UNLOCKED/i.test(nameEn)) continue
    const normalized = normalizeName(nameEn)
    if (seenNames.has(normalized)) continue
    const kind: CosmeticEntity['kind'] = /Ephemera/i.test(key) || /Ephemera/i.test(nameEn)
      ? 'ephemera'
      : /Sigil/i.test(key) || /Sigil/i.test(nameEn)
        ? 'sigil'
        : /Skin/i.test(key) || /Skin$/i.test(nameEn)
          ? 'skin'
          : 'armor'
    const descKey = key.replace(/Name$/, 'Desc')
    const descEn = cleanText(dictEn[descKey])
    const rawZhName = dictZh[key]
    const rawZhDesc = dictZh[descKey]
    const names = localNameCloud(rawZhName, rawZhDesc, nameEn, descEn)
    if (kind !== 'armor' && !/Ephemera|Sigil|Skin/i.test(nameEn)) continue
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
  for (const drop of catalog.dropNames) {
    const match = /(Skin|Syandana|Emote|Stencil|Sigil)$/i.exec(drop.en)
    if (!match) continue
    const normalized = normalizeName(drop.en)
    if (seenNames.has(normalized)) continue
    seenNames.add(normalized)
    const suffix = match[1]!.toLowerCase()
    const kind: CosmeticEntity['kind'] = suffix === 'skin'
      ? 'skin'
      : suffix === 'syandana'
        ? 'syandana'
        : suffix === 'emote'
          ? 'emote'
          : suffix === 'stencil'
            ? 'stencil'
            : 'sigil'
    entities.push({
      id: hashId('cos', `${kind}:${drop.en}`),
      uniqueName: null,
      kind,
      nameEn: drop.en,
      nameZh: drop.zh,
      nameCn: drop.cn,
      descriptionEn: '',
      descriptionZh: '',
      descriptionCn: undefined,
      imageName: null,
      imageUrl: null,
      imageSource: null,
      tradable: false,
      recipe: null,
      drops: [],
      dataSource: 'official',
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
    if (!key.startsWith('/Lotus/Language/CrewShip/')) continue
    const nameEn = cleanText(value)
    if (!nameEn || !/\bMK\s+(I|II|III|IV)\b/i.test(nameEn)) continue
    const isComponent = keyPattern.test(key)
    const isHouseWeapon = /^(Lavan|Vidar|Zetki)\s+/i.test(nameEn)
    if (!isComponent && !isHouseWeapon) continue
    if (nameEn.length > 60 || /[.!?]/.test(nameEn)) continue
    const normalized = normalizeName(nameEn)
    if (seen.has(normalized)) continue
    seen.add(normalized)
    const match = keyPattern.exec(key)
    const baseKey = match ? match[1]! : key.slice('/Lotus/Language/CrewShip/'.length)
    const descKeyCandidates = match
      ? [`/Lotus/Language/CrewShip/${baseKey}_Desc`, `/Lotus/Language/CrewShip/${baseKey}Desc`]
      : [`${key}Desc`, `${key}_Desc`]
    const descKey = descKeyCandidates.find((candidate) => dictEn[candidate]) ?? descKeyCandidates[0]!
    const descEn = cleanText(dictEn[descKey])
    const rawZhName = dictZh[key]
    const rawZhDesc = dictZh[descKey]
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
            : /Glazio|Cryophon|Photor|Talyn|Apoc|Vort|Pulsar|Carcinnox|Laith/i.test(nameEn)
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
  const [resourcesEnPayload, resourcesZhPayload, dictEn, dictZh, manifest, wfcdZh, wfcdMisc, rawRecipes] = await Promise.all([
    loadPublicExport<{ ExportResources?: AnyRecord[] }>('ExportResources', 'en'),
    loadPublicExport<{ ExportResources?: AnyRecord[] }>('ExportResources', 'zh'),
    loadRawExport<Record<string, string>>('dict.en.json'),
    loadRawExport<Record<string, string>>('dict.zh.json'),
    loadOfficialManifest(),
    loadWfcdItem<Record<string, AnyRecord>>('i18n/zh.json'),
    loadWfcdItem<AnyRecord[]>('Misc.json'),
    loadRawExport<Record<string, AnyRecord>>('ExportRecipes.json'),
  ])
  const resourcesEn = resourcesEnPayload?.ExportResources ?? []
  const resourcesZh = resourcesZhPayload?.ExportResources ?? []

  const componentEntities = buildComponents(options.catalog, resourcesEn, resourcesZh, wfcdMisc, wfcdZh, rawRecipes, manifest)
  const cosmeticEntities = buildCosmetics(options.catalog, resourcesEn, resourcesZh, wfcdMisc, wfcdZh, dictEn, dictZh, manifest)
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
  const catalogModByName = new Map<string, { ref: EntityRef; nameZh: string; nameCn: string }>()
  const catalogItemOrResourceByName = new Map<string, { ref: EntityRef; nameZh: string; nameCn: string }>()
  for (const mod of options.catalog.mods) {
    if (!catalogModByName.has(normalizeName(mod.nameEn))) {
      catalogModByName.set(normalizeName(mod.nameEn), {
        ref: { module: 'catalog', kind: 'mod', id: mod.id },
        nameZh: mod.nameZh,
        nameCn: mod.nameCn ?? mod.nameZh,
      })
    }
  }
  for (const resource of options.catalog.resources) {
    if (!catalogItemOrResourceByName.has(normalizeName(resource.nameEn))) {
      catalogItemOrResourceByName.set(normalizeName(resource.nameEn), {
        ref: { module: 'catalog', kind: 'resource', id: resource.id },
        nameZh: resource.nameZh,
        nameCn: resource.nameCn ?? resource.nameZh,
      })
    }
  }
  for (const item of options.catalog.items) {
    if (!catalogItemOrResourceByName.has(normalizeName(item.nameEn))) {
      catalogItemOrResourceByName.set(normalizeName(item.nameEn), {
        ref: { module: 'catalog', kind: 'item', id: item.id },
        nameZh: item.nameZh,
        nameCn: item.nameCn ?? item.nameZh,
      })
    }
  }
  const catalogEntityById = new Map<string, { drops: import('../types.js').EntityDrop[] }>()
  for (const item of options.catalog.items) catalogEntityById.set(item.id, item)
  for (const mod of options.catalog.mods) catalogEntityById.set(mod.id, mod)
  for (const resource of options.catalog.resources) catalogEntityById.set(resource.id, resource)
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
      const parenMatch = /^(.+?)\s+\(([^)]+)\)$/.exec(raw)
      if (parenMatch) {
        const base = parenMatch[1]!.trim()
        const parentEn = parenMatch[2]!.trim()
        const mod = catalogModByName.get(normalizeName(base))
        if (mod) {
          const parentCn = cnNameForEn(parentEn, parentEn) ?? parentEn
          entity = mod.ref
          localized = {
            nameZh: `${mod.nameZh} (${parentEn})`,
            nameCn: `${mod.nameCn}（${parentCn}）`,
          }
        }
      }
    }
    if (!entity) {
      const parsedBlueprint = parseBlueprintDropName(raw)
      if (parsedBlueprint) {
        const bpComponent =
          componentByName.get(normalizeName(`${parsedBlueprint.base} Blueprint`)) ??
          componentByName.get(normalizeName(parsedBlueprint.base))
        if (bpComponent) {
          entity = { module: 'components', kind: 'component', id: bpComponent.id }
          blueprint = true
          if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
          localized = { nameZh: bpComponent.nameZh, nameCn: bpComponent.nameCn ?? bpComponent.nameZh }
        } else {
          const target = catalogItemOrResourceByName.get(normalizeName(parsedBlueprint.base))
          const cosmetic = cosmeticByName.get(normalizeName(parsedBlueprint.base))
          if (target) {
            entity = target.ref
            blueprint = true
            if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
            localized = { nameZh: target.nameZh, nameCn: target.nameCn }
          } else if (cosmetic) {
            entity = { module: 'cosmetics', kind: 'cosmetic', id: cosmetic.id }
            blueprint = true
            if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
            localized = { nameZh: cosmetic.nameZh, nameCn: cosmetic.nameCn ?? cosmetic.nameZh }
          }
        }
      }
    }
    if (!entity) {
      const vendorMatch = /^(.+?)\s*\(([^)]+)\)$/.exec(raw)
      if (vendorMatch) {
        const parsedBlueprint = parseBlueprintDropName(vendorMatch[1]!.trim())
        if (parsedBlueprint) {
          const bpComponent =
            componentByName.get(normalizeName(`${parsedBlueprint.base} Blueprint`)) ??
            componentByName.get(normalizeName(parsedBlueprint.base))
          if (bpComponent) {
            entity = { module: 'components', kind: 'component', id: bpComponent.id }
            blueprint = true
            if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
            localized = { nameZh: bpComponent.nameZh, nameCn: bpComponent.nameCn ?? bpComponent.nameZh }
          } else {
            const target = catalogItemOrResourceByName.get(normalizeName(parsedBlueprint.base))
            const cosmetic = cosmeticByName.get(normalizeName(parsedBlueprint.base))
            if (target) {
              entity = target.ref
              blueprint = true
              if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
              localized = { nameZh: target.nameZh, nameCn: target.nameCn }
            } else if (cosmetic) {
              entity = { module: 'cosmetics', kind: 'cosmetic', id: cosmetic.id }
              blueprint = true
              if (parsedBlueprint.quantity !== undefined) quantity = parsedBlueprint.quantity
              localized = { nameZh: cosmetic.nameZh, nameCn: cosmetic.nameCn ?? cosmetic.nameZh }
            }
          }
        }
        if (!entity) {
          const baseName = vendorMatch[1]!.trim()
          const baseNorm = normalizeName(baseName)
          const catalogTarget = catalogItemOrResourceByName.get(baseNorm) ?? catalogModByName.get(baseNorm)
          const cosmeticTarget = cosmeticByName.get(baseNorm)
          const componentTarget = componentByName.get(baseNorm)
          if (catalogTarget) {
            entity = catalogTarget.ref
            localized = { nameZh: catalogTarget.nameZh, nameCn: catalogTarget.nameCn }
          } else if (cosmeticTarget) {
            entity = { module: 'cosmetics', kind: 'cosmetic', id: cosmeticTarget.id }
            localized = { nameZh: cosmeticTarget.nameZh, nameCn: cosmeticTarget.nameCn ?? cosmeticTarget.nameZh }
          } else if (componentTarget) {
            entity = { module: 'components', kind: 'component', id: componentTarget.id }
            localized = { nameZh: componentTarget.nameZh, nameCn: componentTarget.nameCn ?? componentTarget.nameZh }
          }
        }
      }
    }
    if (!entity && /\*$/.test(raw)) {
      const base = normalizeName(raw.replace(/\*+$/, ''))
      const target = catalogItemOrResourceByName.get(base)
      if (target) {
        entity = target.ref
        localized = { nameZh: target.nameZh, nameCn: target.nameCn }
      }
    }
    if (!entity) {
      const quantityPrefix = /^(\d+)X\s+(.+)$/i.exec(raw)
      if (quantityPrefix) {
        const amount = Number(quantityPrefix[1])
        const rawBase = quantityPrefix[2]!.trim()
        const candidates = [normalizeName(rawBase), normalizeName(rawBase.replace(/s$/i, ''))]
        if (/^ducats?$/i.test(rawBase)) candidates.push(normalizeName('Orokin Ducats'))
        let target = candidates.map((key) => catalogItemOrResourceByName.get(key)).find(Boolean)
        let component = candidates.map((key) => componentByName.get(key)).find(Boolean)
        let cosmetic = candidates.map((key) => cosmeticByName.get(key)).find(Boolean)
        if (target) {
          entity = target.ref
          quantity = amount
          localized = { nameZh: target.nameZh, nameCn: target.nameCn }
        } else if (component) {
          entity = { module: 'components', kind: 'component', id: component.id }
          quantity = amount
          localized = { nameZh: component.nameZh, nameCn: component.nameCn ?? component.nameZh }
        } else if (cosmetic) {
          entity = { module: 'cosmetics', kind: 'cosmetic', id: cosmetic.id }
          quantity = amount
          localized = { nameZh: cosmetic.nameZh, nameCn: cosmetic.nameCn ?? cosmetic.nameZh }
        }
      }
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
      if (localized && entity.module !== 'relics' && entity.module !== 'currencies') {
        const zhSuffix = blueprint && !/蓝图$/.test(localized.nameZh) ? ' 蓝图' : ''
        const cnSuffix = blueprint && !/蓝图$/.test(localized.nameCn) ? ' 蓝图' : ''
        const prefix = quantity !== undefined ? `${quantity} × ` : ''
        dropName.zh = `${prefix}${localized.nameZh}${zhSuffix}`
        dropName.cn = `${prefix}${localized.nameCn}${cnSuffix}`
      }
    }
  }

  // Attach named drop rows to all newly linked module entities.
  for (const row of options.catalog.dropRows) {
    const nameEntry = options.catalog.dropNames[row[1]!]
    if (!nameEntry?.entity) continue
    const module = nameEntry.entity.module
    if (module === 'catalog') {
      const entity = catalogEntityById.get(nameEntry.entity.id)
      if (entity) {
        const placeIdx = row[0]!
        const rarityIdx = row[2]!
        const value = row[3]!
        const exists = entity.drops.some((drop) => drop[0] === placeIdx && drop[1] === rarityIdx && drop[2] === value)
        if (!exists) entity.drops.push([placeIdx, rarityIdx, value])
      }
      continue
    }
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
