export function cleanText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function cleanPlace(value: unknown): string {
  return cleanText(String(value ?? ''))
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeName(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function roundChance(value: number): number {
  return Math.round(value * 100) / 100
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function humanizeVariant(uniqueName: string): string {
  return (uniqueName.split('/').pop() ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Official zh exports occasionally append "(英文：...)" to weapon names.
 * Strip that annotation for display names.
 */
export function cleanOfficialName(value: unknown): string {
  return cleanText(value)
    .replace(/^<[^>]+>\s*/, '')
    .trim()
}

export function cleanOfficialZhName(value: unknown): string {
  return cleanOfficialName(value)
    .replace(/\s*[（(]\s*英文\s*[:：].*?[）)]\s*$/u, '')
    .trim()
}

export function cleanOfficialZhDescription(value: unknown): string {
  return cleanText(value)
    .replace(/^[（(]\s*英文\s*[:：].*?[）)]\s*/u, '')
    .trim()
}

export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function stripHtml(value: string): string {
  return decodeHtmlEntities(value.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}
