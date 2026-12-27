import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OVERRIDES_DIR } from '../config.js'

interface CnTermTable {
  source?: string
  entries: Array<[string, string, string, string]>
  frameCn: Record<string, string>
  questCn: Record<string, string>
}

const CN_TERMS = JSON.parse(
  readFileSync(join(OVERRIDES_DIR, 'cn', 'cn-terms.json'), 'utf8'),
) as CnTermTable

interface PrefixRule {
  key: string
  cn: string
}

const EXPLICIT_BY_LOWER = new Map<string, string>()
const EXPLICIT_BY_NORMALIZED = new Map<string, string>()
const PREFIX_RULES: PrefixRule[] = []

function normalizeLookup(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const PREFIX_BLACKLIST = /^(?:bo|ash|howl|koga)$/i

function addMapping(en: string, zh: string, cn: string, prefixRule: boolean): void {
  const origin = en.trim()
  const globalZh = zh.trim()
  const cnName = cn.trim()
  if (!cnName) return
  if (origin) {
    EXPLICIT_BY_LOWER.set(origin.toLowerCase(), cnName)
    const normalized = normalizeLookup(origin)
    if (normalized && !EXPLICIT_BY_NORMALIZED.has(normalized)) {
      EXPLICIT_BY_NORMALIZED.set(normalized, cnName)
    }
  }
  if (globalZh && globalZh.toLowerCase() !== origin.toLowerCase()) {
    EXPLICIT_BY_LOWER.set(globalZh.toLowerCase(), cnName)
    const normalized = normalizeLookup(globalZh)
    if (normalized && !EXPLICIT_BY_NORMALIZED.has(normalized)) {
      EXPLICIT_BY_NORMALIZED.set(normalized, cnName)
    }
  }
  if (prefixRule && origin && origin.length >= 2 && !PREFIX_BLACKLIST.test(origin)) {
    PREFIX_RULES.push({ key: origin, cn: cnName })
  }
  if (prefixRule && globalZh && globalZh.length >= 2 && globalZh.toLowerCase() !== origin.toLowerCase()) {
    PREFIX_RULES.push({ key: globalZh, cn: cnName })
  }
}

for (const [en, zh, cn, type] of CN_TERMS.entries ?? []) {
  addMapping(en, zh, cn, type === '武器' || type === '战甲' || type === '同伴' || type === '守护武器' || type === '登陆艇')
}
for (const [en, cn] of Object.entries(CN_TERMS.frameCn ?? {})) {
  addMapping(en, en, cn, true)
}
for (const [en, cn] of Object.entries(CN_TERMS.questCn ?? {})) {
  addMapping(en, en, cn, false)
}
// Deduplicate prefix rules (EN and global zh can normalize to the same key) and sort longest-first.
const seenPrefixKeys = new Set<string>()
const UNIQUE_PREFIX_RULES = PREFIX_RULES.filter((rule) => {
  const key = rule.key.toLowerCase()
  if (seenPrefixKeys.has(key)) return false
  seenPrefixKeys.add(key)
  return true
}).sort((a, b) => b.key.length - a.key.length)

function explicitLookup(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const exact = EXPLICIT_BY_LOWER.get(trimmed.toLowerCase())
  if (exact) return exact
  const normalized = normalizeLookup(trimmed)
  return normalized ? (EXPLICIT_BY_NORMALIZED.get(normalized) ?? null) : null
}

const LATIN_TEXT_REPLACEMENTS = new Map<string, string>()

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function addLatinTextReplacement(source: string, target: string): void {
  const key = source.trim().toLowerCase()
  if (!key || target.trim() === source.trim()) return
  if (!/^[a-z0-9][a-z0-9 .&'\-]*$/i.test(source.trim())) return
  if (!LATIN_TEXT_REPLACEMENTS.has(key)) LATIN_TEXT_REPLACEMENTS.set(key, target.trim())
}

for (const [en, cn] of Object.entries(CN_TERMS.frameCn ?? {})) {
  if (en && cn && cn !== en) addLatinTextReplacement(en, cn)
}
for (const [en, cn] of [
  ['Tauron', '陶荣'],
  ['Tau', '陶'],
  ['Sentient', '灵煞'],
  ['Corpus', '科普斯'],
  ['Grineer', '克隆尼'],
  ['Tenno', '天诺'],
  ['Helminth', '赫明斯'],
] as Array<[string, string]>) {
  addLatinTextReplacement(en, cn)
}

const LATIN_TEXT_KEYS = [...LATIN_TEXT_REPLACEMENTS.keys()].sort((a, b) => b.length - a.length)
const LATIN_TEXT_PATTERN = LATIN_TEXT_KEYS.length
  ? new RegExp(`(?<![A-Za-z0-9])(${LATIN_TEXT_KEYS.map(escapeRegExp).join('|')})(?![A-Za-z0-9])`, 'gi')
  : null

const TERM_REPLACEMENTS: Array<[string, string]> = [
  ['古纪', '丽斯'],
  ['前纪', '美索'],
  ['中纪', '尼奥'],
  ['后纪', '亚希'],
  ['亡魂', '红莲'],
]

export function applyCnTermReplacements(value: string): string {
  let next = value
  for (const [source, target] of TERM_REPLACEMENTS) {
    if (next.includes(source)) next = next.split(source).join(target)
  }
  return next
}

function applyPrefixRules(value: string): string | null {
  const lower = value.toLowerCase()
  for (const rule of UNIQUE_PREFIX_RULES) {
    if (lower.startsWith(`${rule.key.toLowerCase()} `)) {
      return `${rule.cn}${value.slice(rule.key.length)}`
    }
  }
  return null
}

function applyPrimeSuffix(value: string): string | null {
  const match = /^(.+?)\s+Prime$/i.exec(value.trim())
  if (!match) return null
  const base = match[1]!.trim()
  const baseCn = explicitLookup(base) ?? applyPrefixRules(base)
  if (!baseCn) return null
  return baseCn.startsWith('圣装') ? baseCn : `圣装${baseCn}`
}

function applyIncarnonSuffix(value: string): string | null {
  const match = /^(.+?)\s+Incarnon Genesis$/i.exec(value.trim())
  if (!match) return null
  const base = match[1]!.trim()
  const baseCn = explicitLookup(base) ?? applyPrefixRules(base)
  if (!baseCn) return null
  return baseCn.endsWith('灵化之源') ? baseCn : `${baseCn}灵化之源`
}

function applyCompositeRules(value: string): string | null {
  return applyIncarnonSuffix(value) ?? applyPrimeSuffix(value)
}

function mapExactLocalizedName(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return value
  const explicit = explicitLookup(trimmed)
  if (explicit) return explicit
  const composite = applyCompositeRules(trimmed)
  if (composite) return composite
  const chinesePrime = /^(.+?)\s+Prime(?:\s+(.+))?$/.exec(trimmed)
  if (chinesePrime) {
    const base = explicitLookup(chinesePrime[1]!) ?? chinesePrime[1]!
    const cnBase = base.startsWith('圣装') ? base : `圣装${base}`
    const rest = chinesePrime[2] ? ` ${chinesePrime[2]}` : ''
    return applyCnTermReplacements(`${cnBase}${rest}`)
  }
  if (/^Prime\s+/i.test(trimmed)) {
    return applyCnTermReplacements(`圣装${trimmed.replace(/^Prime\s+/i, '')}`)
  }
  const prefixed = applyPrefixRules(trimmed)
  if (prefixed) return applyCnTermReplacements(prefixed)
  return applyCnTermReplacements(trimmed)
}

/**
 * Deterministic CN text normalization applied on top of official Global zh text.
 * Explicit CN overrides in overrides/cn/cn-strings.json take precedence over this output.
 */
export function localizeCnText(value: string | null | undefined): string {
  if (!value) return ''
  let out = value
  if (LATIN_TEXT_PATTERN) {
    out = out.replace(LATIN_TEXT_PATTERN, (match) => {
      const replacement = LATIN_TEXT_REPLACEMENTS.get(match.toLowerCase())
      return replacement ?? match
    })
  }
  out = applyCnTermReplacements(out)
  out = out
    .replace(/([\u4e00-\u9fff])[ \t]+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/([\u4e00-\u9fff])[ \t]+(?=[，。；：！？、）】》])/g, '$1')
    .replace(/([（【《，。；：！？、])[ \t]+(?=[\u4e00-\u9fff])/g, '$1')
  return out.trim()
}

/**
 * Resolve CN name: explicit table lookup first (including explicit Prime/Incarnon rows),
 * then Prime/Incarnon suffix rules, then prefix rules and term replacements, then fallback.
 */
export function cnNameForEn(
  nameEn: string | null | undefined,
  fallbackZh?: string | null,
): string | null {
  const en = nameEn?.trim()
  const fallback = fallbackZh?.trim() || en || null
  if (!en) return fallback ? mapExactLocalizedName(fallback) : null
  const explicit = explicitLookup(en)
  if (explicit) return explicit
  const composite = applyCompositeRules(en)
  if (composite) return composite
  if (fallback && /[\u4e00-\u9fff]/.test(fallback)) {
    const mapped = explicitLookup(fallback)
    if (mapped) return mapped
  }
  const prefixed = applyPrefixRules(en)
  if (
    prefixed &&
    !(fallback && /[\u4e00-\u9fff]/.test(fallback) && /[A-Za-z]{3,}/.test(prefixed))
  ) {
    return applyCnTermReplacements(prefixed)
  }
  if (fallback) return mapExactLocalizedName(fallback)
  return applyCnTermReplacements(applyCompositeRules(en) ?? en)
}

/** Explicit table lookup only (used for CN coverage tests and diagnostics). */
export function explicitCnName(nameEn: string | null | undefined, fallbackZh?: string | null): string | null {
  const en = nameEn?.trim()
  if (en) {
    const hit = explicitLookup(en)
    if (hit) return hit
  }
  if (fallbackZh) return explicitLookup(fallbackZh)
  return null
}

export function cnCoverageStats(): {
  entries: number
  frameCn: number
  questCn: number
  prefixRules: number
} {
  return {
    entries: CN_TERMS.entries?.length ?? 0,
    frameCn: Object.keys(CN_TERMS.frameCn ?? {}).length,
    questCn: Object.keys(CN_TERMS.questCn ?? {}).length,
    prefixRules: UNIQUE_PREFIX_RULES.length,
  }
}
