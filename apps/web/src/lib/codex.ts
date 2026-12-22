import type { CodexCategory } from '@/api/codex'

export const CODEX_CATEGORY_KEYS = [
  'enemies',
  'fish',
  'conservation',
  'objects',
  'lore',
  'quests',
] as const satisfies readonly CodexCategory[]

export const CODEX_PAGE_SIZE = 48
export const CODEX_DROPS_PAGE_SIZE = 10
export const MAX_SCANNED_COUNT = 9999

export type CodexRouteName =
  | 'codex-enemies'
  | 'codex-fish'
  | 'codex-conservation'
  | 'codex-objects'
  | 'codex-lore'
  | 'codex-quests'

export const CODEX_CATEGORY_ROUTES: Record<CodexCategory, CodexRouteName> = {
  enemies: 'codex-enemies',
  fish: 'codex-fish',
  conservation: 'codex-conservation',
  objects: 'codex-objects',
  lore: 'codex-lore',
  quests: 'codex-quests',
}

export const CODEX_CATEGORY_ICONS: Record<CodexCategory, string> = {
  enemies: 'i-lucide-swords',
  fish: 'i-lucide-fish',
  conservation: 'i-lucide-bird',
  objects: 'i-lucide-box',
  lore: 'i-lucide-book-open-text',
  quests: 'i-lucide-scroll-text',
}

export function isCodexRouteName(name: unknown): name is CodexRouteName {
  return (
    typeof name === 'string' &&
    (Object.values(CODEX_CATEGORY_ROUTES) as string[]).includes(name)
  )
}

export function parseScannedCount(value: number): number | null {
  if (!Number.isFinite(value)) return null
  const rounded = Math.trunc(value)
  if (rounded < 0 || rounded > MAX_SCANNED_COUNT) return null
  return rounded
}

export function clampScannedCount(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(MAX_SCANNED_COUNT, Math.max(0, Math.trunc(value)))
}

export function formatResistanceModifier(modifier: number): string {
  if (!Number.isFinite(modifier)) return '—'
  const percent = Math.round(modifier * 1000) / 10
  return `${percent}%`
}
