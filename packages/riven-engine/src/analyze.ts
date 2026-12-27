import type {
  RivenAnalyzeRequest,
  RivenAnalyzeResult,
  RivenAnalyzedStat,
  RivenClass,
  RivenCurseScoring,
  RivenData,
  RivenEffectiveComparison,
  RivenLoadoutSelection,
  RivenMetricsResult,
  RivenQualitySummary,
  RivenSign,
  RivenStatDef,
  RivenWarning,
  RivenWeaponDef,
} from './types'
import {
  curseScoringDefault,
  eligibilityOf,
  formatDisplay,
  qualityGradeFor,
  quirks,
  rangeValue,
  resolveRivenConfig,
} from './engine'
import {
  FACTION_STAT_IDS,
  addModifiers,
  applyRivenStatValue,
  buildMetricBands,
  cloneModifiers,
  computeEffectiveStats,
  emptyModifiers,
  enumerateRivenEndpointModifiers,
  hasNonZeroCustomBuffs,
  isDirectMetricStat,
  resolveLoadout,
  type RivenEndpointEntry,
} from './damage'

interface AnalyzedEntry {
  stat: RivenStatDef
  sign: RivenSign
  analyzed: RivenAnalyzedStat
}

function resolveStatValue(
  data: RivenData,
  weapon: RivenWeaponDef,
  stat: RivenStatDef,
  sign: RivenSign,
  request: RivenAnalyzeRequest,
  config: { shape: RivenData['shapes'][number]; rank: number },
  curseScoring: RivenCurseScoring,
): RivenAnalyzedStat {
  const cls = weapon.rivenClass
  const range = rangeValue(stat, cls, config.shape, sign, config.rank, data.disposition)
  const raw = request.values?.[stat.id]
  let value: number
  let valueSource: RivenAnalyzedStat['valueSource']
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw < range.lo) {
      value = range.lo
      valueSource = 'clamped'
    } else if (raw > range.hi) {
      value = range.hi
      valueSource = 'clamped'
    } else {
      value = raw
      valueSource = 'input'
    }
  } else {
    value = range.hi
    valueSource = 'default'
  }
  const span = range.to - range.from
  const u = span === 0 ? 0.5 : Math.min(1, Math.max(0, (value - range.from) / span))
  const rollPct = (u - 0.5) * 20
  const qualityPct = sign === '-' && curseScoring === 'mild' ? -rollPct : rollPct
  return {
    statId: stat.id,
    sign,
    range,
    value,
    valueText: formatDisplay(stat, value),
    valueSource,
    u,
    rollPct,
    qualityPct,
    grade: qualityGradeFor(qualityPct, data.rules),
    quirks: quirks(stat, cls, weapon.isBow),
    eligibility: eligibilityOf(stat.id, weapon.ips),
    notModeled: !isDirectMetricStat(stat.id),
  }
}

function summarizeQuality(entries: AnalyzedEntry[], curseScoring: RivenCurseScoring, data: RivenData): RivenQualitySummary {
  if (entries.length === 0) {
    return { overallPct: null, overallGrade: null, curseScoring }
  }
  const total = entries.reduce((sum, entry) => sum + entry.analyzed.qualityPct, 0)
  const overallPct = total / entries.length
  return {
    overallPct,
    overallGrade: qualityGradeFor(overallPct, data.rules),
    curseScoring,
  }
}

function endpointEntries(entries: AnalyzedEntry[]): RivenEndpointEntry[] {
  return entries.map((entry) => {
    const { lo, hi } = entry.analyzed.range
    return {
      stat: entry.stat,
      endpoints: lo === hi ? [lo] : [lo, hi],
    }
  })
}

function buildRivenModifiers(entries: AnalyzedEntry[], weapon: RivenWeaponDef) {
  const mods = emptyModifiers()
  for (const entry of entries) {
    applyRivenStatValue(mods, entry.stat, entry.analyzed.value, weapon)
  }
  return mods
}

function factionWarnings(entries: AnalyzedEntry[], request: RivenAnalyzeRequest): RivenWarning[] {
  if (request.faction) return []
  const warnings: RivenWarning[] = []
  for (const entry of entries) {
    if (FACTION_STAT_IDS.has(entry.stat.id)) {
      warnings.push({ code: 'faction-target-not-selected', statId: entry.stat.id })
    }
  }
  return warnings
}

function unsupportedMetrics(weapon: RivenWeaponDef, kind: 'gun' | 'melee'): RivenMetricsResult {
  return {
    supported: false,
    unsupportedReason: weapon.scoreUnsupportedReason ?? 'no-base-stats',
    kind,
    bare: [],
  }
}

export function analyzeRiven(data: RivenData, request: RivenAnalyzeRequest): RivenAnalyzeResult {
  const config = resolveRivenConfig(data, {
    weapon: request.weapon,
    shape: request.shape,
    rank: request.rank,
    pos: request.pos,
    neg: request.neg,
  })
  const { weapon, shape, rank } = config
  const curseScoring = request.curseScoring ?? curseScoringDefault(data.rules)

  const positives = config.positives.map((stat) =>
    resolveStatValue(data, weapon, stat, '+', request, { shape, rank }, curseScoring),
  )
  const negative = config.negative
    ? resolveStatValue(data, weapon, config.negative, '-', request, { shape, rank }, curseScoring)
    : null

  const entries: AnalyzedEntry[] = config.positives.map((stat, index) => ({
    stat,
    sign: '+',
    analyzed: positives[index]!,
  }))
  if (config.negative && negative) {
    entries.push({ stat: config.negative, sign: '-', analyzed: negative })
  }

  const quality = summarizeQuality(entries, curseScoring, data)
  const notModeledStats = entries.filter((entry) => entry.analyzed.notModeled).map((entry) => entry.stat.id)
  const warnings: RivenWarning[] = []
  warnings.push(...factionWarnings(entries, request))

  const loadoutSelections: RivenLoadoutSelection[] = request.loadout ?? []
  const resolvedLoadout = resolveLoadout(data, weapon, loadoutSelections, request.customBuffs)
  warnings.push(...resolvedLoadout.warnings)

  const hasLoadout =
    loadoutSelections.length > 0 || hasNonZeroCustomBuffs(request.customBuffs) || Boolean(request.faction)
  const kind: 'gun' | 'melee' = weapon.rivenClass === 'melee' ? 'melee' : 'gun'

  const baseStats = weapon.baseStats
  const supported = Boolean(baseStats && weapon.scoreSupported !== false)
  if (!baseStats || !supported) {
    warnings.unshift({ code: 'unsupported-base-stats' })
    return {
      weaponId: weapon.id,
      rivenClass: weapon.rivenClass,
      shape,
      rank,
      positives,
      negative,
      quality,
      metrics: unsupportedMetrics(weapon, kind),
      effective: { base: null, current: null },
      loadoutApplied: resolvedLoadout.applied,
      notModeledStats,
      warnings,
    }
  }

  const rivenMods = buildRivenModifiers(entries, weapon)
  const endpointCombos = enumerateRivenEndpointModifiers(endpointEntries(entries), weapon)

  const baseEff = computeEffectiveStats(baseStats, weapon, emptyModifiers(), { applyFaction: false })
  const currentEff = computeEffectiveStats(baseStats, weapon, rivenMods, { applyFaction: false })
  const endpointEffs = endpointCombos.map((mods) =>
    computeEffectiveStats(baseStats, weapon, mods, { applyFaction: false }),
  )
  const bareBands = buildMetricBands(kind, baseEff, currentEff, endpointEffs)

  const metrics: RivenMetricsResult = {
    supported: true,
    unsupportedReason: null,
    kind,
    bare: bareBands,
  }
  const effective: RivenEffectiveComparison = {
    base: baseEff,
    current: currentEff,
  }

  if (hasLoadout) {
    const faction = request.faction ?? null
    const loadoutBaseEff = computeEffectiveStats(baseStats, weapon, resolvedLoadout.mods, {
      faction,
      applyFaction: true,
    })
    const loadoutCurrentMods = cloneModifiers(resolvedLoadout.mods)
    addModifiers(loadoutCurrentMods, rivenMods)
    const loadoutCurrentEff = computeEffectiveStats(baseStats, weapon, loadoutCurrentMods, {
      faction,
      applyFaction: true,
    })
    const loadoutEndpointEffs = endpointCombos.map((rivenCombo) => {
      const combined = cloneModifiers(resolvedLoadout.mods)
      addModifiers(combined, rivenCombo)
      return computeEffectiveStats(baseStats, weapon, combined, { faction, applyFaction: true })
    })
    metrics.loadout = buildMetricBands(kind, loadoutBaseEff, loadoutCurrentEff, loadoutEndpointEffs)
    effective.loadoutBase = loadoutBaseEff
    effective.loadoutCurrent = loadoutCurrentEff
  }

  return {
    weaponId: weapon.id,
    rivenClass: weapon.rivenClass as RivenClass,
    shape,
    rank,
    positives,
    negative,
    quality,
    metrics,
    effective,
    loadoutApplied: resolvedLoadout.applied,
    notModeledStats,
    warnings,
  }
}
