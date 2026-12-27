import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OVERRIDES_DIR } from '../config.js'

export interface CnAbilityStrings {
  nameCn?: string
  descriptionCn?: string
}

export interface CnEntityStrings {
  descriptionCn?: string
  passiveCn?: string
  abilities?: CnAbilityStrings[]
  effectsCn?: string[]
}

interface CnStringsTable {
  source?: string
  items?: Record<string, CnEntityStrings>
  mods?: Record<string, CnEntityStrings>
  resources?: Record<string, CnEntityStrings>
}

const CN_STRINGS = JSON.parse(
  readFileSync(join(OVERRIDES_DIR, 'cn', 'cn-strings.json'), 'utf8'),
) as CnStringsTable

export function cnEntityStrings(
  kind: 'items' | 'mods' | 'resources',
  uniqueName: string,
): CnEntityStrings | undefined {
  return CN_STRINGS[kind]?.[uniqueName]
}

export function cnStringsCoverage(): { items: number; mods: number; resources: number } {
  return {
    items: Object.keys(CN_STRINGS.items ?? {}).length,
    mods: Object.keys(CN_STRINGS.mods ?? {}).length,
    resources: Object.keys(CN_STRINGS.resources ?? {}).length,
  }
}
