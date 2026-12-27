import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  GLYPH_SUPPLEMENTAL_URL,
  LIBRARY_OVERRIDES_DIR,
  PALETTE_URL,
  PALETTE_VERSION,
  RAW_EXPORT_BASE,
  RAW_EXPORT_VERSION,
  WFCD_ITEMS_BASE,
  WFCD_ITEMS_VERSION,
  WFCD_IMAGE_BASE,
} from '../config.js'
import {
  glyphSupplementalCachePath,
  paletteSourceCachePath,
} from '../fetch.js'
import {
  loadRawExport,
  loadWfcdItem,
} from '../sources/load.js'
import type {
  CatalogSnapshot,
  LibraryGlyphEntry,
  LibraryGlyphSource,
  LibraryGlyphsSnapshot,
  LibraryPalette,
  LibraryPalettesSnapshot,
  LibraryTitleAffix,
  LibraryTitleEntry,
  LibraryTitlePrice,
  LibraryTitleTag,
  LibraryTitlesSnapshot,
  SourceRef,
} from '../types.js'
import { hashId } from '../util/hash.js'
import { cleanText } from '../util/text.js'
import { readJsonFile } from '../util/fs.js'

type AnyRecord = Record<string, any>

const GLYPH_GROUPS = [
  { key: 'warframes', en: 'Warframes', zh: '战甲' },
  { key: 'primes', en: 'Prime', zh: 'Prime' },
  { key: 'fan-channel', en: 'Creator Glyphs', zh: '创作者频道' },
  { key: 'seasonal', en: 'Seasonal', zh: '节日活动' },
  { key: 'factions', en: 'Factions', zh: '派系' },
  { key: 'events', en: 'Events', zh: '活动' },
  { key: 'minigames', en: 'Minigames', zh: '小游戏' },
  { key: 'scarlet-spear', en: 'Scarlet Spear', zh: '猩红之矛' },
  { key: 'conservation', en: 'Conservation', zh: '保育' },
  { key: 'other', en: 'Other', zh: '其他' },
]

const GLYPH_GROUP_PATHS: Record<string, string> = {
  FanChannel: 'fan-channel',
  Warframes: 'warframes',
  Primes: 'primes',
  Seasonal: 'seasonal',
  Factions: 'factions',
  Events: 'events',
  Minigames: 'minigames',
  ScarletSpear: 'scarlet-spear',
  Conservation: 'conservation',
}

const PALETTE_KEY_MAP: Record<string, string> = {
  'Deca Heirloom': 'Heirloom/ColourPickerHeirloomName',
  Gamma: 'Items/ColourPickerGammaName',
  Agony: 'Cosmetics/ColorPickerKuvaLichElectric',
  Beach: 'Cosmetics/ColourPickerBeachName',
  'Classic Saturated': 'Items/ColourPickerBName',
  Classic: 'Items/ColourPickerAName',
  Conquest: 'Cosmetics/ColorPickerKuvaLichMag',
  Corpus: 'Items/ColourPickerCorpusAName',
  Darkness: 'Cosmetics/ColorPickerKuvaLichTrickster',
  Daybreak: 'Items/DaybreakColorPickerName',
  Discord: 'Cosmetics/ColourPickerDiscordAName',
  Dojo: 'Items/ColourPickerDojoName',
  Easter: 'Items/ColourPickerEasAName',
  Eminence: 'Cosmetics/ColourPickerTwitchBName',
  Eximus: 'Items/ColourPickerEximusName',
  Fear: 'Cosmetics/ColorPickerKuvaLichIce',
  Fire: 'Items/ColourPickerFireAName',
  Grineer: 'Items/ColourPickerGrineerAName',
  "Hallow's Eve": 'Cosmetics/ColourPickerHalloweenBName',
  Halloween: 'Items/ColourPickerHalloweenName',
  Hatred: 'Cosmetics/ColorPickerKuvaLichFire',
  Ice: 'Items/ColourPickerIceAName',
  Infested: 'Items/ColourPickerInfestedAName',
  "Ki'Teer": 'Items/ColourPickerKiteerName',
  Lotus: 'Items/ColourPickerLotusName',
  Matisse: 'Cosmetics/ColourPickerTMobileAName',
  Narmer: 'Cosmetics/ColourPickerNarmerName',
  Orokin: 'Items/ColourPickerOrokinName',
  Rollers: 'Cosmetics/ColourPickerRollersName',
  Rot: 'Cosmetics/ColorPickerKuvaLichPoison',
  Shamrock: 'Items/ShamrockColourPickerName',
  'Smoke Colors': 'Items/ColourPickerNinjaName',
  Storm: 'Items/ColourPickerCName',
  'Tenno II': 'Cosmetics/ColourPickerDefaultsBName',
  Tenno: 'Items/ColourPickerDefaultsName',
  Transmission: 'Cosmetics/ColourPickerTransmissionAName',
  Twilight: 'Items/TwilightColorPickerName',
  Undying: 'Cosmetics/ColorPickerKuvaLichBase',
  Valentine: 'Items/ColourPickerValAName',
  Cherub: 'Cosmetics/ColourPickerValBName',
  Bastille: 'Items/ColourPickerBastilleName',
  'Red White Blue': 'Items/ColourPickerRWBName',
  Spektaka: 'Cosmetics/ColourPickerPrimeDayAName',
  Twitch: 'Cosmetics/ColourPickerTwitchName',
  'Colors of Pride': 'Cosmetics/ColourPickerPrideName',
  'Pride Celebration': 'Cosmetics/ColourPickerPrideBName',
  Potentia: 'Cosmetics/ColourPickerTwitchCName',
  'Void Trader': 'Cosmetics/ColourPickerKiteerTwoName',
  Sanctum: 'Cosmetics/ColourPickerKalymosName',
  'Tenno III': 'Cosmetics/ColourPickerDefaultsCName',
  Cavia: 'Cosmetics/ColourPickerCaviaName',
  'Dex Color Picker': 'Cosmetics/ColourPickerAnniversaryElevenName',
  'Light & Shadow': 'Cosmetics/ColourPickerJadeStalkerName',
  PSIV: 'Items/PSIVColorPickerName',
  'Prime Finish': 'Cosmetics/PrimeWarframesColourPickerAName',
  'Prime Lacquer': 'Cosmetics/PrimeWarframesColourPickerBName',
  'Ember Heirloom': 'Heirloom/ColourPickerEmberHeirloomName',
  'Rhino Heirloom': 'Heirloom/ColourPickerRhinoHeirloomName',
  'Valkyr Heirloom': 'Heirloom/ColourPickerValkyrHeirloomName',
  Marshlands: 'Cosmetics/ColourPickerMarshlandsName',
  'Vauban Heirloom': 'Heirloom/ColourPickerVaubanHeirloomName',
  Jade: 'Items/JadeColorPickerName',
  'Orion Color Palette': 'Cosmetics/ColourPickerOrionName',
  'Sirius Color Palette': 'Cosmetics/ColourPickerSiriusName',
  Opal: 'Cosmetics/ColourPickerSwitchAName',
  Accessibility: 'Cosmetics/ColourPickerAccessibilityName',
  'Mesa Heirloom': 'Heirloom/ColourPickerMesaHeirloomName',
}

const TAG_LABELS: Record<string, { en: string; zh: string }> = {
  Nightwave: { en: 'Nightwave', zh: '午夜电波' },
  Roathe: { en: 'Roathe', zh: '罗瑟' },
  Miscellaneous: { en: 'Miscellaneous', zh: '综合' },
  Hunhow: { en: 'Hunhow', zh: 'Hunhow' },
  Insign: { en: 'Insign', zh: 'Insign' },
  'Open World': { en: 'Open World', zh: '开放世界' },
  Syndicate: { en: 'Syndicate', zh: '集团' },
  Founder: { en: 'Founder', zh: '创始人' },
  Prime: { en: 'Prime', zh: 'Prime' },
  Quest: { en: 'Quest', zh: '系列任务' },
  KIM: { en: 'KIM', zh: '即时通' },
  Adversary: { en: 'Adversary', zh: '宿敌' },
  'Technocyte Coda': { en: 'Technocyte Coda', zh: 'Technocyte Coda' },
  Descendia: { en: 'Descendia', zh: 'Descendia' },
  Archimedea: { en: 'Archimedea', zh: '科研' },
  'Boss Fight': { en: 'Boss Fight', zh: '首领战' },
  Staff: { en: 'Staff', zh: '官方人员' },
  "Follie's Hunt": { en: "Follie's Hunt", zh: "Follie's Hunt" },
  Perita: { en: 'Perita', zh: 'Perita' },
  Kuva: { en: 'Kuva', zh: '赤毒' },
  'Tektolyst Artifact': { en: 'Tektolyst Artifact', zh: 'Tektolyst Artifact' },
  Mastery: { en: 'Mastery', zh: '段位' },
  Tenet: { en: 'Tenet', zh: '信条' },
  Focus: { en: 'Focus', zh: '专精' },
  Event: { en: 'Event', zh: '活动' },
  'Dog Days': { en: 'Dog Days', zh: 'Dog Days' },
  Melica: { en: 'Melica', zh: 'Melica' },
  Trials: { en: 'Trials', zh: 'Trials' },
}

const CN_FACTION_TERMS: Record<string, string> = {
  Grineer: '克隆尼',
  Corpus: '科普斯',
  Infested: '疫变体',
  Orokin: '奥罗金',
  Narmer: '合一众',
  Sentient: '灵煞',
}

const PALETTE_CN_NAME_OVERRIDES: Record<string, string> = {
  Grineer: '克隆尼',
  Corpus: '科普斯',
  Infested: '疫变体',
  'Ember Heirloom': '永恒烈焰 传家宝',
  'Mesa Heirloom': '圣枪弥撒 传家宝',
  'Rhino Heirloom': '狂野犀牛 传家宝',
  'Valkyr Heirloom': '瓦尔基里 传家宝',
  'Vauban Heirloom': '工程统帅 传家宝',
}

const TITLE_ZH_MANUAL: Record<string, string> = {
  RustgardenTitle: '阿姆-奥林',
  TennoGenTitle: '由 Tenno 为 Tenno 创作',
  NezhaTitle: '希望号角',
  HaulersTitle: '打卡了',
  DetectiveModeAllTitle: '神探',
  DetectiveModeJunkyardTitle: '侦探',
  DetectiveModeDocksTitle: '明察秋毫',
  CompleteTauQuestTitle: '嘿，小鬼',
  CleavingGlaiveRank5Title: '血染黄沙',
  CompleteJeldrinZoffFornaxAssassinateTitle: '这座小镇容不下',
  CompletePeritaThumperAssassinateTitle: '泥潭恶魔',
  FornaxRank5Title: '头版新闻',
  Help100RacketTitle: '慈善家',
  HunraEnforcersKillerTitle: 'Hunra 头号通缉犯',
  KalymosTitle: 'Kalymos 的挚友',
  MayhemMillionDamageTitle: 'Hunra 的眼中钉',
  RomanceLaryndeTitle: '登顶时刻',
  TheHexCompleteTitle: '马蒂 <NAME> 跳蚤',
  LoungeTitle: '拉琳德的前排贵宾',
  GlaiveBugsTitle: '佩里塔昆虫学家',
  DetectiveModeCasinoTitle: 'Tau 警官',
  BryskoTitle: '熔城的最后一个战甲',
  KullervoPrimeTitle: '七宗罪',
  AllLegacyTrialsTitle: '千锤百炼',
}

const TITLE_NAME_ZH_MANUAL: Record<string, string> = {
  TheHexCompleteTitle: '马蒂·跳蚤',
}

const CURRENCY_SPECIAL: Record<string, { en: string; zh: string; iconUrl: string | null }> = {
  cc: { en: 'Credits', zh: '星币', iconUrl: '/worldstate/rewards/credits.webp' },
  sc: { en: 'Standing', zh: '声望', iconUrl: null },
  Standing: { en: 'Standing', zh: '声望', iconUrl: null },
  Focus: { en: 'Focus', zh: '专精', iconUrl: null },
}

const CURRENCY_ZH_OVERRIDES: Record<string, string> = {
  Vainthorn: '浮华荆棘',
  'Fate Pearl': '命运之珠',
  Fergolyte: '铁离石',
  'Nakak Pearl': '娜卡珍珠',
  'Nakak Pearls': '娜卡珍珠',
  'Belric Crystal Fragment': '贝里克水晶碎片',
  'Rania Crystal Fragment': '拉尼娅水晶碎片',
  'Narmer Isoplast': '合一众塑讯块',
  'Chitinous Husk': '几丁质外壳',
  'Infected Palpators': '感染触肢',
  'Pulsating Tubercles': '脉动节瘤',
  'Severed Bile Sac': '胆囊块',
  Moonflesh: '月华脯',
  Ferrite: '铁氧体',
  Neurodes: '神经元',
}

const CURRENCY_EN_OVERRIDES: Record<string, string> = {
  'Nakak Pearls': 'Nakak Pearl',
}

interface CnTerms {
  entries?: [string, string, string, string][]
  frameCn?: Record<string, string>
}

function buildCnTermMapper(cnTerms: CnTerms): (text: string) => string {
  const frameMap = new Map<string, string>()
  for (const [en, cn] of Object.entries(cnTerms.frameCn ?? {})) {
    if (!en || !cn) continue
    frameMap.set(en.trim(), cn.trim())
  }
  const termMap = new Map(frameMap)
  for (const row of cnTerms.entries ?? []) {
    const [origin, , cn] = row
    if (!origin || !cn) continue
    const key = origin.trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9 '&.\-]*$/.test(key) || key.length < 3) continue
    if (!termMap.has(key)) termMap.set(key, cn.trim())
  }
  for (const [en, cn] of Object.entries(CN_FACTION_TERMS)) termMap.set(en, cn)

  const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const frameEntries = [...frameMap.entries()]
    .filter(([en]) => en.length >= 3)
    .sort((a, b) => b[0].length - a[0].length)
  const frameCnByLower = new Map(frameEntries.map(([en, cn]) => [en.toLowerCase(), cn]))
  const framePrimeRe = frameEntries.length
    ? new RegExp(
        `(?<![A-Za-z0-9])(${frameEntries.map(([en]) => escapeRe(en)).join('|')})\\s+Prime(?![A-Za-z0-9])`,
        'g',
      )
    : null
  const termEntries = [...termMap.entries()]
    .filter(([en]) => en.length >= 3)
    .sort((a, b) => b[0].length - a[0].length)
  const cnByLower = new Map(termEntries.map(([en, cn]) => [en.toLowerCase(), cn]))
  const termRe = termEntries.length
    ? new RegExp(
        `(?<![A-Za-z0-9])(${termEntries.map(([en]) => escapeRe(en)).join('|')})(?![A-Za-z0-9])`,
        'gi',
      )
    : null

  return function localizeCn(text: string): string {
    if (typeof text !== 'string' || !text) return text
    let result = text
    if (framePrimeRe) {
      result = result.replace(
        framePrimeRe,
        (_match: string, frame: string) =>
          `圣装${frameCnByLower.get(String(frame).toLowerCase()) ?? frame}`,
      )
    }
    if (termRe) {
      result = result.replace(termRe, (match: string) => cnByLower.get(match.toLowerCase()) ?? match)
    }
    return result
  }
}

function markdownToPlain(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/[`*~]/g, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+\.\s*/, '• ').replace(/^[-*]\s*/, '• '))
    .join('\n')
    .trim()
}

const GLYPH_SOURCE_LINKS: [string, string][] = [
  ['twitch', 'Twitch'],
  ['twitter', 'Twitter'],
  ['discord', 'Discord'],
  ['youtube', 'YouTube'],
  ['facebook', 'Facebook'],
  ['other-site', 'Website'],
]

function buildGlyphSourceIndex(raw: AnyRecord): Map<string, LibraryGlyphSource> {
  const index = new Map<string, LibraryGlyphSource>()
  if (!raw || typeof raw !== 'object') return index
  for (const [uniqueName, data] of Object.entries(raw)) {
    if (!data || typeof data !== 'object') continue
    const links: { type: string; url: string }[] = []
    for (const [key, label] of GLYPH_SOURCE_LINKS) {
      const url = cleanText(data[key])
      if (url && /^https?:\/\//i.test(url)) links.push({ type: label, url })
    }
    const source: LibraryGlyphSource = {
      promoCode: cleanText(data.promo_code) || null,
      glyphWave: data.glyphwave != null && data.glyphwave !== '' ? String(data.glyphwave) : null,
      note: markdownToPlain(data.markdown) || null,
      links,
      primaryLanguage: cleanText(data['primary-language']) || null,
      currentlyPartnered:
        typeof data['currently-partnered'] === 'string'
          ? data['currently-partnered'].trim().toLowerCase() === 'yes'
          : null,
      alternateNames: cleanText(data['alt-names']) || null,
    }
    if (
      source.promoCode ||
      source.glyphWave ||
      source.note ||
      source.links.length ||
      source.primaryLanguage ||
      source.currentlyPartnered !== null ||
      source.alternateNames
    ) {
      index.set(uniqueName, source)
    }
  }
  return index
}

function buildCurrencyLookup(
  catalog: CatalogSnapshot | null,
  misc: AnyRecord[],
  localizeCn: (text: string) => string,
) {
  const byName = new Map<string, { nameEn: string; nameZh: string; imageName: string | null }>()
  const lists = catalog ? [catalog.items, catalog.resources, catalog.mods] : []
  for (const list of lists) {
    for (const item of list ?? []) {
      if (!item?.nameEn) continue
      byName.set(String(item.nameEn).toLowerCase(), {
        nameEn: item.nameEn,
        nameZh: item.nameZh || item.nameEn,
        imageName: 'imageName' in item ? (item.imageName ?? null) : null,
      })
    }
  }
  for (const item of misc ?? []) {
    if (!item?.name) continue
    const key = String(item.name).toLowerCase()
    if (byName.has(key)) continue
    byName.set(key, {
      nameEn: item.name,
      nameZh: CURRENCY_ZH_OVERRIDES[item.name] || item.name,
      imageName: item.imageName || null,
    })
  }
  return function resolveCurrency(key: string) {
    const special = CURRENCY_SPECIAL[key]
    if (special) {
      return {
        currencyEn: special.en,
        currencyZh: special.zh,
        currencyCn: localizeCn(special.zh) || special.zh,
        iconUrl: special.iconUrl,
      }
    }
    const lowerKey = String(key).toLowerCase()
    const item =
      byName.get(lowerKey) ??
      byName.get(CURRENCY_EN_OVERRIDES[key]?.toLowerCase() ?? '') ??
      byName.get(`${lowerKey}s`)
    const currencyEn = CURRENCY_EN_OVERRIDES[key] ?? item?.nameEn ?? key
    const currencyZh = CURRENCY_ZH_OVERRIDES[key] ?? item?.nameZh ?? key
    const imageName = item?.imageName ?? null
    return {
      currencyEn,
      currencyZh,
      currencyCn: localizeCn(currencyZh) || currencyZh,
      iconUrl: imageName ? `${WFCD_IMAGE_BASE}${encodeURIComponent(imageName)}` : null,
    }
  }
}

function glyphGroupFor(uniqueName: string): string {
  const match = uniqueName.match(/AvatarImages\/([^/]+)\//)
  return (match && GLYPH_GROUP_PATHS[match[1]]) || 'other'
}

function buildGlyphEntries(
  rawGlyphs: AnyRecord[],
  zh: AnyRecord,
  localizeCn: (text: string) => string,
  glyphSourceIndex: Map<string, LibraryGlyphSource>,
): LibraryGlyphEntry[] {
  const entries = rawGlyphs.map((raw) => {
    const uniqueName = String(raw.uniqueName ?? '')
    const nameEn = cleanText(raw.name) || uniqueName
    const localized = zh[uniqueName] ?? {}
    const imageName = cleanText(raw.imageName)
    const drops = Array.isArray(raw.drops)
      ? raw.drops.map((drop: AnyRecord) => ({
          type: cleanText(drop.type),
          location: cleanText(drop.location),
          rarity: cleanText(drop.rarity) || 'Common',
          chance: typeof drop.chance === 'number' ? drop.chance : null,
        }))
      : []
    const nameZh = cleanText(localized.name) || nameEn
    const descriptionZh = cleanText(localized.description)
    return {
      id: hashId('glyph', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      nameCn: localizeCn(nameZh) || nameZh,
      descriptionEn: cleanText(raw.description),
      descriptionZh,
      descriptionCn: localizeCn(descriptionZh) || descriptionZh,
      group: glyphGroupFor(uniqueName),
      imageName: imageName && imageName !== 'missing.png' ? imageName : null,
      tradable: Boolean(raw.tradable),
      secret: Boolean(raw.codexSecret),
      excludedFromCodex: Boolean(raw.excludeFromCodex),
      ...(drops.length ? { drops } : {}),
      ...(glyphSourceIndex.get(uniqueName) ? { source: glyphSourceIndex.get(uniqueName) } : {}),
    }
  })
  const groupOrder = new Map(GLYPH_GROUPS.map((group, index) => [group.key, index]))
  entries.sort(
    (a, b) =>
      (groupOrder.get(a.group) ?? 99) - (groupOrder.get(b.group) ?? 99) ||
      a.nameEn.localeCompare(b.nameEn) ||
      a.uniqueName.localeCompare(b.uniqueName),
  )
  return entries
}

function lookupDesc(dict: AnyRecord, key: string): string {
  const candidates: string[] = []
  if (/Name$/.test(key)) {
    candidates.push(key.replace(/Name$/, 'Description'), key.replace(/Name$/, 'Desc'))
  }
  candidates.push(`${key}Description`, `${key}Desc`)
  if (/Base$/.test(key)) candidates.push(key.replace(/Base$/, 'Desc'))
  for (const candidate of candidates) {
    if (typeof dict[candidate] === 'string' && dict[candidate].trim()) {
      return cleanText(dict[candidate])
    }
  }
  return ''
}

function buildPaletteEntries(
  source: AnyRecord[],
  dictEn: AnyRecord,
  dictZh: AnyRecord,
  localizeCn: (text: string) => string,
  paletteAcquisition: Record<string, { en?: string; zh?: string }>,
): LibraryPalette[] {
  const palettes = source.map((raw) => {
    const sourceName = cleanText(raw.name)
    const key = PALETTE_KEY_MAP[sourceName]
    const enKey = key ? `/Lotus/Language/${key}` : null
    const nameEn = (enKey && cleanText(dictEn[enKey])) || sourceName
    const nameZh = (enKey && cleanText(dictZh[enKey])) || nameEn
    const descriptionEn = enKey ? lookupDesc(dictEn, enKey) : ''
    const descriptionZh = enKey ? lookupDesc(dictZh, enKey) : ''
    const colors = (raw.colors ?? [])
      .map((color: AnyRecord) => ({
        hex: String(color.hex ?? '').toUpperCase(),
        x: Number(color.position?.x ?? 0),
        y: Number(color.position?.y ?? 0),
      }))
      .sort((a: { y: number; x: number }, b: { y: number; x: number }) => a.y - b.y || a.x - b.x)
    const acq = paletteAcquisition[sourceName] ?? null
    const acquisitionZh = acq?.zh ? localizeCn(acq.zh) || acq.zh : ''
    return {
      id: hashId('palette', sourceName),
      nameEn,
      nameZh,
      nameCn: PALETTE_CN_NAME_OVERRIDES[sourceName] ?? nameZh,
      descriptionEn,
      descriptionZh,
      descriptionCn: localizeCn(descriptionZh) || descriptionZh,
      acquisitionEn: acq?.en ?? '',
      acquisitionZh,
      acquisitionCn: acquisitionZh,
      colors,
    }
  })
  palettes.sort((a, b) => a.nameEn.localeCompare(b.nameEn))
  return palettes
}

function parseTitleTemplate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const match = raw.match(/\|TITLE_START\|([\s\S]*?)\|TITLE_END\|/)
  if (!match) return null
  const phrase = cleanText(match[1])
  if (!phrase || /\[PH\]/.test(phrase)) return null
  return phrase
}

function normalizeTitlePhrase(value: string): string {
  return value
    .replace(/<NAME>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function deriveAffix(titleEn: string): LibraryTitleAffix {
  const trimmed = titleEn.trim()
  if (!trimmed.includes('<NAME>')) return 'standalone'
  if (trimmed.startsWith('<NAME>')) return 'suffix'
  if (trimmed.endsWith('<NAME>')) return 'prefix'
  return 'infix'
}

function buildTitleEntries(
  rawHonoria: AnyRecord[],
  zh: AnyRecord,
  dictEn: AnyRecord,
  dictZh: AnyRecord,
  localizeCn: (text: string) => string,
  resolveCurrency: (key: string) => { currencyEn: string; currencyZh: string; currencyCn: string; iconUrl: string | null },
): { entries: LibraryTitleEntry[]; tags: LibraryTitleTag[] } {
  const phraseIndex = new Map<string, string>()
  for (const [key, value] of Object.entries(dictEn)) {
    if (!key.startsWith('/Lotus/Language/Titles/')) continue
    const phrase = parseTitleTemplate(value)
    if (!phrase) continue
    const normalized = normalizeTitlePhrase(phrase)
    if (normalized && !phraseIndex.has(normalized)) phraseIndex.set(normalized, key)
  }

  const entries: LibraryTitleEntry[] = []
  const tagCounts = new Map<string, number>()
  for (const raw of rawHonoria) {
    const titleEn =
      typeof raw.title === 'string'
        ? raw.title.replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim()
        : ''
    if (!titleEn) continue
    const uniqueName = String(raw.uniqueName ?? '')
    const base = uniqueName.split('/').pop() ?? ''
    const directKey = `/Lotus/Language/Titles/${base}`
    const matchedKey = dictZh[directKey]
      ? directKey
      : phraseIndex.get(normalizeTitlePhrase(titleEn))
    const manualZh = TITLE_ZH_MANUAL[base] ?? null
    const titleZh = (matchedKey ? parseTitleTemplate(dictZh[matchedKey]) : null) ?? manualZh

    const localized = zh[uniqueName] ?? {}
    const rawNameEn = cleanText(raw.name)
    const fallbackPhrase = titleEn
      .replace(/<NAME>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const nameEn =
      rawNameEn && rawNameEn !== 'Honoria' ? rawNameEn : fallbackPhrase || 'Honoria'
    const rawNameZh = cleanText(localized.name)
    const titleZhPhrase = titleZh && !titleZh.includes('<NAME>') ? titleZh : null
    const nameZh =
      rawNameZh && rawNameZh !== '荣誉称号'
        ? rawNameZh
        : (TITLE_NAME_ZH_MANUAL[base] ?? titleZhPhrase ?? (fallbackPhrase || nameEn))

    const tags = Array.isArray(raw.tags)
      ? [...new Set(raw.tags.map((tag: unknown) => cleanText(String(tag))).filter(Boolean))]
      : []
    for (const tag of tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)

    const price: LibraryTitlePrice[] = []
    if (raw.price && typeof raw.price === 'object') {
      for (const [currency, value] of Object.entries(raw.price)) {
        const rawAmount = String(value ?? '').trim()
        const numeric = Number(rawAmount.replace(/,/g, ''))
        const meta = resolveCurrency(currency)
        price.push({
          currency,
          currencyEn: meta.currencyEn || currency,
          currencyZh: meta.currencyZh || currency,
          currencyCn: meta.currencyCn || meta.currencyZh || currency,
          iconUrl: meta.iconUrl ?? null,
          amount: Number.isFinite(numeric) && rawAmount !== '' ? numeric : null,
          rawAmount,
        })
      }
    }

    let reqEn = cleanText(raw.req) || null
    let reqZh: string | null = null
    let reqCn: string | null = null
    let reqAuto = false
    if (!reqEn && price.length > 0) {
      reqEn = 'Exchanged for the materials or currency listed below.'
      reqZh = '使用下方兑换价格所列材料或货币兑换获得。'
      reqCn = reqZh
      reqAuto = true
    }

    entries.push({
      id: hashId('title', uniqueName),
      uniqueName,
      nameEn,
      nameZh,
      nameCn: localizeCn(nameZh) || nameZh,
      titleEn,
      titleZh: titleZh ?? null,
      titleCn: localizeCn(titleZh) || titleZh || null,
      affix: deriveAffix(titleEn),
      sourceAffix: cleanText(raw.titleAffix) || null,
      tags,
      reqEn,
      reqZh,
      reqCn,
      reqAuto,
      price,
      wikiaUrl: cleanText(raw.wikiaUrl) || null,
      excludedFromCodex: Boolean(raw.excludeFromCodex),
      secret: Boolean(raw.codexSecret),
    })
  }

  const tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, count]) => ({
      key,
      en: TAG_LABELS[key]?.en ?? key,
      zh: TAG_LABELS[key]?.zh ?? key,
      count,
    }))
  entries.sort((a, b) => a.nameEn.localeCompare(b.nameEn) || a.uniqueName.localeCompare(b.uniqueName))
  return { entries, tags }
}

export interface LibraryBuildResult {
  glyphs: LibraryGlyphsSnapshot
  palettes: LibraryPalettesSnapshot
  titles: LibraryTitlesSnapshot
  sources: SourceRef[]
  stats: {
    glyphs: number
    glyphsWithSource: number
    palettes: number
    paletteColors: number
    titles: number
    titlesWithZh: number
  }
  warnings: string[]
}

export async function buildLibrarySnapshots(options: {
  dataVersion: string
  generatedAt: string
  catalog?: CatalogSnapshot | null
}): Promise<LibraryBuildResult> {
  const warnings: string[] = []
  const [rawGlyphs, rawHonoria, zh, dictEn, dictZh, paletteSource, misc, cnTerms, paletteAcquisition, glyphSupplemental] =
    await Promise.all([
      loadWfcdItem<AnyRecord[]>('Glyphs.json'),
      loadWfcdItem<AnyRecord[]>('Honoria.json'),
      loadWfcdItem<AnyRecord>('i18n/zh.json'),
      loadRawExport<AnyRecord>('dict.en.json'),
      loadRawExport<AnyRecord>('dict.zh.json'),
      readJsonFile<{ warframes?: AnyRecord[] }>(paletteSourceCachePath()),
      loadWfcdItem<AnyRecord[]>('Misc.json'),
      readJsonFile<CnTerms>(join(LIBRARY_OVERRIDES_DIR, 'cn-terms.json')),
      readJsonFile<Record<string, { en?: string; zh?: string }>>(
        join(LIBRARY_OVERRIDES_DIR, 'library-palette-acquisition.json'),
      ),
      readJsonFile<AnyRecord>(glyphSupplementalCachePath()),
    ])
  if (!Array.isArray(rawGlyphs) || rawGlyphs.length < 1000) {
    throw new Error('Unexpected WFCD Glyphs.json payload')
  }
  if (!Array.isArray(rawHonoria) || rawHonoria.length < 100) {
    throw new Error('Unexpected WFCD Honoria.json payload')
  }
  if (!Array.isArray(paletteSource?.warframes) || paletteSource.warframes.length < 50) {
    throw new Error('Unexpected palette source payload')
  }
  if (!Array.isArray(misc)) throw new Error('Unexpected WFCD Misc.json payload')

  const localizeCn = buildCnTermMapper(cnTerms)
  const resolveCurrency = buildCurrencyLookup(options.catalog ?? null, misc, localizeCn)
  const glyphSourceIndex = buildGlyphSourceIndex(glyphSupplemental)

  const sources: SourceRef[] = [
    { id: 'wfcd-items', version: WFCD_ITEMS_VERSION, url: WFCD_ITEMS_BASE },
    { id: 'raw-export-plus', version: RAW_EXPORT_VERSION, url: RAW_EXPORT_BASE },
    { id: 'palette-source', version: PALETTE_VERSION, url: PALETTE_URL },
    { id: 'browse-glyph-supplemental', version: 'browse.wf/supplemental-data/glyphs.json', url: GLYPH_SUPPLEMENTAL_URL },
    { id: 'overrides', version: 'wfnexus self-maintained CN overrides' },
  ]

  const glyphEntries = buildGlyphEntries(rawGlyphs, zh, localizeCn, glyphSourceIndex)
  const glyphIds = new Set<string>()
  for (const entry of glyphEntries) {
    if (glyphIds.has(entry.id)) throw new Error(`Duplicate glyph id: ${entry.id}`)
    glyphIds.add(entry.id)
  }
  const glyphs: LibraryGlyphsSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    imageBaseUrl: WFCD_IMAGE_BASE,
    groups: GLYPH_GROUPS,
    entries: glyphEntries,
  }

  const paletteEntries = buildPaletteEntries(
    paletteSource.warframes,
    dictEn,
    dictZh,
    localizeCn,
    paletteAcquisition,
  )
  const paletteIds = new Set<string>()
  let paletteColors = 0
  for (const palette of paletteEntries) {
    if (paletteIds.has(palette.id)) throw new Error(`Duplicate palette id: ${palette.id}`)
    paletteIds.add(palette.id)
    paletteColors += palette.colors.length
    if (palette.colors.length !== 90) {
      warnings.push(`Palette ${palette.nameEn} has ${palette.colors.length} colors (expected 90)`)
    }
    if (!PALETTE_KEY_MAP[palette.nameEn] && palette.nameEn === palette.nameZh) {
      // Not necessarily an error: newer palettes may lack official dictionary keys.
    }
  }
  const palettes: LibraryPalettesSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    palettes: paletteEntries,
  }

  const titlesBuilt = buildTitleEntries(rawHonoria, zh, dictEn, dictZh, localizeCn, resolveCurrency)
  const titleIds = new Set<string>()
  for (const entry of titlesBuilt.entries) {
    if (titleIds.has(entry.id)) throw new Error(`Duplicate title id: ${entry.id}`)
    titleIds.add(entry.id)
  }
  const titles: LibraryTitlesSnapshot = {
    schemaVersion: 2,
    dataVersion: options.dataVersion,
    dataGeneratedAt: options.generatedAt,
    sources,
    tags: titlesBuilt.tags,
    entries: titlesBuilt.entries,
  }

  return {
    glyphs,
    palettes,
    titles,
    sources,
    stats: {
      glyphs: glyphEntries.length,
      glyphsWithSource: glyphEntries.filter((entry) => Boolean(entry.source)).length,
      palettes: paletteEntries.length,
      paletteColors,
      titles: titlesBuilt.entries.length,
      titlesWithZh: titlesBuilt.entries.filter((entry) => Boolean(entry.titleZh)).length,
    },
    warnings,
  }
}
