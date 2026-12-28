import type {
  AppRealm,
  AssistantCapture,
  AssistantOcrLine,
  AssistantRelicItem,
  AssistantResult,
  AssistantRivenInfo,
  AssistantScene,
} from '@wfnexus/desktop-shared/types/desktop.type'
import type { MarketItemDto } from '@wfnexus/api-schema/market'
import { fetchRivenOptions, type RivenOptionsDto, type RivenWeapon } from '@/api/riven'
import { fetchMarketItem, fetchWmOrders, searchMarketItems } from '@/api/market'
import { getHttpAuthToken } from '@/api/http'
import type { OcrLineResult, OcrWorkerRequest, OcrWorkerResponse } from '@/lib/ocr-types'

const OCR_TIMEOUT_MS = 45_000
const MAX_RELIC_CANDIDATES = 9
const MAX_RELIC_RESULTS = 4
const MIN_MATCH_SCORE = 0.5

interface PendingOcr {
  resolve: (lines: OcrLineResult[]) => void
  reject: (error: Error) => void
  timer: number
}

let worker: Worker | null = null
const pending = new Map<string, PendingOcr>()

function rejectAllPending(error: Error): void {
  for (const entry of pending.values()) {
    window.clearTimeout(entry.timer)
    entry.reject(error)
  }
  pending.clear()
}

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/ocr.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<OcrWorkerResponse>) => {
    const response = event.data
    if (!response) return
    if (response.type !== 'result') return
    const entry = pending.get(response.id)
    if (!entry) return
    pending.delete(response.id)
    window.clearTimeout(entry.timer)
    if (response.ok) entry.resolve(response.lines ?? [])
    else entry.reject(new Error(response.error || 'OCR failed'))
  }
  worker.onerror = (event) => {
    rejectAllPending(new Error(event.message || 'OCR worker crashed'))
    worker?.terminate()
    worker = null
  }
  return worker
}

export async function recognizeImage(dataUrl: string): Promise<OcrLineResult[]> {
  const id = crypto.randomUUID()
  const instance = getWorker()
  return new Promise<OcrLineResult[]>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(id)
      reject(new Error('OCR timed out'))
    }, OCR_TIMEOUT_MS)
    pending.set(id, { resolve, reject, timer })
    const request: OcrWorkerRequest = { type: 'recognize', id, dataUrl }
    instance.postMessage(request)
  })
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replaceAll('蓝图', '')
    .replaceAll('blueprint', '')
    .replace(/[\s\-_'"“”‘’.,:;!?()[\]{}<>/\\|+%#@&*·。，：；！？（）【】《》、]/g, '')
}

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>()
  for (let index = 0; index < value.length - 1; index += 1) {
    const pair = value.slice(index, index + 2)
    map.set(pair, (map.get(pair) ?? 0) + 1)
  }
  return map
}

export function similarity(a: string, b: string): number {
  const left = normalizeName(a)
  const right = normalizeName(b)
  if (!left || !right) return 0
  if (left === right) return 1
  // Short strings such as "Forma" must match whole words; substring hits like "Formation" are unrelated items.
  if (Math.min(left.length, right.length) > 5 && (left.includes(right) || right.includes(left))) {
    return 0.72 + 0.25 * (Math.min(left.length, right.length) / Math.max(left.length, right.length))
  }
  if (left.length < 2 || right.length < 2) return 0
  const aPairs = bigrams(left)
  const bPairs = bigrams(right)
  let overlap = 0
  let total = 0
  for (const count of aPairs.values()) total += count
  for (const count of bPairs.values()) total += count
  for (const [pair, count] of aPairs) overlap += Math.min(count, bPairs.get(pair) ?? 0)
  return total > 0 ? (2 * overlap) / total : 0
}

function localizeMarketName(item: MarketItemDto, lang: 'zh-CN' | 'en'): string {
  return lang === 'en' ? item.nameEn || item.nameZh : item.nameZh || item.nameEn
}

function detectScene(mode: AssistantCapture['mode'], lines: OcrLineResult[]): AssistantScene {
  if (mode === 'relic') return 'relic'
  if (mode === 'riven') return 'riven'
  const texts = lines.map((line) => line.text)
  const rivenSignals = texts.filter(
    (text) => /^[+-]\s*\d/.test(text.trim()) || /裂罅|riven\s*(mod|卡)?/i.test(text),
  ).length
  const rewardSignals = texts.filter((text) =>
    /prime|蓝图|blueprint|forma|部件|系统|机体|枪管|枪机|枪托|握柄|赋能|arcane|近战\s*mod|裂罅|riven|遗物|relic|赤毒|kuva|内融核心|endo|杜卡德|ducat/i.test(
      text,
    ),
  ).length
  if (rivenSignals >= 2) return 'riven'
  if (rewardSignals >= 1) return 'relic'
  return 'unknown'
}

const NOISE_LINES = [
  /^(选择奖励|choose(\s+your)?\s+reward|跳过|skip|确认|确定|取消|返回|继续|离开|菜单|小队|聊天|商城|军械库|esc)$/i,
  /^(第?\s*\d+\s*(轮|次)|round\s*\d+|wave\s*\d+|\d+\s*\/\s*\d+)$/i,
  /^\d+[.:]\d+$/,
  /^[\d\s.,:;%+-]+$/,
]

function cleanCandidate(text: string): string {
  return text
    .replace(/[×xX]\s*\d+\s*$/g, '')
    .replace(/^[•·*–—\-\s]+|[•·*–—\-\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function rewardKeywordScore(text: string): number {
  let score = 0
  if (/prime/i.test(text)) score += 3
  if (
    /蓝图|blueprint|部件|系统|机体|头部|枪管|枪机|枪托|握柄|连接器|视光器|刀刃|圆盘|弓臂|弓弦|上弓臂|下弓臂|剑柄|枪管|neuroptics|chassis|systems|barrel|receiver|stock|handle|ornament|blade|disc|gauntlet|string|upper|lower|hilt/i.test(
      text,
    )
  ) {
    score += 2
  }
  if (
    /forma|赋能|arcane|裂罅|riven|mod|遗物|relic|核心|endo|赤毒|kuva|星币|credit|essence|白金|platinum/i.test(
      text,
    )
  ) {
    score += 2
  }
  if (/[\u4e00-\u9fff]/.test(text) || /[A-Za-z]{3,}/.test(text)) score += 1
  if (text.length > 48) score -= 1
  return score
}

function pickRelicCandidates(lines: OcrLineResult[]): OcrLineResult[] {
  const seen = new Set<string>()
  const scored: Array<{ line: OcrLineResult; score: number }> = []
  for (const line of lines) {
    const text = cleanCandidate(line.text)
    if (text.length < 2 || text.length > 60) continue
    if (NOISE_LINES.some((pattern) => pattern.test(text))) continue
    const key = normalizeName(text)
    if (!key || seen.has(key)) continue
    seen.add(key)
    scored.push({ line: { ...line, text }, score: rewardKeywordScore(text) })
  }
  scored.sort((a, b) => b.score - a.score || a.line.y - b.line.y)
  return scored.slice(0, MAX_RELIC_CANDIDATES).map((entry) => entry.line)
}

interface MatchedCandidate {
  line: OcrLineResult
  item: MarketItemDto
  score: number
  candidates: string[]
  start: number
}

const RELIC_ANCHOR_PATTERN =
  /prime|forma|蓝图|blueprint|部件|系统|机体|枪管|枪机|枪托|握柄|连接器|视光器|赋能|arcane|裂罅|riven|遗物|relic|核心|endo|赤毒|kuva|星币|credit/i

export function tokenizeForRelic(text: string): string[] {
  return text
    .replaceAll('蓝图', ' 蓝图 ')
    .replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2')
    .replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2')
    .split(/\s+/)
    .map((token) => token.replace(/^[•·*–—-]+|[•·*–—-]+$/g, '').replace(/[.,:;!?]+$/g, ''))
    .filter(Boolean)
}

interface RelicSpan {
  query: string
  start: number
  end: number
  variants: string[]
}

export function buildRelicSpans(tokens: string[]): RelicSpan[] {
  const spans: RelicSpan[] = []
  const seen = new Set<string>()
  for (const length of [6, 5, 4, 3, 2]) {
    for (let start = 0; start + length <= tokens.length; start += 1) {
      const phrase = tokens
        .slice(start, start + length)
        .join(' ')
        .trim()
      if (phrase.length < 3 || !RELIC_ANCHOR_PATTERN.test(phrase)) continue
      const key = phrase.toLowerCase().replace(/\s+/g, ' ')
      if (!key || seen.has(key)) continue
      seen.add(key)
      const variants = [phrase]
      if (/蓝图/i.test(phrase)) {
        const english = phrase.replaceAll('蓝图', ' Blueprint ').replace(/\s+/g, ' ').trim()
        if (english !== phrase) variants.push(english)
      }
      spans.push({ query: phrase, start, end: start + length, variants })
    }
  }
  return spans
}

const relicSearchCache = new Map<string, MarketItemDto[]>()

async function cachedMarketSearch(query: string, realm: AppRealm): Promise<MarketItemDto[]> {
  const key = `${realm}\u0000${query}`
  const cached = relicSearchCache.get(key)
  if (cached) return cached
  let items: MarketItemDto[] = []
  try {
    items = await searchMarketItems(query, realm)
  } catch {
    items = []
  }
  if (relicSearchCache.size > 400) relicSearchCache.clear()
  relicSearchCache.set(key, items)
  return items
}
function itemNameSimilarity(phrase: string, item: MarketItemDto): number {
  return Math.max(similarity(phrase, item.nameZh), similarity(phrase, item.nameEn))
}

async function matchLineRelics(
  line: OcrLineResult,
  realm: AppRealm,
  lang: 'zh-CN' | 'en',
): Promise<MatchedCandidate[]> {
  const tokens = tokenizeForRelic(line.text)
  if (!tokens.length) return []
  const spans = buildRelicSpans(tokens)
  const accepted: MatchedCandidate[] = []
  const used: Array<[number, number]> = []
  let searches = 0
  for (const span of spans) {
    if (used.some(([start, end]) => span.start < end && span.end > start)) continue
    let best: { item: MarketItemDto; score: number; others: string[] } | null = null
    for (const variant of span.variants) {
      if (searches >= 24) break
      searches += 1
      const items = await cachedMarketSearch(variant, realm)
      for (const item of items) {
        const score = Math.max(
          itemNameSimilarity(span.query, item),
          itemNameSimilarity(variant, item),
        )
        if (!best || score > best.score) {
          best = {
            item,
            score,
            others: items
              .filter((entry) => entry.slug !== item.slug)
              .slice(0, 3)
              .map((entry) => localizeMarketName(entry, lang)),
          }
        }
      }
      if (best && best.score >= 0.9) break
    }
    if (best && best.score >= MIN_MATCH_SCORE) {
      accepted.push({
        line,
        item: best.item,
        score: best.score,
        candidates: best.others,
        start: span.start,
      })
      used.push([span.start, span.end])
    }
  }
  return accepted.sort((a, b) => a.start - b.start)
}

async function enrichRelicItem(
  match: MatchedCandidate,
  realm: AppRealm,
  lang: 'zh-CN' | 'en',
): Promise<AssistantRelicItem> {
  const { line, item, score, candidates } = match
  const base: AssistantRelicItem = {
    rawText: line.text,
    name: localizeMarketName(item, lang),
    matched: true,
    confidence: Math.min(1, Math.round(score * 100) / 100),
    entityId: item.slug,
    iconUrl: item.iconUrl,
    ducats: item.ducats,
    platinum: null,
    priceStatus: 'no-data',
    candidates,
  }
  let price: number | null = null
  let iconUrl = base.iconUrl ?? null
  let ducats = base.ducats ?? null
  try {
    const detail = await fetchMarketItem(item.slug, realm)
    const summary = detail.ours.summary
    price = summary.lowestSell ?? summary.highestBuy ?? summary.recentTrades?.medianPrice ?? null
    iconUrl = detail.item.iconUrl ?? iconUrl
    ducats = detail.item.ducats ?? ducats
  } catch {
    // Fall through to the Warframe Market fallback below for signed-in users.
  }
  if (price === null && realm === 'global' && getHttpAuthToken()) {
    try {
      const wm = await fetchWmOrders(item.slug, 'global', 'pc', true)
      price = wm.summary.lowestSell ?? wm.summary.highestBuy ?? null
    } catch {
      // Market fallback is optional and must not turn a matched item into an error.
    }
  }
  const failed = price === null && iconUrl === null && ducats === null
  return {
    ...base,
    iconUrl,
    ducats,
    platinum: price,
    priceStatus: price === null ? (failed ? 'error' : 'no-data') : 'ok',
  }
}

async function collectRelicItems(
  capture: AssistantCapture,
  lines: OcrLineResult[],
  realm: AppRealm,
  lang: 'zh-CN' | 'en',
): Promise<AssistantRelicItem[]> {
  const candidates = pickRelicCandidates(lines)
  const matches: MatchedCandidate[] = []
  for (const line of candidates) {
    matches.push(...(await matchLineRelics(line, realm, lang)))
  }
  matches.sort((a, b) => a.line.y - b.line.y || a.line.x - b.line.x || a.start - b.start)
  const seen = new Set<string>()
  const selected: MatchedCandidate[] = []
  for (const match of matches) {
    if (seen.has(match.item.slug)) continue
    seen.add(match.item.slug)
    selected.push(match)
    if (selected.length >= MAX_RELIC_RESULTS) break
  }
  const enriched = await Promise.all(selected.map((match) => enrichRelicItem(match, realm, lang)))
  if (enriched.length > 0) return enriched
  // No confident match: expose the best OCR candidates so the user can still see what was read.
  return candidates.slice(0, MAX_RELIC_RESULTS).map((line) => ({
    rawText: line.text,
    name: null,
    matched: false,
    confidence: 0,
    platinum: null,
    priceStatus: 'no-data',
  }))
}

interface ParsedStatLine {
  name: string
  value: number
  raw: string
}

function parseStatLines(lines: OcrLineResult[]): ParsedStatLine[] {
  const stats: ParsedStatLine[] = []
  for (const line of lines) {
    const text = line.text.trim()
    if (
      !text ||
      /裂罅|riven|段位|mastery|等级|rank|容量|drain|极性|polarity|武器|weapon/i.test(text)
    )
      continue
    let sign = 1
    let value: number | null = null
    let name = ''
    const valueFirst = /^([+-])?\s*(\d+(?:\.\d+)?)\s*(%|x|×)?\s*(.+)$/.exec(text)
    const nameFirst = /^(.+?)\s+([+-])?\s*(\d+(?:\.\d+)?)\s*(%|x|×)?$/.exec(text)
    if (valueFirst) {
      sign = valueFirst[1] === '-' ? -1 : 1
      value = Number(valueFirst[2])
      name = (valueFirst[4] ?? '').trim()
    } else if (nameFirst) {
      sign = nameFirst[2] === '-' ? -1 : 1
      value = Number(nameFirst[3])
      name = (nameFirst[1] ?? '').trim()
    }
    if (value === null || !Number.isFinite(value) || name.length < 2) continue
    if (!valueFirst && !nameFirst) continue
    stats.push({ name: name.replace(/^[+•·\-\s]+/, ''), value: sign * value, raw: text })
  }
  return stats
}

function matchRivenStatName(raw: string, options: RivenOptionsDto | null): string {
  if (!options) return raw
  let best: { name: string; score: number } | null = null
  for (const stat of options.stats) {
    for (const candidate of [stat.name, stat.meleeName].filter(Boolean) as string[]) {
      const score = similarity(raw, candidate)
      if (!best || score > best.score) best = { name: stat.name, score }
    }
  }
  return best && best.score >= 0.55 ? best.name : raw
}

function matchRivenWeapon(
  lines: OcrLineResult[],
  statLineTexts: Set<string>,
  options: RivenOptionsDto | null,
): { raw: string | null; weapon: RivenWeapon | null } {
  const candidates = lines
    .map((line) => line.text.replace(/裂罅|riven(\s*mod)?|mod|紫卡/gi, '').trim())
    .filter((text) => text.length >= 2 && !statLineTexts.has(text))
    .filter((text) => !/^(属性|stats?|效果|effects?|负面|正面|点击|选择|返回|关闭)$/i.test(text))
  if (!options) return { raw: candidates[0] ?? null, weapon: null }
  let best: { raw: string; weapon: RivenWeapon; score: number } | null = null
  for (const raw of candidates) {
    for (const weapon of options.weapons) {
      const score = Math.max(similarity(raw, weapon.name), similarity(raw, weapon.nameEn))
      if (score >= 0.6 && (!best || score > best.score)) best = { raw, weapon, score }
    }
  }
  return best
    ? { raw: best.raw, weapon: best.weapon }
    : { raw: candidates[0] ?? null, weapon: null }
}

async function collectRivenInfo(
  lines: OcrLineResult[],
  lang: 'zh-CN' | 'en',
  realm: AppRealm,
): Promise<AssistantRivenInfo> {
  let options: RivenOptionsDto | null = null
  if (realm === 'global') {
    try {
      options = await fetchRivenOptions(lang)
    } catch {
      options = null
    }
  }
  const parsedStats = parseStatLines(lines)
  const statLineTexts = new Set(parsedStats.map((stat) => stat.raw))
  const { raw, weapon } = matchRivenWeapon(lines, statLineTexts, options)
  const fullText = lines.map((line) => line.text).join('\n')
  const rankMatch = /(?:等级|rank)\s*(\d{1,2})|(\d{1,2})\s*级/i.exec(fullText)
  const rawRank = rankMatch ? Number(rankMatch[1] ?? rankMatch[2]) : null
  const rank =
    rawRank !== null && Number.isFinite(rawRank) ? Math.max(0, Math.min(8, rawRank)) : null
  const polarityMatch = /\b(Madurai|Vazarin|Naramon|Zenurik|Unairu|Penjaga)\b/i.exec(fullText)
  return {
    weaponRaw: raw,
    weaponName: weapon ? (lang === 'en' ? weapon.nameEn || weapon.name : weapon.name) : null,
    weaponMatched: weapon !== null,
    polarity: polarityMatch ? polarityMatch[1]! : null,
    rank,
    stats: parsedStats.map((stat) => ({
      rawText: stat.raw,
      value: stat.value,
      name: matchRivenStatName(stat.name, options),
    })),
  }
}

export async function processAssistantCapture(
  capture: AssistantCapture,
  realm: AppRealm,
  lang: 'zh-CN' | 'en',
): Promise<AssistantResult> {
  const startedAt = performance.now()
  const lines = await recognizeImage(capture.dataUrl)
  const scene = detectScene(capture.mode, lines)
  const result: AssistantResult = {
    requestId: capture.requestId,
    scene,
    mode: capture.mode,
    capturedAt: capture.capturedAt,
    processedAt: new Date().toISOString(),
    durationMs: 0,
    sourceName: capture.sourceName,
    realm,
    ocrText: lines.map((line) => line.text).join('\n'),
    lines: lines.map<AssistantOcrLine>((line) => ({
      text: line.text,
      score: Math.round(line.score * 100) / 100,
      x: Math.round(line.x),
      y: Math.round(line.y),
      width: Math.round(line.width),
      height: Math.round(line.height),
    })),
  }
  if (scene === 'relic') {
    result.relic = { items: await collectRelicItems(capture, lines, realm, lang) }
  } else if (scene === 'riven') {
    result.riven = await collectRivenInfo(lines, lang, realm)
  } else if (lines.length === 0) {
    result.message = 'ocr-empty'
  }
  result.durationMs = Math.round(performance.now() - startedAt)
  return result
}

export function failedAssistantResult(capture: AssistantCapture, realm: AppRealm): AssistantResult {
  return {
    requestId: capture.requestId,
    scene: 'unknown',
    mode: capture.mode,
    capturedAt: capture.capturedAt,
    processedAt: new Date().toISOString(),
    durationMs: 0,
    sourceName: capture.sourceName,
    realm,
    ocrText: '',
    lines: [],
    message: 'ocr-failed',
  }
}
