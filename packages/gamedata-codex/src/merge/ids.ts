import type { IdMap } from '../types.js'

export interface IdMapInput {
  id: string
  uniqueName?: string | null
  legacyIds?: string[]
}

export function buildIdMap(inputs: IdMapInput[], generatedAt: string): IdMap {
  const uniqueNameById: Record<string, string> = {}
  const legacyIdMap: Record<string, string> = {}
  for (const input of inputs) {
    if (typeof input.uniqueName === 'string' && input.uniqueName) {
      uniqueNameById[input.id] = input.uniqueName
    }
    for (const legacy of input.legacyIds ?? []) {
      if (legacy && legacy !== input.id) legacyIdMap[legacy] = input.id
    }
  }
  return { generatedAt, uniqueNameById, legacyIdMap }
}

export function mergeIdMaps(generatedAt: string, maps: IdMap[]): IdMap {
  return {
    generatedAt,
    uniqueNameById: Object.assign({}, ...maps.map((map) => map.uniqueNameById)),
    legacyIdMap: Object.assign({}, ...maps.map((map) => map.legacyIdMap)),
  }
}
