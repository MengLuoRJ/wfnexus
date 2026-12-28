import type { DropEntityRef } from '@/api/database'
import { rarityColor, type RarityColor } from '@/lib/relics'

export const ITEM_CATEGORY_KEYS = [
  'warframes',
  'primary',
  'secondary',
  'melee',
  'companions',
  'archwing',
  'arcanes',
  'gear',
] as const

export const ARSENAL_ITEM_CATEGORY_KEYS = [
  'warframes',
  'primary',
  'secondary',
  'melee',
  'companions',
] as const

export const ARSENAL_WEAPON_CATEGORY_KEYS = ['primary', 'secondary', 'melee'] as const

export function isArsenalCategory(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    (ARSENAL_ITEM_CATEGORY_KEYS as readonly string[]).includes(value)
  )
}

export const ITEM_PAGE_SIZE = 48
export const MOD_PAGE_SIZE = 48
export const RESOURCE_PAGE_SIZE = 48
export const DROP_GROUP_PREVIEW_LIMIT = 12
export const ENTITY_DROPS_PAGE_SIZE = 10

export function isItemCategory(value: unknown): value is string {
  return typeof value === 'string' && (ITEM_CATEGORY_KEYS as readonly string[]).includes(value)
}

export function parsePageQuery(value: unknown, fallback = 1): number {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return fallback
  const page = Number(value)
  return Number.isSafeInteger(page) ? page : fallback
}

export function normalizeOptionalQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export function formatDropChance(value: number): string {
  if (!Number.isFinite(value)) return '0%'
  const rounded = Math.round(value * 100) / 100
  return `${rounded}%`
}

export function dropRarityColor(rarityKey: string): RarityColor {
  return rarityColor(rarityKey)
}

export interface EntityLinkTarget {
  name: 'codex-item-detail' | 'codex-resource-detail' | 'codex-mod-detail'
  params: { id: string }
}

export function entityLinkTarget(entity: DropEntityRef): EntityLinkTarget {
  switch (entity.kind) {
    case 'item':
      return { name: 'codex-item-detail', params: { id: entity.id } }
    case 'mod':
      return { name: 'codex-mod-detail', params: { id: entity.id } }
    case 'resource':
      return { name: 'codex-resource-detail', params: { id: entity.id } }
  }
}

export function totalFacetCount(facets: { count: number }[]): number {
  return facets.reduce((sum, facet) => sum + facet.count, 0)
}

export function pageCountFor(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}
