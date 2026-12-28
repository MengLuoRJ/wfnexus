import { http } from '@/api/http'
import { getActiveRealm } from '@/lib/app-context'
import type { WorldStateLang } from '@/api/worldstate'
import type {
  RivenAnalyzeDto,
  RivenAnalyzeParams,
  RivenCustomBuffs,
  RivenLoadoutSelection,
  RivenOptionsDto,
  RivenRangeDto,
  RivenRangeParams,
} from '@wfnexus/api-schema/riven'
export type * from '@wfnexus/api-schema/riven'

function baseParams(lang: WorldStateLang): Record<string, string> {
  return { realm: getActiveRealm(), lang }
}

export async function fetchRivenOptions(lang: WorldStateLang): Promise<RivenOptionsDto> {
  const response = await http.get<RivenOptionsDto>('/api/v1/riven/options', {
    params: baseParams(lang),
  })
  return response.data
}

export async function fetchRivenRange(
  lang: WorldStateLang,
  params: RivenRangeParams,
): Promise<RivenRangeDto> {
  const query: Record<string, string> = {
    ...baseParams(lang),
    weapon: params.weapon,
    shape: params.shape,
    rank: String(params.rank),
  }
  if (params.pos.length) query.pos = params.pos.join(',')
  if (params.neg) query.neg = params.neg
  const response = await http.get<RivenRangeDto>('/api/v1/riven/range', {
    params: query,
  })
  return response.data
}

export function serializeRivenLoadout(selections: RivenLoadoutSelection[]): string {
  return selections
    .map((selection) => {
      const parts = [selection.id]
      if (selection.rank !== undefined || selection.stacks !== undefined) {
        parts.push(selection.rank !== undefined ? String(selection.rank) : '')
      }
      if (selection.stacks !== undefined) parts.push(String(selection.stacks))
      return parts.join(':')
    })
    .filter(Boolean)
    .join(',')
}

export function serializeRivenBuffs(buffs: RivenCustomBuffs): string {
  return Object.entries(buffs)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value) && value !== 0)
    .map(([key, value]) => `${key}:${value}`)
    .join(',')
}

export async function fetchRivenAnalyze(
  lang: WorldStateLang,
  params: RivenAnalyzeParams,
): Promise<RivenAnalyzeDto> {
  const query: Record<string, string> = {
    ...baseParams(lang),
    weapon: params.weapon,
    shape: params.shape,
    rank: String(params.rank),
  }
  if (params.pos.length) query.pos = params.pos.join(',')
  if (params.neg) query.neg = params.neg
  if (params.values) {
    const vals = Object.entries(params.values)
      .filter(([, value]) => Number.isFinite(value))
      .map(([key, value]) => `${key}:${value}`)
      .join(',')
    if (vals) query.vals = vals
  }
  if (params.loadout?.length) {
    const loadout = serializeRivenLoadout(params.loadout)
    if (loadout) query.loadout = loadout
  }
  if (params.customBuffs) {
    const buffs = serializeRivenBuffs(params.customBuffs)
    if (buffs) query.buffs = buffs
  }
  if (params.faction) query.faction = params.faction
  if (params.curseScoring) query.curse = params.curseScoring
  const response = await http.get<RivenAnalyzeDto>('/api/v1/riven/analyze', {
    params: query,
  })
  return response.data
}
