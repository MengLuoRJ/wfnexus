import type {
  CatalogItem,
  CatalogMod,
  RivenBaseStats,
  RivenLoadoutData,
  RivenLoadoutDef,
  RivenLoadoutRankEffect,
  RivenModifierValues,
  RivenRules,
} from '../types.js'

const RIVEN_CLASSES = ['rifle', 'shotgun', 'pistol', 'archgun', 'melee']

function finiteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function buildWeaponBaseStats(
  item: CatalogItem | undefined,
  expectedCategory?: string,
): RivenBaseStats | null {
  if (!item) return null
  if (expectedCategory && item.category !== expectedCategory) return null
  if (item.type === 'Zaw Component') return null
  const stats = item.stats ?? {}
  const damage: [string, number][] = Array.isArray(item.damage)
    ? item.damage
        .filter(
          (entry) =>
            Array.isArray(entry) &&
            typeof entry[0] === 'string' &&
            typeof entry[1] === 'number' &&
            Number.isFinite(entry[1]) &&
            entry[1] > 0,
        )
        .map(([type, value]) => [type, Math.round(value * 100) / 100])
    : []
  const totalDamage = damage.reduce((sum, [, value]) => sum + value, 0)
  const fireRate = finiteNumberOrNull(stats.fireRate)
  const critChance = finiteNumberOrNull(stats.criticalChance)
  const critMultiplier = finiteNumberOrNull(stats.criticalMultiplier)
  const statusChance = finiteNumberOrNull(stats.procChance)
  if (
    !damage.length ||
    totalDamage <= 0 ||
    fireRate === null ||
    fireRate <= 0 ||
    critChance === null ||
    critMultiplier === null ||
    critMultiplier <= 0 ||
    statusChance === null
  ) {
    return null
  }
  const rawMultishot = finiteNumberOrNull(stats.multishot)
  const trigger =
    Array.isArray(stats.trigger) && typeof stats.trigger[0] === 'string' ? stats.trigger[0] : null
  return {
    damage,
    criticalChance: critChance,
    criticalMultiplier: critMultiplier,
    statusChance,
    multishot: rawMultishot !== null && rawMultishot > 0 ? rawMultishot : 1,
    fireRate,
    magazineSize: finiteNumberOrNull(stats.magazineSize),
    reloadTime: finiteNumberOrNull(stats.reloadTime),
    heavyAttackDamage: finiteNumberOrNull(stats.heavyAttackDamage),
    range: finiteNumberOrNull(stats.range),
    weaponType: typeof item.type === 'string' ? item.type : null,
    trigger,
  }
}

const MOD_TYPE_CLASSES: Record<string, string[]> = {
  'Primary Mod': ['rifle'],
  'Shotgun Mod': ['shotgun'],
  'Secondary Mod': ['pistol'],
  'Melee Mod': ['melee'],
  'Arch-Gun Mod': ['archgun'],
}

const LOADOUT_MOD_SPECS: { id: string; uniqueName: string }[] = [
  { id: 'serration', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod' },
  { id: 'splitChamber', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponFireIterationsMod' },
  { id: 'vitalSense', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponCritDamageMod' },
  { id: 'pointStrike', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponCritChanceMod' },
  { id: 'criticalDelay', uniqueName: '/Lotus/Upgrades/Mods/Rifle/DualStat/CorruptedCritRateFireRateRifle' },
  { id: 'heavyCaliber', uniqueName: '/Lotus/Upgrades/Mods/Rifle/DualStat/CorruptedDamageRecoilRifle' },
  { id: 'vigilanteArmaments', uniqueName: '/Lotus/Upgrades/Mods/Sets/Vigilante/PrimaryVigilanteArmamentsMod' },
  { id: 'galvanizedChamber', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponFireIterationsSPMod' },
  { id: 'primedCryoRounds', uniqueName: '/Lotus/Upgrades/Mods/Rifle/Expert/WeaponFreezeDamageModExpert' },
  { id: 'infectedClip', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponToxinDamageMod' },
  { id: 'hellfire', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponFireDamageMod' },
  { id: 'stormbringer', uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponElectricityDamageMod' },
  { id: 'primedPointBlank', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/Expert/WeaponDamageAmountModExpert' },
  { id: 'hellsChamber', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/WeaponFireIterationsMod' },
  { id: 'blaze', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/DualStat/BlazeMod' },
  { id: 'ravage', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/WeaponCritDamageMod' },
  { id: 'blunderbuss', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/WeaponCritChanceMod' },
  { id: 'primedChillingGrasp', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/Expert/WeaponFreezeDamageModExpert' },
  { id: 'incendiaryCoat', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/WeaponFireDamageMod' },
  { id: 'contagiousSpread', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/WeaponToxinDamageMod' },
  { id: 'primedChargedShell', uniqueName: '/Lotus/Upgrades/Mods/Shotgun/Expert/WeaponElectricityDamageModExpert' },
  { id: 'hornetStrike', uniqueName: '/Lotus/Upgrades/Mods/Pistol/WeaponDamageAmountMod' },
  { id: 'barrelDiffusion', uniqueName: '/Lotus/Upgrades/Mods/Pistol/WeaponFireIterationsMod' },
  { id: 'lethalTorrent', uniqueName: '/Lotus/Upgrades/Mods/Pistol/DualStat/GrinderMod' },
  { id: 'pistolGambit', uniqueName: '/Lotus/Upgrades/Mods/Pistol/WeaponCritChanceMod' },
  { id: 'primedTargetCracker', uniqueName: '/Lotus/Upgrades/Mods/Pistol/Expert/PrimedWeaponCritDamageMod' },
  { id: 'primedHeatedCharge', uniqueName: '/Lotus/Upgrades/Mods/Pistol/Expert/WeaponFireDamageModExpert' },
  { id: 'primedConvulsion', uniqueName: '/Lotus/Upgrades/Mods/Pistol/Expert/PrimedWeaponElectricityDamageMod' },
  { id: 'pathogenRounds', uniqueName: '/Lotus/Upgrades/Mods/Pistol/WeaponToxinDamageMod' },
  { id: 'primedPressurePoint', uniqueName: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeDamageModExpert' },
  { id: 'organShatter', uniqueName: '/Lotus/Upgrades/Mods/Melee/WeaponCritDamageMod' },
  { id: 'sacrificialSteel', uniqueName: '/Lotus/Upgrades/Mods/Sets/Sacrifice/MeleeSacrificeModB' },
  { id: 'primedFury', uniqueName: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponFireRateModExpert' },
  { id: 'primedFeverStrike', uniqueName: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponToxinDamageModExpert' },
  { id: 'moltenImpact', uniqueName: '/Lotus/Upgrades/Mods/Melee/WeaponFireDamageMod' },
  { id: 'northWind', uniqueName: '/Lotus/Upgrades/Mods/Melee/WeaponFreezeDamageMod' },
  { id: 'shockingTouch', uniqueName: '/Lotus/Upgrades/Mods/Melee/WeaponElectricityDamageMod' },
  { id: 'rubedoLinedBarrel', uniqueName: '/Lotus/Upgrades/Mods/Archwing/Rifle/ArchwingRifleDamageAmountMod' },
  { id: 'dualRounds', uniqueName: '/Lotus/Upgrades/Mods/Archwing/Rifle/ArchwingRifleFireIterationsMod' },
  { id: 'automaticTrigger', uniqueName: '/Lotus/Upgrades/Mods/Archwing/Rifle/ArchwingRifleFireRateMod' },
  { id: 'magazineExtension', uniqueName: '/Lotus/Upgrades/Mods/Archwing/Rifle/ArchwingRifleClipMaxMod' },
  { id: 'parallaxScope', uniqueName: '/Lotus/Upgrades/Mods/Archwing/Rifle/ArchwingRifleCritChanceMod' },
]

function addEffectValue(target: RivenModifierValues, key: keyof RivenModifierValues, value: number): void {
  ;(target as Record<string, unknown>)[key] = ((target[key] as number | undefined) ?? 0) + value
}

function addElementValue(target: RivenModifierValues, element: string, value: number): void {
  target.elementPct = target.elementPct ?? {}
  target.elementPct[element] = (target.elementPct[element] ?? 0) + value
}

function applyModLine(target: RivenModifierValues, value: number, rawLabel: string, fullLine: string): boolean {
  const label = rawLabel.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase()
  switch (label) {
    case 'damage':
    case 'melee damage':
      addEffectValue(target, 'damagePct', value)
      return true
    case 'multishot':
      addEffectValue(target, 'multishotPct', value)
      return true
    case 'critical chance':
      addEffectValue(target, 'critChancePct', value)
      if (/x2 for heavy attacks/i.test(fullLine)) addEffectValue(target, 'critChanceHeavyExtraPct', value)
      return true
    case 'critical damage':
      addEffectValue(target, 'critDamagePct', value)
      return true
    case 'fire rate':
    case 'attack speed':
      addEffectValue(target, 'fireRatePct', value)
      if (/x2 for bows/i.test(fullLine)) addEffectValue(target, 'bowExtraFireRatePct', value)
      return true
    case 'reload speed':
      addEffectValue(target, 'reloadSpeedPct', value)
      return true
    case 'magazine capacity':
      addEffectValue(target, 'magazinePct', value)
      return true
    case 'status chance':
      addEffectValue(target, 'statusChancePct', value)
      return true
    case 'heat':
    case 'cold':
    case 'electricity':
    case 'toxin':
    case 'corrosive':
      addElementValue(target, label, value)
      return true
    case 'accuracy':
    case 'weapon recoil':
    case 'damage to sentients':
      return true
    default:
      return false
  }
}

function parseModRankEffect(text: string): {
  effect: RivenModifierValues
  perStack: RivenModifierValues | null
  maxStacks: number | null
} {
  const effect: RivenModifierValues = {}
  let perStack: RivenModifierValues | null = null
  let maxStacks: number | null = null
  for (const rawLine of text.split(/\\n|\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const stackMatch = /^([+-]\d+(?:\.\d+)?)%\s+(.+?)\s+for\s+[\d.]+s\.?\s+Stacks up to (\d+)x\.?$/i.exec(line)
    if (stackMatch) {
      const value = Number(stackMatch[1])
      perStack = perStack ?? {}
      if (!applyModLine(perStack, value, stackMatch[2], line)) {
        throw new Error(`Unhandled mod stack line: ${line}`)
      }
      maxStacks = Number(stackMatch[3])
      continue
    }
    const pctMatch = /^([+-]\d+(?:\.\d+)?)%\s+(.+)$/.exec(line)
    if (!pctMatch) continue
    const value = Number(pctMatch[1])
    if (!applyModLine(effect, value, pctMatch[2], line)) {
      throw new Error(`Unhandled mod effect line: ${line}`)
    }
  }
  return { effect, perStack, maxStacks }
}

function buildLoadoutMods(catalogMods: CatalogMod[]): RivenLoadoutDef[] {
  const byUnique = new Map(catalogMods.map((mod) => [mod.uniqueName, mod]))
  return LOADOUT_MOD_SPECS.map((spec) => {
    const mod = byUnique.get(spec.uniqueName)
    if (!mod) throw new Error(`Loadout mod not found: ${spec.uniqueName}`)
    const classes = MOD_TYPE_CLASSES[mod.type]
    if (!classes) throw new Error(`Unsupported loadout mod type ${mod.type} for ${mod.nameEn}`)
    const effects = [...(mod.effects ?? [])].sort((a, b) => a.rank - b.rank)
    const maxRank = typeof mod.fusionLimit === 'number' ? mod.fusionLimit : effects.length - 1
    if (maxRank < 0 || effects.length !== maxRank + 1) {
      throw new Error(`Loadout mod rank data mismatch for ${mod.nameEn}: maxRank=${maxRank}, effects=${effects.length}`)
    }
    let maxStacks = 1
    const ranks: RivenLoadoutRankEffect[] = effects.map((entry) => {
      const parsed = parseModRankEffect(entry.en || entry.zh || '')
      if (parsed.maxStacks !== null) {
        if (maxStacks !== 1 && maxStacks !== parsed.maxStacks) {
          throw new Error(`Inconsistent stack counts for ${mod.nameEn}`)
        }
        maxStacks = parsed.maxStacks
      }
      const rank: RivenLoadoutRankEffect = {}
      if (Object.keys(parsed.effect).length > 0) rank.apply = parsed.effect
      if (parsed.perStack && Object.keys(parsed.perStack).length > 0) rank.perStack = parsed.perStack
      return rank
    })
    return {
      id: spec.id,
      kind: 'mod',
      nameZh: mod.nameZh || mod.nameEn,
      nameEn: mod.nameEn,
      classes,
      maxRank,
      ranks,
      maxStacks,
      defaultStacks: maxStacks,
    }
  })
}

function cleanRankEffect(rank: RivenLoadoutRankEffect): RivenLoadoutRankEffect {
  const out: RivenLoadoutRankEffect = {}
  if (rank.apply && Object.keys(rank.apply).length > 0) out.apply = rank.apply
  if (rank.perStack && Object.keys(rank.perStack).length > 0) out.perStack = rank.perStack
  return out
}

function stackRanks(perStackValues: (number | RivenModifierValues)[], applyByRank: Record<number, RivenModifierValues> = {}): RivenLoadoutRankEffect[] {
  return perStackValues.map((value, rank) =>
    cleanRankEffect({
      apply: applyByRank[rank],
      perStack: typeof value === 'object' && value !== null ? value : { damagePct: value },
    }),
  )
}

function applyRanks(values: number[], effectKey: keyof RivenModifierValues): RivenLoadoutRankEffect[] {
  return values.map((value) => cleanRankEffect({ apply: { [effectKey]: value } as RivenModifierValues }))
}

interface ArcaneSpec {
  id: string
  uniqueName: string
  classes: string[]
  maxStacks: number
  defaultStacks: number
  build: () => RivenLoadoutRankEffect[]
}

const LOADOUT_ARCANE_SPECS: ArcaneSpec[] = [
  {
    id: 'primaryMerciless',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryDamageOnKill',
    classes: ['rifle'],
    maxStacks: 12,
    defaultStacks: 12,
    build: () => stackRanks([5, 10, 15, 20, 25, 30], { 5: { reloadSpeedPct: 30 } }),
  },
  {
    id: 'primaryDeadhead',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryDamageOnNoMelee',
    classes: ['rifle'],
    maxStacks: 3,
    defaultStacks: 3,
    build: () => stackRanks([20, 40, 60, 80, 100, 120]),
  },
  {
    id: 'primaryFrostbite',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryCritDmgAndMultishotOnColdProc',
    classes: ['rifle'],
    maxStacks: 40,
    defaultStacks: 40,
    build: () =>
      stackRanks([0.5, 1, 1.5, 2, 2.5, 3].map((critDamagePct, index) => ({
        critDamagePct,
        multishotPct: [0.38, 0.75, 1.12, 1.5, 1.88, 2.25][index],
      }))),
  },
  {
    id: 'primaryDexterity',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryDamageOnMeleeKill',
    classes: ['rifle'],
    maxStacks: 6,
    defaultStacks: 6,
    build: () => stackRanks([10, 20, 30, 40, 50, 60]),
  },
  {
    id: 'secondaryMerciless',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/SecondaryDamageOnKill',
    classes: ['pistol'],
    maxStacks: 12,
    defaultStacks: 12,
    build: () => stackRanks([5, 10, 15, 20, 25, 30], { 5: { reloadSpeedPct: 30 } }),
  },
  {
    id: 'secondaryDeadhead',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/SecondaryDamageOnNoMelee',
    classes: ['pistol'],
    maxStacks: 3,
    defaultStacks: 3,
    build: () => stackRanks([20, 40, 60, 80, 100, 120]),
  },
  {
    id: 'secondaryDexterity',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/SecondaryDamageOnMeleeKill',
    classes: ['pistol'],
    maxStacks: 6,
    defaultStacks: 6,
    build: () => stackRanks([10, 20, 30, 40, 50, 60]),
  },
  {
    id: 'meleeExposure',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/CorrosiveMeleePerAbilityCast',
    classes: ['melee'],
    maxStacks: 4,
    defaultStacks: 4,
    build: () =>
      stackRanks(
        [10, 20, 30, 40, 50, 60].map((value) => ({ elementPct: { corrosive: value } })),
      ),
  },
  {
    id: 'shotgunVendetta',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/ShotgunMultishotAndReloadSpeedOnCloseKill',
    classes: ['shotgun'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () =>
      [30, 60, 90, 120, 150, 180].map((multishotPct, index) =>
        cleanRankEffect({
          apply: { multishotPct, reloadSpeedPct: [12.5, 25, 37.5, 50, 62.5, 75][index] },
        }),
      ),
  },
  {
    id: 'arcaneAvenger',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Defensive/CritChanceOnDamage',
    classes: RIVEN_CLASSES,
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([7.5, 15, 22.5, 30, 37.5, 45], 'critChanceFlat'),
  },
  {
    id: 'arcaneRage',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/LongGunDamageOnHeadshot',
    classes: ['rifle'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([30, 60, 90, 120, 150, 180], 'damagePct'),
  },
  {
    id: 'arcaneAcceleration',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/LongGunSpeedOnCrit',
    classes: ['rifle'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([15, 30, 45, 60, 75, 90], 'fireRatePct'),
  },
  {
    id: 'arcaneFury',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/GolemArcaneMeleeDamageOnCrit',
    classes: ['melee'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([30, 60, 90, 120, 150, 180], 'damagePct'),
  },
  {
    id: 'arcaneVelocity',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/GolemArcanePistolSpeedOnCrit',
    classes: ['pistol'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([20, 40, 60, 80, 100, 120], 'fireRatePct'),
  },
  {
    id: 'arcaneStrike',
    uniqueName: '/Lotus/Upgrades/CosmeticEnhancers/Offensive/MeleeSpeedOnHit',
    classes: ['melee'],
    maxStacks: 1,
    defaultStacks: 1,
    build: () => applyRanks([10, 20, 30, 40, 50, 60], 'fireRatePct'),
  },
]

function buildLoadoutArcanes(catalogItems: CatalogItem[]): RivenLoadoutDef[] {
  const byUnique = new Map(catalogItems.map((item) => [item.uniqueName, item]))
  return LOADOUT_ARCANE_SPECS.map((spec) => {
    const item = byUnique.get(spec.uniqueName)
    if (!item || item.category !== 'arcanes') {
      throw new Error(`Loadout arcane not found: ${spec.uniqueName}`)
    }
    const effects = item.effects ?? []
    if (effects.length !== 6) {
      throw new Error(`Loadout arcane ${item.nameEn} expected 6 ranks, got ${effects.length}`)
    }
    const ranks = spec.build()
    if (ranks.length !== 6) {
      throw new Error(`Loadout arcane ${spec.id} expected 6 ranks, got ${ranks.length}`)
    }
    return {
      id: spec.id,
      kind: 'arcane',
      nameZh: item.nameZh || item.nameEn,
      nameEn: item.nameEn,
      classes: spec.classes,
      maxRank: 5,
      ranks,
      maxStacks: spec.maxStacks,
      defaultStacks: spec.defaultStacks,
    }
  })
}

export function buildRivenLoadout(catalog: { items: CatalogItem[]; mods: CatalogMod[] }): RivenLoadoutData {
  return {
    mods: buildLoadoutMods(catalog.mods),
    arcanes: buildLoadoutArcanes(catalog.items),
  }
}

export const RIVEN_SCORE_RULES: RivenRules = {
  qualityGradeThresholds: [
    { min: 9, grade: 'S' },
    { min: 5, grade: 'A' },
    { min: 0, grade: 'B' },
    { min: -5, grade: 'C' },
  ],
  curseScoringDefault: 'mild',
}
