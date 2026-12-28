import { marked } from 'marked'
import DOMPurify from 'dompurify'
import privacyEn from '@/content/legal/en-US/privacy.md?raw'
import termsEn from '@/content/legal/en-US/terms.md?raw'
import privacyZh from '@/content/legal/zh-CN/privacy.md?raw'
import termsZh from '@/content/legal/zh-CN/terms.md?raw'

export type LegalSlug = 'privacy' | 'terms'
export type LegalLocale = 'zh-CN' | 'en-US'

export interface LegalFrontmatter {
  title: string
  description: string
  order: number
  version: string
  updated: string
  effectiveDate: string
}

export interface LegalTocItem {
  id: string
  text: string
  depth: number
}

export interface LegalDoc extends LegalFrontmatter {
  slug: LegalSlug
  locale: LegalLocale
  html: string
  toc: LegalTocItem[]
}

export interface LegalDocResult {
  doc: LegalDoc | null
  requestedLocale: LegalLocale
  actualLocale: LegalLocale
  isFallback: boolean
  available: LegalLocale[]
}

const LEGAL_LOCALES: LegalLocale[] = ['zh-CN', 'en-US']

const LEGAL_SOURCES: Record<LegalLocale, Record<LegalSlug, string>> = {
  'zh-CN': { privacy: privacyZh, terms: termsZh },
  'en-US': { privacy: privacyEn, terms: termsEn },
}

const docCache = new Map<string, LegalDoc>()

export function resolveLegalLocale(locale: string): LegalLocale {
  return locale.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

function unquote(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

export function parseLegalFrontmatter(raw: string): { meta: LegalFrontmatter; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw)
  if (!match) throw new Error('Legal document is missing frontmatter')

  const fields: Record<string, string> = {}
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1)
    fields[key] = unquote(value)
  }

  const required = (key: string): string => {
    const value = fields[key]
    if (!value) throw new Error(`Legal document frontmatter is missing "${key}"`)
    return value
  }

  return {
    meta: {
      title: required('title'),
      description: required('description'),
      order: Number(fields.order ?? 0),
      version: required('version'),
      updated: required('updated'),
      effectiveDate: required('effectiveDate'),
    },
    body: match[2] ?? '',
  }
}

function slugifyHeading(text: string): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'section'
}

export function renderLegalMarkdown(markdown: string): { html: string; toc: LegalTocItem[] } {
  const parsed = marked.parse(markdown, { gfm: true, async: false }) as string
  const sanitized = DOMPurify.sanitize(parsed, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
    FORBID_ATTR: ['style'],
    RETURN_DOM_FRAGMENT: true,
  })
  const toc: LegalTocItem[] = []
  const seen = new Map<string, number>()

  const container = document.createElement('div')
  if (sanitized) container.append(sanitized)

  for (const heading of container.querySelectorAll('h2, h3')) {
    const text = (heading.textContent ?? '').trim()
    const depth = Number(heading.tagName.slice(1))
    const base = slugifyHeading(text)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    const id = count === 0 ? base : `${base}-${count + 1}`
    heading.id = id
    toc.push({ id, text, depth })
  }

  for (const table of container.querySelectorAll('table')) {
    const wrapper = document.createElement('div')
    wrapper.className = 'legal-table-wrap'
    table.replaceWith(wrapper)
    wrapper.append(table)
  }

  return { html: container.innerHTML, toc }
}

export function getLegalDoc(slug: LegalSlug, locale: string): LegalDocResult {
  const requestedLocale = resolveLegalLocale(locale)
  const available = LEGAL_LOCALES.filter((candidate) => LEGAL_SOURCES[candidate][slug]?.trim())
  const actualLocale = available.includes(requestedLocale)
    ? requestedLocale
    : (available.find((candidate) => candidate === 'zh-CN') ?? available[0])

  if (!actualLocale) {
    return { doc: null, requestedLocale, actualLocale: requestedLocale, isFallback: false, available }
  }

  const cacheKey = `${actualLocale}:${slug}`
  let doc = docCache.get(cacheKey)
  if (!doc) {
    const raw = LEGAL_SOURCES[actualLocale][slug]
    const { meta, body } = parseLegalFrontmatter(raw)
    const { html, toc } = renderLegalMarkdown(body)
    doc = { ...meta, slug, locale: actualLocale, html, toc }
    docCache.set(cacheKey, doc)
  }

  return {
    doc,
    requestedLocale,
    actualLocale,
    isFallback: actualLocale !== requestedLocale,
    available,
  }
}

export function formatLegalDate(value: string, locale: LegalLocale): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
