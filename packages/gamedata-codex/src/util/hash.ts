import { createHash } from 'node:crypto'

function slugFromUniqueName(uniqueName: string): string {
  const leaf = uniqueName.split('/').pop() ?? 'entry'
  return leaf
    .replace(/\.[^.]+$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
}

/**
 * Deterministic external id derived from the canonical (official-first) uniqueName.
 * Matches the hashId format previously used by WFNexus build scripts so existing
 * item/mod/resource/codex ids stay stable after migration.
 */
export function hashId(prefix: string, uniqueName: string): string {
  const digest = createHash('sha1').update(uniqueName).digest('hex').slice(0, 8)
  return `${prefix}-${slugFromUniqueName(uniqueName) || 'entry'}-${digest}`
}

export function sha1Hex(value: string, length = 40): string {
  return createHash('sha1').update(value).digest('hex').slice(0, length)
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}
