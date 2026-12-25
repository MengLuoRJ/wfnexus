import type { RouteLocationRaw } from 'vue-router'
import {
  getCommunityErrorInfo,
  type CommunityBuildSummaryDto,
  type CommunityBuildValidationError,
  type CommunityLoadout,
  type CommunityLoadoutSlot,
  type CommunityTargetKind,
  type SimulatorArcaneDto,
  type SimulatorModDto,
  type SimulatorSlotDto,
  type SimulatorTargetDto,
} from '@/api/community'

export const SIMULATOR_BASE_CAPACITY = 30

export const SELECTABLE_POLARITIES = [
  'none',
  'madurai',
  'vazarin',
  'naramon',
  'zenurik',
  'unairu',
  'penjaga',
  'umbra',
  'omni',
] as const

export const MODIFIER_LABEL_MAP: Record<string, string> = {
  health: 'healthPct',
  生命值: 'healthPct',
  'shield capacity': 'shieldPct',
  shields: 'shieldPct',
  shield: 'shieldPct',
  护盾容量: 'shieldPct',
  护盾: 'shieldPct',
  armor: 'armorPct',
  护甲: 'armorPct',
  'energy max': 'energyPct',
  'energy capacity': 'energyPct',
  energy: 'energyPct',
  最大能量: 'energyPct',
  能量: 'energyPct',
  'ability strength': 'abilityStrengthPct',
  'power strength': 'abilityStrengthPct',
  技能强度: 'abilityStrengthPct',
  'ability duration': 'abilityDurationPct',
  技能持续时间: 'abilityDurationPct',
  'ability efficiency': 'abilityEfficiencyPct',
  技能效率: 'abilityEfficiencyPct',
  'ability range': 'abilityRangePct',
  技能范围: 'abilityRangePct',
  'sprint boost': 'sprintPct',
  'sprint speed': 'sprintPct',
  冲刺速度: 'sprintPct',
  'casting speed': 'castSpeedPct',
  施放速度: 'castSpeedPct',
  damage: 'damagePct',
  'melee damage': 'damagePct',
  'rifle damage': 'damagePct',
  'shotgun damage': 'damagePct',
  'pistol damage': 'damagePct',
  'attack damage': 'damagePct',
  伤害: 'damagePct',
  近战伤害: 'damagePct',
  步枪伤害: 'damagePct',
  霰弹枪伤害: 'damagePct',
  手枪伤害: 'damagePct',
  攻击伤害: 'damagePct',
  'critical chance': 'critChancePct',
  'critical hit chance': 'critChancePct',
  暴击几率: 'critChancePct',
  'critical damage': 'critDamagePct',
  'critical multiplier': 'critDamagePct',
  暴击伤害: 'critDamagePct',
  'fire rate': 'fireRatePct',
  'attack speed': 'fireRatePct',
  射速: 'fireRatePct',
  攻击速度: 'fireRatePct',
  multishot: 'multishotPct',
  多重射击: 'multishotPct',
  'status chance': 'statusChancePct',
  触发几率: 'statusChancePct',
  'magazine capacity': 'magazinePct',
  弹匣容量: 'magazinePct',
  'reload speed': 'reloadSpeedPct',
  装填速度: 'reloadSpeedPct',
  accuracy: 'accuracyPct',
  精准度: 'accuracyPct',
  impact: 'impactPct',
  冲击伤害: 'impactPct',
  puncture: 'puncturePct',
  穿刺伤害: 'puncturePct',
  slash: 'slashPct',
  切割伤害: 'slashPct',
  heat: 'heatPct',
  火焰伤害: 'heatPct',
  cold: 'coldPct',
  冰冻伤害: 'coldPct',
  electricity: 'electricityPct',
  电击伤害: 'electricityPct',
  toxin: 'toxinPct',
  毒素伤害: 'toxinPct',
  blast: 'blastPct',
  爆炸伤害: 'blastPct',
  radiation: 'radiationPct',
  辐射伤害: 'radiationPct',
  gas: 'gasPct',
  毒气伤害: 'gasPct',
  magnetic: 'magneticPct',
  磁力伤害: 'magneticPct',
  viral: 'viralPct',
  病毒伤害: 'viralPct',
  corrosive: 'corrosivePct',
  腐蚀伤害: 'corrosivePct',
  void: 'voidPct',
  虚空伤害: 'voidPct',
  tau: 'tauPct',
  'tau 伤害': 'tauPct',
  true: 'truePct',
  真实伤害: 'truePct',
}

const ELEMENT_KEYS = [
  'heat',
  'cold',
  'electricity',
  'toxin',
  'blast',
  'radiation',
  'gas',
  'magnetic',
  'viral',
  'corrosive',
  'void',
  'tau',
  'true',
] as const

const PHYSICAL_KEYS = new Set(['impact', 'puncture', 'slash'])

const POLARITY_COLORS: Record<string, string> = {
  madurai: '#e5484d',
  vazarin: '#3fb950',
  naramon: '#4c9aff',
  zenurik: '#e3b341',
  unairu: '#f0883e',
  penjaga: '#39c5bb',
  umbra: '#a371f7',
  aura: '#ffd866',
  universal: '#d0d7de',
  none: '#6e7681',
  omni: '#f2f2f2',
}

export function polarityColor(polarity: string | null | undefined): string {
  return POLARITY_COLORS[polarity ?? 'none'] ?? '#6e7681'
}

export function parseModifierLine(line: string): { stat: string; value: number } | null {
  const match = /^([+-])(\d+(?:\.\d+)?)%\s+(.+)$/.exec(line.trim())
  if (!match) return null
  const sign = match[1] === '-' ? -1 : 1
  const amount = Number(match[2])
  if (!Number.isFinite(amount)) return null
  const label = (match[3] ?? '')
    .trim()
    .replace(/\s*[（(][^）)]*[）)]\s*$/, '')
    .replace(/[.!。]+$/, '')
    .trim()
    .toLowerCase()
  const stat = MODIFIER_LABEL_MAP[label]
  if (!stat) return null
  return { stat, value: sign * amount }
}

export function isSelectablePolarity(polarity: string): boolean {
  return (SELECTABLE_POLARITIES as readonly string[]).includes(polarity)
}

export function polarityMatches(slotPolarity: string, modPolarity: string | null): boolean {
  if (!modPolarity) return true
  if (['none', 'universal', 'aura'].includes(modPolarity)) return true
  return slotPolarity === modPolarity
}

export function isModAllowedInSlot(mod: SimulatorModDto, slot: SimulatorSlotDto): boolean {
  if (slot.kind === 'aura') return mod.slotClass === 'aura'
  if (slot.kind === 'stance') return mod.slotClass === 'stance'
  if (slot.kind === 'normal') return mod.slotClass === 'normal'
  if (slot.kind === 'exilus') return mod.isExilus
  if (slot.kind === 'connector') return mod.slotClass === 'connector'
  return false
}

export function getModsForSlot(target: SimulatorTargetDto, slot: SimulatorSlotDto): SimulatorModDto[] {
  return target.mods.filter((mod) => isModAllowedInSlot(mod, slot))
}

export function findMod(target: SimulatorTargetDto, modId: string | null): SimulatorModDto | null {
  if (!modId) return null
  return target.mods.find((mod) => mod.id === modId) ?? null
}

export function findArcane(
  target: SimulatorTargetDto,
  arcaneId: string | null,
): SimulatorArcaneDto | null {
  if (!arcaneId) return null
  return target.arcanes.find((arcane) => arcane.id === arcaneId) ?? null
}

export function normalizeAndValidateLoadout(
  target: SimulatorTargetDto,
  input: CommunityLoadout | undefined,
): { loadout: CommunityLoadout; errors: CommunityBuildValidationError[] } {
  const errors: CommunityBuildValidationError[] = []
  const slotByKey = new Map(target.slots.map((slot) => [slot.key, slot]))
  const modById = new Map(target.mods.map((mod) => [mod.id, mod]))
  const arcaneById = new Map(target.arcanes.map((arcane) => [arcane.id, arcane]))
  const provided = new Map<string, CommunityLoadoutSlot>()

  for (const rawSlot of input?.slots ?? []) {
    if (!slotByKey.has(rawSlot.slotKey)) {
      errors.push({
        slotKey: rawSlot.slotKey,
        code: 'UNKNOWN_SLOT',
        message: `Unknown slot: ${rawSlot.slotKey}`,
      })
      continue
    }
    if (provided.has(rawSlot.slotKey)) {
      errors.push({
        slotKey: rawSlot.slotKey,
        code: 'DUPLICATE_SLOT',
        message: `Duplicate slot: ${rawSlot.slotKey}`,
      })
      continue
    }
    provided.set(rawSlot.slotKey, rawSlot)
  }

  const normalizedSlots: CommunityLoadoutSlot[] = []
  const seenMods = new Set<string>()
  const seenArcanes = new Set<string>()

  for (const slot of target.slots) {
    const rawSlot = provided.get(slot.key)
    if (slot.kind === 'arcane') {
      const modId = rawSlot?.modId ?? null
      if (!modId) {
        normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity: 'none' })
        continue
      }
      const arcane = arcaneById.get(modId)
      if (!arcane) {
        errors.push({
          slotKey: slot.key,
          code: 'ARCANE_NOT_COMPATIBLE',
          message: `Arcane is not compatible with this slot: ${modId}`,
        })
        normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity: 'none' })
        continue
      }
      if (seenArcanes.has(modId)) {
        errors.push({
          slotKey: slot.key,
          code: 'DUPLICATE_ARCANE',
          message: `Arcane is equipped more than once: ${modId}`,
        })
      }
      seenArcanes.add(modId)
      let rank = rawSlot?.rank ?? 0
      if (!Number.isInteger(rank) || rank < 0 || rank > arcane.maxRank) {
        errors.push({
          slotKey: slot.key,
          code: 'INVALID_RANK',
          message: `Arcane rank must be between 0 and ${arcane.maxRank}.`,
        })
        rank = Math.min(Math.max(0, Number.isFinite(rank) ? Math.trunc(rank) : 0), arcane.maxRank)
      }
      normalizedSlots.push({ slotKey: slot.key, modId, rank, polarity: 'none' })
      continue
    }

    let polarity = rawSlot?.polarity ?? slot.initialPolarity ?? 'none'
    if (!isSelectablePolarity(polarity)) {
      errors.push({
        slotKey: slot.key,
        code: 'INVALID_POLARITY',
        message: `Unsupported polarity: ${polarity}`,
      })
      polarity = slot.initialPolarity || 'none'
    }
    const modId = rawSlot?.modId ?? null
    if (!modId) {
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    const mod = modById.get(modId)
    if (!mod) {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_COMPATIBLE',
        message: `Mod is not compatible with this target: ${modId}`,
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (slot.kind === 'aura' && mod.slotClass !== 'aura') {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_COMPATIBLE',
        message: 'Only Aura mods can be placed in the aura slot.',
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (slot.kind === 'stance' && mod.slotClass !== 'stance') {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_COMPATIBLE',
        message: 'Only Stance mods can be placed in the stance slot.',
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (slot.kind === 'connector' && mod.slotClass !== 'connector') {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_COMPATIBLE',
        message: 'Only connector/posture mods can be placed in the connector slot.',
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (slot.kind === 'normal' && mod.slotClass !== 'normal') {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_COMPATIBLE',
        message: 'Aura and stance mods cannot be placed in normal slots.',
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (slot.kind === 'exilus' && !mod.isExilus) {
      errors.push({
        slotKey: slot.key,
        code: 'MOD_NOT_EXILUS',
        message: 'Only Exilus-compatible mods can be placed in the exilus slot.',
      })
      normalizedSlots.push({ slotKey: slot.key, modId: null, rank: 0, polarity })
      continue
    }
    if (seenMods.has(modId)) {
      errors.push({
        slotKey: slot.key,
        code: 'DUPLICATE_MOD',
        message: `Mod is equipped more than once: ${modId}`,
      })
    }
    seenMods.add(modId)
    let rank = rawSlot?.rank ?? 0
    if (!Number.isInteger(rank) || rank < 0 || rank > mod.fusionLimit) {
      errors.push({
        slotKey: slot.key,
        code: 'INVALID_RANK',
        message: `Mod rank must be between 0 and ${mod.fusionLimit}.`,
      })
      rank = Math.min(Math.max(0, Number.isFinite(rank) ? Math.trunc(rank) : 0), mod.fusionLimit)
    }
    normalizedSlots.push({ slotKey: slot.key, modId, rank, polarity })
  }

  const loadout: CommunityLoadout = { slots: normalizedSlots }
  const summary = summarizeLoadout(target, loadout)
  if (summary.capacityUsed > summary.capacityMax) {
    errors.push({
      slotKey: null,
      code: 'INSUFFICIENT_CAPACITY',
      message: `Capacity exceeded: ${summary.capacityUsed}/${summary.capacityMax}.`,
    })
  }
  return { loadout, errors }
}

export function normalizeLoadout(
  target: SimulatorTargetDto,
  input?: CommunityLoadout | undefined,
): CommunityLoadout {
  return normalizeAndValidateLoadout(target, input).loadout
}

export function summarizeLoadout(
  target: SimulatorTargetDto,
  loadout: CommunityLoadout,
): CommunityBuildSummaryDto {
  const slotByKey = new Map(target.slots.map((slot) => [slot.key, slot]))
  const modById = new Map(target.mods.map((mod) => [mod.id, mod]))
  const arcaneById = new Map(target.arcanes.map((arcane) => [arcane.id, arcane]))
  let modCount = 0
  let arcaneCount = 0
  let capacityUsed = 0
  let capacityBonus = 0
  let formaCount = 0

  for (const slot of loadout.slots) {
    const configSlot = slotByKey.get(slot.slotKey)
    if (!configSlot) continue
    if (configSlot.kind === 'arcane') {
      if (slot.modId && arcaneById.has(slot.modId)) arcaneCount += 1
      continue
    }
    if (slot.polarity !== configSlot.initialPolarity) formaCount += 1
    if (!slot.modId) continue
    const mod = modById.get(slot.modId)
    if (!mod) continue
    modCount += 1
    const matched = polarityMatches(slot.polarity, mod.polarity)
    if (configSlot.kind === 'aura' || configSlot.kind === 'stance') {
      const value = Math.abs(mod.baseDrain) + slot.rank
      capacityBonus += value * (matched ? 2 : 1)
    } else {
      const value = Math.max(0, mod.baseDrain) + slot.rank
      capacityUsed += value * (matched ? 1 : 2)
    }
  }

  return {
    modCount,
    arcaneCount,
    capacityUsed,
    capacityMax: target.baseCapacity + capacityBonus,
    formaCount,
  }
}

export interface CommunityStatEntry {
  key: string
  value: number
  format: 'integer' | 'decimal' | 'percent' | 'multiplier' | 'seconds'
}

export interface CommunityBuildStats {
  damage: { key: string; value: number }[]
  totalDamage: number | null
  stats: CommunityStatEntry[]
  specialEffects: string[]
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function clampIndex(index: number, max: number): number {
  if (!Number.isFinite(index)) return 0
  return Math.min(Math.max(0, Math.trunc(index)), Math.max(0, max))
}

export function collectModifiers(
  target: SimulatorTargetDto,
  loadout: CommunityLoadout,
): Record<string, number> {
  const totals: Record<string, number> = {}
  const modById = new Map(target.mods.map((mod) => [mod.id, mod]))
  const arcaneById = new Map(target.arcanes.map((arcane) => [arcane.id, arcane]))
  const slotByKey = new Map(target.slots.map((slot) => [slot.key, slot]))

  const addModifiers = (modifiers: { stat: string; value: number }[] | undefined) => {
    for (const modifier of modifiers ?? []) {
      totals[modifier.stat] = (totals[modifier.stat] ?? 0) + modifier.value
    }
  }

  for (const slot of loadout.slots) {
    const configSlot = slotByKey.get(slot.slotKey)
    if (!configSlot || !slot.modId) continue
    if (configSlot.kind === 'arcane') {
      const arcane = arcaneById.get(slot.modId)
      if (!arcane) continue
      addModifiers(arcane.modifiers[clampIndex(slot.rank, arcane.maxRank)])
    } else {
      const mod = modById.get(slot.modId)
      if (!mod) continue
      addModifiers(mod.modifiers[clampIndex(slot.rank, mod.fusionLimit)])
    }
  }
  return totals
}

export function collectSpecialEffects(target: SimulatorTargetDto, loadout: CommunityLoadout): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  const modById = new Map(target.mods.map((mod) => [mod.id, mod]))
  const arcaneById = new Map(target.arcanes.map((arcane) => [arcane.id, arcane]))
  const slotByKey = new Map(target.slots.map((slot) => [slot.key, slot]))

  const addEffectText = (text: string | undefined) => {
    for (const rawLine of (text ?? '').split(/\n+/)) {
      const line = rawLine.trim()
      if (!line || seen.has(line)) continue
      if (parseModifierLine(line)) continue
      seen.add(line)
      result.push(line)
    }
  }

  for (const slot of loadout.slots) {
    const configSlot = slotByKey.get(slot.slotKey)
    if (!configSlot || !slot.modId) continue
    if (configSlot.kind === 'arcane') {
      const arcane = arcaneById.get(slot.modId)
      if (!arcane) continue
      addEffectText(arcane.effects[clampIndex(slot.rank, arcane.maxRank)])
    } else {
      const mod = modById.get(slot.modId)
      if (!mod) continue
      addEffectText(mod.effects[clampIndex(slot.rank, mod.fusionLimit)])
    }
  }
  return result
}

export function calculateLoadoutStats(
  target: SimulatorTargetDto,
  loadout: CommunityLoadout,
): CommunityBuildStats {
  const modifiers = collectModifiers(target, loadout)
  const pct = (key: string) => modifiers[key] ?? 0
  const stats: CommunityStatEntry[] = []
  const damage: { key: string; value: number }[] = []
  let totalDamage: number | null = null
  const base = target.baseStats

  if (target.categoryKey === 'warframes') {
    if (typeof base.health === 'number') {
      stats.push({
        key: 'health',
        value: round2(base.health * (1 + pct('healthPct') / 100)),
        format: 'integer',
      })
    }
    if (typeof base.shield === 'number') {
      stats.push({
        key: 'shield',
        value: round2(base.shield * (1 + pct('shieldPct') / 100)),
        format: 'integer',
      })
    }
    if (typeof base.armor === 'number') {
      stats.push({
        key: 'armor',
        value: round2(base.armor * (1 + pct('armorPct') / 100)),
        format: 'integer',
      })
    }
    if (typeof base.power === 'number') {
      stats.push({
        key: 'energy',
        value: round2(base.power * (1 + pct('energyPct') / 100)),
        format: 'integer',
      })
    }
    if (typeof base.sprintSpeed === 'number') {
      stats.push({
        key: 'sprintSpeed',
        value: round2(base.sprintSpeed * (1 + pct('sprintPct') / 100)),
        format: 'decimal',
      })
    }
    stats.push(
      {
        key: 'abilityStrength',
        value: round2(100 + pct('abilityStrengthPct')),
        format: 'percent',
      },
      {
        key: 'abilityDuration',
        value: round2(100 + pct('abilityDurationPct')),
        format: 'percent',
      },
      {
        key: 'abilityEfficiency',
        value: round2(100 + pct('abilityEfficiencyPct')),
        format: 'percent',
      },
      {
        key: 'abilityRange',
        value: round2(100 + pct('abilityRangePct')),
        format: 'percent',
      },
    )
    if (pct('castSpeedPct') !== 0) {
      stats.push({
        key: 'castSpeed',
        value: round2(100 + pct('castSpeedPct')),
        format: 'percent',
      })
    }
    return {
      damage,
      totalDamage,
      stats,
      specialEffects: collectSpecialEffects(target, loadout),
    }
  }

  const damagePct = pct('damagePct')
  const damageMap = new Map<string, number>()
  const damageOrder: string[] = []
  let baseTotal = 0
  for (const entry of target.baseDamage) {
    baseTotal += entry.value
    const physicalPct = PHYSICAL_KEYS.has(entry.key) ? pct(`${entry.key}Pct`) : 0
    const value = entry.value * (1 + damagePct / 100) * (1 + physicalPct / 100)
    damageMap.set(entry.key, (damageMap.get(entry.key) ?? 0) + value)
    damageOrder.push(entry.key)
  }
  if (target.baseDamage.length > 0) {
    for (const key of ELEMENT_KEYS) {
      const elementPct = pct(`${key}Pct`)
      if (elementPct === 0) continue
      const value = baseTotal * (1 + damagePct / 100) * (elementPct / 100)
      if (value <= 0) continue
      if (!damageMap.has(key)) damageOrder.push(key)
      damageMap.set(key, (damageMap.get(key) ?? 0) + value)
    }
    let sum = 0
    for (const key of damageOrder) {
      const value = round2(damageMap.get(key) ?? 0)
      if (value <= 0) continue
      damage.push({ key, value })
      sum += value
    }
    totalDamage = round2(sum)
    stats.push({ key: 'totalDamage', value: totalDamage, format: 'decimal' })
  }

  if (typeof base.fireRate === 'number') {
    stats.push({
      key: 'fireRate',
      value: round2(base.fireRate * (1 + pct('fireRatePct') / 100)),
      format: 'decimal',
    })
  }
  if (typeof base.multishot === 'number') {
    stats.push({
      key: 'multishot',
      value: round2(base.multishot * (1 + pct('multishotPct') / 100)),
      format: 'decimal',
    })
  }
  if (typeof base.criticalChance === 'number') {
    stats.push({
      key: 'criticalChance',
      value: round2(base.criticalChance * 100 * (1 + pct('critChancePct') / 100)),
      format: 'percent',
    })
  }
  if (typeof base.criticalMultiplier === 'number') {
    stats.push({
      key: 'criticalMultiplier',
      value: round2(base.criticalMultiplier * (1 + pct('critDamagePct') / 100)),
      format: 'multiplier',
    })
  }
  if (typeof base.procChance === 'number') {
    stats.push({
      key: 'statusChance',
      value: round2(base.procChance * 100 * (1 + pct('statusChancePct') / 100)),
      format: 'percent',
    })
  }
  if (typeof base.magazineSize === 'number') {
    stats.push({
      key: 'magazineSize',
      value: round2(base.magazineSize * (1 + pct('magazinePct') / 100)),
      format: 'decimal',
    })
  }
  if (typeof base.reloadTime === 'number') {
    stats.push({
      key: 'reloadTime',
      value: round2(base.reloadTime / Math.max(0.1, 1 + pct('reloadSpeedPct') / 100)),
      format: 'seconds',
    })
  }
  if (typeof base.accuracy === 'number') {
    stats.push({
      key: 'accuracy',
      value: round2(base.accuracy * (1 + pct('accuracyPct') / 100)),
      format: 'decimal',
    })
  }

  return {
    damage,
    totalDamage,
    stats,
    specialEffects: collectSpecialEffects(target, loadout),
  }
}

function trimNumber(value: number): string {
  return Number(value.toFixed(2)).toString()
}

export function formatStatValue(entry: CommunityStatEntry): string {
  if (entry.format === 'integer') return String(Math.round(entry.value))
  if (entry.format === 'percent') return `${trimNumber(entry.value)}%`
  if (entry.format === 'multiplier') return `×${trimNumber(entry.value)}`
  if (entry.format === 'seconds') return `${trimNumber(entry.value)}s`
  return trimNumber(entry.value)
}

export function isSimulatableItem(item: {
  categoryKey?: string | null
  type?: string | null
}): boolean {
  if (item.categoryKey === 'warframes') return item.type === 'Warframe'
  if (item.categoryKey === 'primary') {
    return ['Rifle', 'Shotgun', 'Sniper', 'Launcher', 'Bow'].includes(item.type ?? '')
  }
  if (item.categoryKey === 'secondary') {
    return ['Pistol', 'Throwing', 'Dual Pistols'].includes(item.type ?? '')
  }
  if (item.categoryKey === 'melee') return item.type === 'Melee'
  if (item.categoryKey === 'companions') {
    return ['Pets', 'Sentinel', 'Companion Weapon', 'Warframe'].includes(item.type ?? '')
  }
  return false
}

export function entityRouteForTarget(target: {
  kind: CommunityTargetKind
  id: string
}): RouteLocationRaw {
  if (target.kind === 'item') return { name: 'codex-item-detail', params: { id: target.id } }
  if (target.kind === 'mod') return { name: 'codex-mod-detail', params: { id: target.id } }
  if (target.kind === 'resource') {
    return { name: 'codex-resource-detail', params: { id: target.id } }
  }
  return { name: 'codex-enemies', query: { entry: target.id } }
}

export function formatCommunityDate(value: string | null | undefined, locale: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en-US' ? 'en-US' : 'zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

const KNOWN_ERROR_CODES = new Set([
  'REALM_UNAVAILABLE',
  'NOT_ADMIN',
  'FORBIDDEN',
  'CONTENT_HIDDEN',
  'BUILD_NOT_FOUND',
  'GUIDE_NOT_FOUND',
  'REVIEW_NOT_FOUND',
  'COMMENT_NOT_FOUND',
  'REPORT_NOT_FOUND',
  'BUILD_INVALID',
  'GUIDE_INVALID',
  'REVIEW_INVALID',
  'LIKE_INVALID',
  'REVIEW_EXISTS',
  'PENDING_LIMIT_REACHED',
  'PUBLISHED_LIMIT_REACHED',
  'CANNOT_LIKE_OWN',
  'INVALID_ACTION',
  'TARGET_NOT_FOUND',
  'SIMULATOR_TARGET_NOT_FOUND',
  'INVALID_INPUT',
  'UNAUTHORIZED',
])

export function communityErrorMessage(
  error: unknown,
  translate: (key: string) => string,
): string {
  const info = getCommunityErrorInfo(error)
  if (info.code === 'ALREADY_REPORTED') return translate('community.report.alreadyReported')
  if (info.code === 'CANNOT_REPORT_OWN') return translate('community.report.cannotReportOwn')
  if (info.code && KNOWN_ERROR_CODES.has(info.code)) {
    return translate(`community.errors.${info.code}`)
  }
  return translate('community.errors.generic')
}

const VALIDATION_KEY_BY_CODE: Record<string, string> = {
  UNKNOWN_SLOT: 'community.validation.slotUnknown',
  DUPLICATE_SLOT: 'community.validation.slotDuplicate',
  MOD_NOT_COMPATIBLE: 'community.validation.modNotCompatible',
  MOD_NOT_EXILUS: 'community.validation.modNotExilus',
  ARCANE_NOT_COMPATIBLE: 'community.validation.arcaneNotCompatible',
  DUPLICATE_MOD: 'community.validation.duplicateMod',
  DUPLICATE_ARCANE: 'community.validation.duplicateArcane',
  INVALID_RANK: 'community.validation.invalidRank',
  INVALID_POLARITY: 'community.validation.invalidPolarity',
  MOD_NOT_CONNECTOR: 'community.validation.modNotConnector',
  INSUFFICIENT_CAPACITY: 'community.validation.insufficientCapacity',
}

export function validationErrorMessage(
  error: CommunityBuildValidationError,
  translate: (key: string, params?: Record<string, string | number>) => string,
  slotName: string,
  summary?: CommunityBuildSummaryDto | null,
): string {
  const key = VALIDATION_KEY_BY_CODE[error.code]
  if (!key) {
    return translate('community.validation.unknownCode', {
      slot: slotName || error.slotKey || '',
    })
  }
  if (error.code === 'INSUFFICIENT_CAPACITY') {
    return translate(key, {
      used: summary?.capacityUsed ?? 0,
      max: summary?.capacityMax ?? 0,
    })
  }
  return translate(key, { slot: slotName || error.slotKey || '' })
}
