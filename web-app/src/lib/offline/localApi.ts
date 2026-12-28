/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  RivenEngineError,
  analyzeRiven,
  buildRivenTable,
  eligibilityOf,
  quirks,
  rangeValue,
  resolveRivenConfig,
  type RivenAnalyzeRequest,
  type RivenAnalyzeResult,
  type RivenCurseScoring,
  type RivenCustomBuffs,
  type RivenData,
  type RivenFactionKey,
  type RivenLoadoutSelection,
  type RivenShapeKey,
} from '@wfnexus/riven-engine'
import { getCachedPack, getLiveSnapshot } from './cache'

export class OfflineUnavailableError extends Error {
  readonly code: string
  constructor(message = 'Offline data is unavailable.', code = 'OFFLINE_UNAVAILABLE') {
    super(message)
    this.name = 'OfflineUnavailableError'
    this.code = code
  }
}

interface LocalRequest {
  method: string
  path: string
  params: Record<string, any>
  body?: any
}

function paginate<T>(items: T[], pageRaw: unknown, size: number) {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / size))
  const page = Math.min(Math.max(1, Number(pageRaw) || 1), totalPages)
  const start = (page - 1) * size
  return { total, totalPages, page, slice: items.slice(start, start + size) }
}

function withMeta(meta: any, extra: Record<string, any> = {}) {
  return { ...meta, serverTime: new Date().toISOString(), ...extra }
}

function textMatch(value: unknown, needle: string): boolean {
  return typeof value === 'string' && value.toLowerCase().includes(needle)
}

function uniqueOptions(values: Array<[string, string]>): Array<{ key: string; name: string; count: number }> {
  const map = new Map<string, { key: string; name: string; count: number }>()
  for (const [key, name] of values) {
    const existing = map.get(key)
    if (existing) existing.count += 1
    else map.set(key, { key, name, count: 1 })
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

const RIVEN_FACTION_KEYS = new Set<RivenFactionKey>([
  'grineer',
  'corpus',
  'infested',
  'orokin',
  'scaldra',
  'techrot',
])

const RIVEN_CUSTOM_KEYS = new Set<keyof RivenCustomBuffs>([
  'damagePct',
  'multishotPct',
  'critChancePct',
  'critChanceFlat',
  'critDamagePct',
  'fireRatePct',
  'reloadSpeedPct',
  'magazinePct',
  'statusChancePct',
  'elementPct',
])

function mapRivenEngineError(error: unknown): never {
  if (error instanceof RivenEngineError) {
    throw new OfflineUnavailableError(error.message, error.code)
  }
  throw error
}

function buildRivenRequest(pack: any, params: Record<string, any>): RivenAnalyzeRequest {
  if (pack.raw?.schemaVersion !== 2) {
    throw new OfflineUnavailableError('Riven offline data is outdated.', 'OFFLINE_DATA_OUTDATED')
  }
  const rankRaw = String(params.rank ?? '').trim()
  const rank = rankRaw === '' ? 8 : Number(rankRaw)
  if (!Number.isInteger(rank) || rank < 0 || rank > pack.raw.maxRank) {
    throw new OfflineUnavailableError('Invalid rank', 'INVALID_RANK')
  }
  const positiveIds = String(params.pos ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  const negativeRaw = String(params.neg ?? '').trim()
  const negativeId = negativeRaw ? negativeRaw : null

  let values: Record<string, number> | undefined
  const valsRaw = String(params.vals ?? '').trim()
  if (valsRaw) {
    values = {}
    for (const token of valsRaw.split(',')) {
      const entry = token.trim()
      if (!entry) continue
      const separator = entry.indexOf(':')
      if (separator <= 0) {
        throw new OfflineUnavailableError(`Invalid stat value "${entry}".`, 'INVALID_VALUE')
      }
      const statId = entry.slice(0, separator).trim()
      const numeric = Number(entry.slice(separator + 1))
      if (!statId || !Number.isFinite(numeric)) {
        throw new OfflineUnavailableError(`Invalid stat value "${entry}".`, 'INVALID_VALUE')
      }
      values[statId] = numeric
    }
    if (Object.keys(values).length === 0) values = undefined
  }

  let loadout: RivenLoadoutSelection[] | undefined
  const loadoutRaw = String(params.loadout ?? '').trim()
  if (loadoutRaw) {
    loadout = []
    for (const token of loadoutRaw.split(',')) {
      const entry = token.trim()
      if (!entry) continue
      const parts = entry.split(':').map((part) => part.trim())
      const id = parts[0] ?? ''
      if (!id) throw new OfflineUnavailableError(`Invalid loadout entry "${entry}".`, 'INVALID_LOADOUT')
      const selection: RivenLoadoutSelection = { id }
      if (parts[1] !== undefined && parts[1] !== '') {
        const parsedRank = Number(parts[1])
        if (!Number.isSafeInteger(parsedRank) || parsedRank < 0) {
          throw new OfflineUnavailableError(`Invalid loadout rank in "${entry}".`, 'INVALID_LOADOUT')
        }
        selection.rank = parsedRank
      }
      if (parts[2] !== undefined && parts[2] !== '') {
        const parsedStacks = Number(parts[2])
        if (!Number.isSafeInteger(parsedStacks) || parsedStacks < 0) {
          throw new OfflineUnavailableError(`Invalid loadout stacks in "${entry}".`, 'INVALID_LOADOUT')
        }
        selection.stacks = parsedStacks
      }
      loadout.push(selection)
    }
    if (loadout.length === 0) loadout = undefined
  }

  let customBuffs: RivenCustomBuffs | undefined
  const buffsRaw = String(params.buffs ?? '').trim()
  if (buffsRaw) {
    customBuffs = {}
    for (const token of buffsRaw.split(',')) {
      const entry = token.trim()
      if (!entry) continue
      const separator = entry.indexOf(':')
      if (separator <= 0) {
        throw new OfflineUnavailableError(`Invalid custom buff "${entry}".`, 'INVALID_VALUE')
      }
      const key = entry.slice(0, separator).trim() as keyof RivenCustomBuffs
      const numeric = Number(entry.slice(separator + 1))
      if (!RIVEN_CUSTOM_KEYS.has(key) || !Number.isFinite(numeric)) {
        throw new OfflineUnavailableError(`Invalid custom buff "${entry}".`, 'INVALID_VALUE')
      }
      customBuffs[key] = numeric
    }
    if (Object.keys(customBuffs).length === 0) customBuffs = undefined
  }

  let faction: RivenFactionKey | null = null
  const factionRaw = String(params.faction ?? '').trim()
  if (factionRaw) {
    if (!RIVEN_FACTION_KEYS.has(factionRaw as RivenFactionKey)) {
      throw new OfflineUnavailableError(`Unsupported faction "${factionRaw}".`, 'INVALID_VALUE')
    }
    faction = factionRaw as RivenFactionKey
  }

  let curseScoring: RivenCurseScoring | undefined
  const curseRaw = String(params.curse ?? '').trim()
  if (curseRaw) {
    if (curseRaw !== 'mild' && curseRaw !== 'size') {
      throw new OfflineUnavailableError(`Unsupported curse scoring "${curseRaw}".`, 'INVALID_VALUE')
    }
    curseScoring = curseRaw
  }

  return {
    weapon: String(params.weapon ?? '').trim(),
    shape: String(params.shape ?? '').trim() as RivenShapeKey,
    rank,
    pos: positiveIds,
    neg: negativeId,
    values,
    loadout,
    customBuffs,
    faction,
    curseScoring,
  }
}

function buildRivenRange(pack: any, params: Record<string, any>) {
  const request = buildRivenRequest(pack, params)
  const options = pack.options
  let config
  try {
    config = resolveRivenConfig(pack.raw as RivenData, {
      weapon: request.weapon,
      shape: request.shape,
      rank: request.rank,
      pos: request.pos,
      neg: request.neg,
    })
  } catch (error) {
    mapRivenEngineError(error)
  }
  const weaponDto = options.weapons.find((entry: any) => entry.id === config.weapon.id)
  if (!weaponDto) {
    throw new OfflineUnavailableError('Unknown riven weapon', 'WEAPON_NOT_FOUND')
  }
  const cls = config.weapon.rivenClass
  const toRange = (info: ReturnType<typeof rangeValue>) => ({
    from: info.from,
    to: info.to,
    fromText: info.fromText,
    toText: info.toText,
  })
  const toStatRange = (stat: any, sign: '+' | '-') => ({
    statId: stat.id,
    sign,
    range: toRange(
      rangeValue(stat, cls, config.shape, sign, config.rank, pack.raw.disposition),
    ),
    quirks: quirks(stat, cls, config.weapon.isBow),
    eligibility: eligibilityOf(stat.id, config.weapon.ips),
  })
  let tableRows: ReturnType<typeof buildRivenTable>
  try {
    tableRows = buildRivenTable(pack.raw as RivenData, config.weapon.id, config.shape.key, config.rank)
  } catch (error) {
    mapRivenEngineError(error)
  }
  const lang = String(params.lang ?? 'zh-CN')
  return {
    meta: withMeta(options.meta, { lang }),
    weapon: weaponDto,
    shape: config.shape,
    rank: config.rank,
    positives: config.positives.map((stat: any) => toStatRange(stat, '+')),
    negative: config.negative ? toStatRange(config.negative, '-') : null,
    table: tableRows.map((row) => ({
      statId: row.statId,
      positive: row.positive ? toRange(row.positive) : null,
      negative: row.negative ? toRange(row.negative) : null,
      eligibility: row.eligibility,
    })),
  }
}

function buildRivenAnalyze(pack: any, params: Record<string, any>) {
  const request = buildRivenRequest(pack, params)
  let result: RivenAnalyzeResult
  try {
    result = analyzeRiven(pack.raw as RivenData, request)
  } catch (error) {
    mapRivenEngineError(error)
  }
  const options = pack.options
  const weaponDto = options.weapons.find((entry: any) => entry.id === result.weaponId)
  if (!weaponDto) {
    throw new OfflineUnavailableError('Unknown riven weapon', 'WEAPON_NOT_FOUND')
  }
  const statsById = new Map<string, any>(options.stats.map((stat: any) => [stat.id, stat]))
  const nameFor = (statId: string) => {
    const stat = statsById.get(statId)
    if (!stat) return statId
    if (result.rivenClass === 'melee' && stat.meleeName) return stat.meleeName
    return stat.name
  }
  const localize = (stat: RivenAnalyzeResult['positives'][number]) => ({
    ...stat,
    name: nameFor(stat.statId),
  })
  const lang = String(params.lang ?? 'zh-CN')
  return {
    meta: withMeta(options.meta, { lang }),
    weapon: weaponDto,
    shape: result.shape,
    rank: result.rank,
    positives: result.positives.map(localize),
    negative: result.negative ? localize(result.negative) : null,
    quality: result.quality,
    metrics: result.metrics,
    effective: result.effective,
    loadoutApplied: result.loadoutApplied,
    notModeledStats: result.notModeledStats,
    warnings: result.warnings,
  }
}

function normalizeHex(input: string): { hex: string; rgb: { r: number; g: number; b: number } } | null {
  const raw = input.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(raw)) return null
  const expanded = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  const value = expanded.toUpperCase()
  return {
    hex: `#${value}`,
    rgb: {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16),
    },
  }
}
function colorToLab(rgb: { r: number; g: number; b: number }) {
  const linear = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const r = linear(rgb.r)
  const g = linear(rgb.g)
  const b = linear(rgb.b)
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883
  const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}
function deltaE(a: { l: number; a: number; b: number }, b: { l: number; a: number; b: number }) {
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b)
}

function planFromTargets(pack: any, targetsParam: string) {
  const materials = new Map<string, any>()
  const warnings = new Map<string, any>()
  let credits = 0
  let buildTime = 0
  let parallelBuildTime = 0
  for (const entry of targetsParam.split(',').filter(Boolean)) {
    const [targetId, qtyRaw] = entry.split(':')
    const quantity = Math.min(999, Math.max(1, Number(qtyRaw) || 1))
    const detail = pack.targetDetails[targetId ?? '']
    if (!detail) throw new OfflineUnavailableError('Target not found', 'TARGET_NOT_FOUND')
    const plan = detail.plan
    credits += plan.credits * quantity
    buildTime += plan.buildTime * quantity
    parallelBuildTime += plan.parallelBuildTime * quantity
    for (const material of plan.materials) {
      const existing = materials.get(material.uniqueName)
      if (existing) existing.count += material.count * quantity
      else materials.set(material.uniqueName, { ...material, count: material.count * quantity })
    }
    for (const warning of plan.warnings) {
      const key = `${warning.code}|${warning.uniqueName}`
      const existing = warnings.get(key)
      if (existing) existing.count += warning.count * quantity
      else warnings.set(key, { ...warning, count: warning.count * quantity })
    }
  }
  return {
    credits,
    buildTime,
    parallelBuildTime,
    materials: [...materials.values()],
    warnings: [...warnings.values()],
  }
}

async function requirePack(packId: string, lang: string): Promise<any> {
  const pack = await getCachedPack<any>(packId, 'global', lang)
  if (!pack) throw new OfflineUnavailableError('Offline pack is not cached.')
  return pack
}

const GAMEDATA_PACK_IDS = ['components', 'cosmetics', 'currencies', 'consumables', 'railjack'] as const

function gamedataFilter(params: Record<string, any>, key: string): string | null {
  const value = params[key]
  return value && value !== 'all' ? String(value) : null
}

function gamedataMatchesQuery(item: any, query: string): boolean {
  if (!query) return true
  return [item.id, item.uniqueName, item.key, item.nameEn, item.nameZh, item.nameCn].some(
    (value) => typeof value === 'string' && value.toLowerCase().includes(query),
  )
}

export async function handlePublicLocalRequest(request: LocalRequest): Promise<unknown | null> {
  const { method, path, params } = request
  if (method.toUpperCase() !== 'GET') return null
  const lang = String(params.lang ?? 'zh-CN')
  const realm = String(params.realm ?? 'global')

  if (path === '/api/v1/worldstate') {
    const snapshot = await getLiveSnapshot<any>('worldstate', realm, lang)
    if (!snapshot) throw new OfflineUnavailableError('No offline worldstate snapshot.')
    return snapshot
  }
  if (path === '/api/v1/fissures') {
    const snapshot = await getLiveSnapshot<any>('fissures', realm, lang)
    if (!snapshot) throw new OfflineUnavailableError('No offline fissures snapshot.')
    return snapshot
  }

  if (path === '/api/v1/gamedata/overview') {
    for (const packId of GAMEDATA_PACK_IDS) {
      const pack = await getCachedPack<any>(packId, 'global', lang)
      if (pack?.overview) {
        return {
          meta: withMeta(pack.meta),
          counts: pack.overview.counts,
          modules: pack.overview.modules,
        }
      }
    }
    throw new OfflineUnavailableError('No offline gamedata pack is cached.')
  }

  const gamedataPackByPath: Record<string, (typeof GAMEDATA_PACK_IDS)[number]> = {
    '/api/v1/components': 'components',
    '/api/v1/cosmetics': 'cosmetics',
    '/api/v1/currencies': 'currencies',
    '/api/v1/consumables': 'consumables',
    '/api/v1/railjack': 'railjack',
  }
  const gamedataPackId = gamedataPackByPath[path]
  if (gamedataPackId) {
    const pack = await requirePack(gamedataPackId, lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const kind = gamedataFilter(params, 'kind')
    const parentId = gamedataFilter(params, 'parentId')
    const variant = gamedataFilter(params, 'variant')
    const house = gamedataFilter(params, 'house')
    const category = gamedataFilter(params, 'category')
    const mark = gamedataFilter(params, 'mark')
    const key = gamedataFilter(params, 'key')
    const items = pack.items.filter((item: any) => {
      if (gamedataPackId === 'components') {
        if (kind && item.kind !== kind) return false
        if (parentId && item.parent?.id !== parentId) return false
        if (variant && item.variant !== variant) return false
      } else if (gamedataPackId === 'cosmetics' || gamedataPackId === 'consumables') {
        if (kind && item.kind !== kind) return false
      } else if (gamedataPackId === 'currencies') {
        if (key && item.key !== key) return false
      } else if (gamedataPackId === 'railjack') {
        if (house && item.house !== house) return false
        if (category && item.category !== category) return false
        if (mark && item.mark !== mark) return false
      }
      return gamedataMatchesQuery(item, q)
    })
    const paged = paginate(items, params.page, 48)
    let filters: Record<string, string | null>
    let facets: any[] | undefined
    if (gamedataPackId === 'components') {
      filters = { q: q || null, kind, parentId, variant }
      facets = ['aspect', 'part', 'blueprint'].map((facetKey) => ({
        key: facetKey,
        name: facetKey,
        count: items.filter((item: any) => item.kind === facetKey).length,
      }))
    } else if (gamedataPackId === 'cosmetics') {
      filters = { q: q || null, kind }
      facets = pack.facets ?? []
    } else if (gamedataPackId === 'currencies') {
      filters = { q: q || null, key }
    } else if (gamedataPackId === 'consumables') {
      filters = { q: q || null, kind }
    } else {
      filters = { q: q || null, house, category, mark }
    }
    return {
      meta: withMeta(pack.meta),
      filters,
      ...(facets ? { facets } : {}),
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const gamedataDetail = /^\/api\/v1\/(components|cosmetics|currencies|consumables|railjack)\/([^/]+)$/.exec(
    path,
  )
  if (gamedataDetail) {
    const pack = await requirePack(gamedataDetail[1]!, lang)
    const item = pack.details?.[decodeURIComponent(gamedataDetail[2]!)]
    if (!item) throw new OfflineUnavailableError('Entry not found', 'GAMEDATA_NOT_FOUND')
    return { meta: withMeta(pack.meta), item }
  }

  if (path === '/api/v1/relics') {
    const pack = await requirePack('relics', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const era = params.era ? String(params.era) : null
    const vaulted = String(params.vaulted ?? 'all')
    const items = pack.items.filter((item: any) => {
      if (era && item.era !== era) return false
      if (vaulted === 'vaulted' && !item.vaulted) return false
      if (vaulted === 'unvaulted' && item.vaulted) return false
      if (!q) return true
      return (
        textMatch(item.name, q) ||
        textMatch(item.eraName, q) ||
        item.rewards?.some((reward: any) => textMatch(reward.name, q))
      )
    })
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, era, vaulted },
      total: items.length,
      unvaultedCount: items.filter((item: any) => !item.vaulted).length,
      items,
    }
  }
  const relicDetail = /^\/api\/v1\/relics\/([^/]+)$/.exec(path)
  if (relicDetail) {
    const pack = await requirePack('relics', lang)
    const relic = pack.details[decodeURIComponent(relicDetail[1]!)]
    if (!relic) throw new OfflineUnavailableError('Relic not found', 'RELIC_NOT_FOUND')
    return { meta: withMeta(pack.meta), relic }
  }

  if (path === '/api/v1/library/glyphs') {
    const pack = await requirePack('library', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const group = params.group ? String(params.group) : null
    const filtered = pack.glyphs.filter((item: any) => {
      if (group && item.group !== group) return false
      if (!q) return true
      return textMatch(item.name, q) || textMatch(item.nameEn ?? '', q) || textMatch(item.uniqueName ?? '', q)
    })
    const paged = paginate(filtered, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, group },
      groups: pack.glyphGroups,
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const glyphDetail = /^\/api\/v1\/library\/glyphs\/([^/]+)$/.exec(path)
  if (glyphDetail) {
    const pack = await requirePack('library', lang)
    const glyph = pack.glyphDetails[decodeURIComponent(glyphDetail[1]!)]
    if (!glyph) throw new OfflineUnavailableError('Glyph not found', 'ENTRY_NOT_FOUND')
    return { meta: withMeta(pack.meta), glyph }
  }
  if (path === '/api/v1/library/palettes') {
    const pack = await requirePack('library', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const items = pack.palettes.filter(
      (palette: any) =>
        !q ||
        textMatch(palette.name, q) ||
        textMatch(palette.nameEn ?? '', q) ||
        textMatch(palette.description ?? '', q),
    )
    return { meta: withMeta(pack.meta), total: items.length, items }
  }
  if (path === '/api/v1/library/palettes/match') {
    const pack = await requirePack('library', lang)
    const normalized = normalizeHex(String(params.color ?? ''))
    if (!normalized) throw new OfflineUnavailableError('Invalid color', 'INVALID_COLOR')
    const limit = Math.min(30, Math.max(1, Number(params.limit) || 12))
    const queryLab = colorToLab(normalized.rgb)
    const swatches: any[] = []
    for (const palette of pack.palettes) {
      const detail = pack.paletteDetails[palette.id]
      for (const color of detail?.colors ?? []) {
        const parsed = normalizeHex(color.hex)
        if (!parsed) continue
        swatches.push({
          paletteId: palette.id,
          paletteName: palette.name,
          paletteNameEn: palette.nameEn ?? palette.name,
          code: color.code,
          hex: parsed.hex,
          distance: Math.round(deltaE(queryLab, colorToLab(parsed.rgb)) * 100) / 100,
        })
      }
    }
    const matches = swatches
      .sort(
        (a, b) =>
          a.distance - b.distance ||
          a.paletteNameEn.localeCompare(b.paletteNameEn) ||
          a.code.localeCompare(b.code),
      )
      .slice(0, limit)
    return {
      meta: withMeta(pack.meta),
      query: {
        hex: normalized.hex,
        rgb: normalized.rgb,
        lab: {
          l: Math.round(queryLab.l * 100) / 100,
          a: Math.round(queryLab.a * 100) / 100,
          b: Math.round(queryLab.b * 100) / 100,
        },
      },
      matches,
    }
  }
  const paletteDetail = /^\/api\/v1\/library\/palettes\/([^/]+)$/.exec(path)
  if (paletteDetail) {
    const pack = await requirePack('library', lang)
    const palette = pack.paletteDetails[decodeURIComponent(paletteDetail[1]!)]
    if (!palette) throw new OfflineUnavailableError('Palette not found', 'ENTRY_NOT_FOUND')
    return { meta: withMeta(pack.meta), palette }
  }
  if (path === '/api/v1/library/titles') {
    const pack = await requirePack('library', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const tag = params.tag ? String(params.tag) : null
    const affix = params.affix ? String(params.affix) : null
    const filtered = pack.titles.filter((item: any) => {
      if (tag && !item.tags?.includes(tag)) return false
      if (affix && item.affix !== affix) return false
      if (!q) return true
      return (
        textMatch(item.name, q) ||
        textMatch(item.nameEn ?? '', q) ||
        textMatch(item.title ?? '', q) ||
        textMatch(item.uniqueName ?? '', q)
      )
    })
    const paged = paginate(filtered, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, tag, affix },
      facets: pack.titleFacets,
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const titleDetail = /^\/api\/v1\/library\/titles\/([^/]+)$/.exec(path)
  if (titleDetail) {
    const pack = await requirePack('library', lang)
    const title = pack.titleDetails[decodeURIComponent(titleDetail[1]!)]
    if (!title) throw new OfflineUnavailableError('Title not found', 'ENTRY_NOT_FOUND')
    return { meta: withMeta(pack.meta), title }
  }

  if (path === '/api/v1/codex/categories') {
    const pack = await requirePack('codex', lang)
    return {
      meta: withMeta(pack.meta),
      total: pack.categories.reduce((sum: number, entry: any) => sum + entry.count, 0),
      categories: pack.categories,
    }
  }
  if (path === '/api/v1/codex/entries') {
    const pack = await requirePack('codex', lang)
    const category = String(params.category ?? 'enemies')
    const q = String(params.q ?? '').trim().toLowerCase()
    const faction = params.faction ? String(params.faction) : null
    const group = params.group ? String(params.group) : null
    const all: any[] = pack.entries[category] ?? []
    const qMatched = all.filter(
      (item) =>
        !q ||
        textMatch(item.name, q) ||
        textMatch(item.nameEn, q) ||
        textMatch(item.variant, q) ||
        textMatch(item.groupName, q),
    )
    const factions = uniqueOptions(
      qMatched
        .filter((item) => item.factionKey)
        .map((item) => [item.factionKey, item.factionName ?? item.factionKey]),
    )
    const groups = uniqueOptions(
      qMatched.map((item) => [item.group, item.groupName ?? item.group]),
    )
    const matched = qMatched.filter((item) => {
      if (faction && item.factionKey !== faction) return false
      if (group && item.group !== group) return false
      return true
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { category, q: q || null, faction, group },
      categories: pack.categories,
      facets: { factions, groups: groups.length > 1 ? groups : [] },
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const codexDetail = /^\/api\/v1\/codex\/entries\/([^/]+)$/.exec(path)
  if (codexDetail) {
    const pack = await requirePack('codex', lang)
    const entry = pack.details[decodeURIComponent(codexDetail[1]!)]
    if (!entry) throw new OfflineUnavailableError('Codex entry not found', 'ENTRY_NOT_FOUND')
    return { meta: withMeta(pack.meta), entry }
  }

  if (path === '/api/v1/items') {
    const pack = await requirePack('catalog', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const category = params.category ? String(params.category) : null
    const matched = pack.items.filter((item: any) => {
      if (category && item.categoryKey !== category) return false
      if (!q) return true
      return textMatch(item.name, q) || textMatch(item.uniqueName ?? '', q) || textMatch(item.typeName, q)
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, category },
      categories: uniqueOptions(
        pack.items.map((item: any) => [item.categoryKey, item.categoryName]),
      ),
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const itemDetail = /^\/api\/v1\/items\/([^/]+)$/.exec(path)
  if (itemDetail) {
    const pack = await requirePack('catalog', lang)
    const item = pack.itemDetails[decodeURIComponent(itemDetail[1]!)]
    if (!item) throw new OfflineUnavailableError('Item not found', 'ITEM_NOT_FOUND')
    return { meta: withMeta(pack.meta), item }
  }
  if (path === '/api/v1/mods') {
    const pack = await requirePack('catalog', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const type = params.type ? String(params.type) : null
    const polarity = params.polarity ? String(params.polarity) : null
    const rarity = params.rarity ? String(params.rarity) : null
    const matched = pack.mods.filter((mod: any) => {
      if (type && mod.type !== type) return false
      if (polarity && mod.polarity !== polarity) return false
      if (rarity && mod.rarityKey !== rarity) return false
      if (!q) return true
      return textMatch(mod.name, q) || textMatch(mod.nameEn ?? '', q) || textMatch(mod.typeName, q)
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, type, polarity, rarity },
      facets: {
        types: uniqueOptions(pack.mods.map((mod: any) => [mod.type, mod.typeName])),
        polarities: uniqueOptions(
          pack.mods.filter((mod: any) => mod.polarity).map((mod: any) => [mod.polarity, mod.polarityName ?? mod.polarity]),
        ),
        rarities: uniqueOptions(
          pack.mods.filter((mod: any) => mod.rarityKey).map((mod: any) => [mod.rarityKey, mod.rarity ?? mod.rarityKey]),
        ),
      },
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const modDetail = /^\/api\/v1\/mods\/([^/]+)$/.exec(path)
  if (modDetail) {
    const pack = await requirePack('catalog', lang)
    const mod = pack.modDetails[decodeURIComponent(modDetail[1]!)]
    if (!mod) throw new OfflineUnavailableError('Mod not found', 'MOD_NOT_FOUND')
    return { meta: withMeta(pack.meta), mod }
  }
  if (path === '/api/v1/resources') {
    const pack = await requirePack('catalog', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const type = params.type ? String(params.type) : null
    const matched = pack.resources.filter((resource: any) => {
      if (type && resource.type !== type) return false
      if (!q) return true
      return (
        textMatch(resource.name, q) ||
        textMatch(resource.nameEn, q) ||
        textMatch(resource.nameZh, q) ||
        textMatch(resource.uniqueName, q)
      )
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, type },
      types: uniqueOptions(pack.resources.map((resource: any) => [resource.type, resource.typeName])),
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      items: paged.slice,
    }
  }
  const resourceDetail = /^\/api\/v1\/resources\/([^/]+)$/.exec(path)
  if (resourceDetail) {
    const pack = await requirePack('catalog', lang)
    const resource = pack.resourceDetails[decodeURIComponent(resourceDetail[1]!)]
    if (!resource) throw new OfflineUnavailableError('Resource not found', 'RESOURCE_NOT_FOUND')
    return { meta: withMeta(pack.meta), resource }
  }
  if (path === '/api/v1/items-resources') {
    const pack = await requirePack('catalog', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const kind = params.kind ? String(params.kind) : null
    const category = params.category ? String(params.category) : null
    const matched = pack.itemsResources.filter((entry: any) => {
      if (kind && entry.kind !== kind) return false
      if (category && entry.categoryKey !== category) return false
      if (!q) return true
      return (
        textMatch(entry.name, q) ||
        textMatch(entry.nameEn, q) ||
        textMatch(entry.typeName, q) ||
        textMatch(entry.categoryName, q)
      )
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: {
        q: q || null,
        kind,
        category,
        group: null,
        subtype: null,
        variant: null,
        maxMastery: null,
      },
      facets: {
        kinds: uniqueOptions(
          pack.itemsResources.map((entry: any) => [
            entry.kind,
            entry.kind === 'item' ? (lang === 'en' ? 'Items' : '物品') : lang === 'en' ? 'Resources' : '资源',
          ]),
        ),
        items: uniqueOptions(
          pack.itemsResources
            .filter((entry: any) => entry.kind === 'item')
            .map((entry: any) => [entry.categoryKey, entry.categoryName]),
        ),
        resources: uniqueOptions(
          pack.itemsResources
            .filter((entry: any) => entry.kind === 'resource')
            .map((entry: any) => [entry.type, entry.typeName]),
        ),
        subtypes: [],
        variants: [],
      },
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      entries: paged.slice,
    }
  }
  if (path === '/api/v1/drops') {
    const pack = await requirePack('catalog', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const kind = params.kind ? String(params.kind) : null
    const groups = pack.drops.groups
      .map((group: any) => {
        const drops = group.drops.filter((row: any) => {
          if (kind === 'mod' && row.entity?.kind !== 'mod') return false
          if (kind === 'item-resource' && row.entity?.kind === 'mod') return false
          if (!q) return true
          return (
            textMatch(row.item, q) ||
            textMatch(row.itemNameEn, q) ||
            textMatch(group.place, q)
          )
        })
        return { ...group, drops, dropCount: drops.length }
      })
      .filter((group: any) => (!q && !kind ? true : group.drops.length > 0))
    const paged = paginate(groups, params.page, 12)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, kind },
      page: paged.page,
      totalPages: paged.totalPages,
      totalGroups: paged.total,
      totalRows: groups.reduce((sum: number, group: any) => sum + group.drops.length, 0),
      groups: paged.slice,
    }
  }

  if (path === '/api/v1/crafting/targets') {
    const pack = await requirePack('crafting', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const category = params.category ? String(params.category) : null
    const matched = pack.targets.filter((target: any) => {
      if (category && target.categoryKey !== category) return false
      if (!q) return true
      return (
        textMatch(target.name, q) ||
        textMatch(target.nameEn, q) ||
        textMatch(target.nameZh, q) ||
        textMatch(target.typeName, q)
      )
    })
    const paged = paginate(matched, params.page, 48)
    return {
      meta: withMeta(pack.meta),
      filters: { q: q || null, category },
      categories: pack.categories,
      total: paged.total,
      page: paged.page,
      totalPages: paged.totalPages,
      pageSize: 48,
      targets: paged.slice,
    }
  }
  const craftingTargetDetail = /^\/api\/v1\/crafting\/targets\/([^/]+)$/.exec(path)
  if (craftingTargetDetail) {
    const pack = await requirePack('crafting', lang)
    const detail = pack.targetDetails[decodeURIComponent(craftingTargetDetail[1]!)]
    if (!detail) throw new OfflineUnavailableError('Crafting target not found', 'TARGET_NOT_FOUND')
    return detail
  }
  if (path === '/api/v1/crafting/plan') {
    const pack = await requirePack('crafting', lang)
    return {
      plan: planFromTargets(pack, String(params.targets ?? '')),
      serverTime: new Date().toISOString(),
    }
  }

  if (path === '/api/v1/riven/options') {
    const pack = await requirePack('riven', lang)
    return pack.options
  }
  if (path === '/api/v1/riven/range') {
    const pack = await requirePack('riven', lang)
    return buildRivenRange(pack, params)
  }
  if (path === '/api/v1/riven/analyze') {
    const pack = await requirePack('riven', lang)
    return buildRivenAnalyze(pack, params)
  }

  return null
}
