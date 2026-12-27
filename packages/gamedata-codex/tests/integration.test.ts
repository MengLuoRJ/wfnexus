import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATA_DIR } from '../src/config.js'
import { compareDatasets } from '../src/diff.js'
import {
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadCraftingSnapshot,
  loadComponentsSnapshot,
  loadCosmeticsSnapshot,
  loadConsumablesSnapshot,
  loadCurrenciesSnapshot,
  loadDatasetManifest,
  loadRailjackSnapshot,
  loadDroptablesSections,
  loadLibrarySnapshots,
  loadMarketSnapshot,
  loadRelicsSnapshot,
  loadRivenSnapshot,
  loadWorldstateHelpers,
  verifyManifestFiles,
} from '../src/dataset.js'
import {
  validateCatalogSnapshot,
  validateCodexSnapshot,
  validateComponentsSnapshot,
  validateCosmeticsSnapshot,
  validateConsumablesSnapshot,
  validateCraftingSnapshot,
  validateCurrenciesSnapshot,
  validateGlobalDropEntityRefs,
  validateLibrarySnapshots,
  validateRailjackSnapshot,
  validateMarketSnapshot,
  validateRelicsSnapshot,
  validateRivenSnapshot,
  validateWorldstateHelpers,
} from '../src/validate.js'

const hasData = existsSync(join(DATA_DIR, 'index.json'))

describe.skipIf(!hasData)('generated dataset integration', () => {
  it('passes all module validators and manifest hash checks', async () => {
    const manifest = await loadDatasetManifest(DATA_DIR)
    expect(manifest.modules.catalog?.counts.items).toBeGreaterThan(0)
    expect(manifest.modules.catalog?.files['catalog/items/index.json']).toBeDefined()
    expect(manifest.modules.catalog?.files['catalog/items/warframes.json']).toBeDefined()
    expect(manifest.modules.catalog?.files['catalog/mods/index.json']).toBeDefined()
    expect(manifest.modules.codex?.files['codex/index.json']).toBeDefined()
    expect(manifest.modules.cosmetics?.files['cosmetics/index.json']).toBeDefined()
    expect(manifest.modules.relics?.files['relics/index.json']).toBeDefined()
    expect(manifest.modules.worldstate?.files['worldstate/schedules/arbitration.json']).toBeDefined()
    expect(manifest.modules.catalog?.files['catalog/items.json']).toBeUndefined()
    expect(await verifyManifestFiles(DATA_DIR)).toEqual([])

    const [
      catalog,
      codex,
      relics,
      library,
      crafting,
      components,
      cosmetics,
      currencies,
      consumables,
      railjack,
      riven,
      market,
      worldstate,
      droptables,
    ] = await Promise.all([
        loadCatalogSnapshot(DATA_DIR),
        loadCodexSnapshot(DATA_DIR),
        loadRelicsSnapshot(DATA_DIR),
        loadLibrarySnapshots(DATA_DIR),
        loadCraftingSnapshot(DATA_DIR),
        loadComponentsSnapshot(DATA_DIR),
        loadCosmeticsSnapshot(DATA_DIR),
        loadCurrenciesSnapshot(DATA_DIR),
        loadConsumablesSnapshot(DATA_DIR),
        loadRailjackSnapshot(DATA_DIR),
        loadRivenSnapshot(DATA_DIR),
        loadMarketSnapshot(DATA_DIR),
        loadWorldstateHelpers(DATA_DIR),
        loadDroptablesSections(DATA_DIR),
      ])

    expect(catalog.items.every((item) => Boolean(item.nameCn))).toBe(true)
    expect(catalog.mods.every((mod) => Boolean(mod.nameCn))).toBe(true)
    expect(catalog.items.every((item) => Boolean(item.imageUrl))).toBe(true)
    expect(catalog.items.every((item) => ['official', 'wfcd'].includes(item.dataSource))).toBe(true)
    expect(catalog.mods.every((mod) => ['official', 'wfcd'].includes(mod.dataSource))).toBe(true)
    expect(catalog.resources.every((resource) => ['official', 'wfcd'].includes(resource.dataSource))).toBe(true)
    expect(catalog.dropNames.every((entry) => Boolean(entry.cn))).toBe(true)
    expect(catalog.items.some((item) => /^[（(]英文[:：]/.test(item.descriptionZh))).toBe(false)

    const dropName = (en: string) => catalog.dropNames.find((entry) => entry.en === en)
    expect(dropName('Sprint Boost')?.cn).toBe('急速冲刺')
    expect(dropName('Brysko Systems Blueprint')?.cn).toBe('幽都暗探 系统蓝图')
    expect(dropName('4X Fornax Alliance Jack Card')?.cn).toBe('4 × 熔城联盟波陶 J 牌')
    expect(dropName('Neurodes')?.cn).toBe('神经元')

    const rewards = worldstate.rewards
    expect(rewards.sortie.every((row) => Boolean(row.cn))).toBe(true)
    for (const hubId of ['fornaxCasino', 'fornaxDocks', 'fornaxJunkyard']) {
      expect(Object.keys(rewards.bounties[hubId] ?? {})).toEqual(['55-60', '65-70', '75-80', '85-90'])
      const rows = rewards.bounties[hubId]?.['55-60']?.rotations.all ?? []
      expect(rows.length).toBeGreaterThan(0)
      expect(rows.every((row) => Boolean(row.cn))).toBe(true)
    }

    const wfcdMods = catalog.mods.filter((mod) => mod.dataSource === 'wfcd')
    expect(wfcdMods).toHaveLength(207)
    expect(new Set(wfcdMods.map((mod) => mod.type))).toEqual(
      new Set(['Focus Way', 'Plexus Mod', 'Mod Set Mod']),
    )

    const brysko = catalog.items.find((item) => item.uniqueName === '/Lotus/Powersuits/Brysko/Brysko')
    expect(brysko?.nameCn).toBe('幽都暗探')
    expect(brysko?.descriptionCn).toContain('幽都暗探')
    expect(brysko?.passiveCn).toContain('灵煞核心')
    expect(brysko?.abilities.map((ability) => ability.nameCn)).toEqual([
      '死亡之牌',
      '围剿',
      '血腥赌局',
      '破核',
    ])
    expect(brysko?.abilities.every((ability) => Boolean(ability.descriptionCn))).toBe(true)

    const specimen = catalog.resources.find((resource) => resource.nameEn === 'Coleoptera Lashalus')
    expect(specimen?.nameCn).toBe('拉沙利鞘翅虫')
    expect(specimen?.type).toBe('Medallion')
    expect(
      catalog.resources.some((resource) => /\/Challenges\/|\/MuseumDogTag$/.test(resource.uniqueName)),
    ).toBe(false)
    expect(catalog.resources.find((resource) => resource.nameEn === 'Sentient Vitalizer')?.nameCn).toBe(
      '灵煞活化剂',
    )
    expect(catalog.resources.find((resource) => resource.nameEn === 'Ayatan Ayr Sculpture')?.nameCn).toBe(
      '阿耶檀识 Ayr 塑像',
    )
    expect(catalog.mods.find((mod) => mod.nameEn === 'Augursetmod')?.nameCn).toBe('预言者套装')
    expect(catalog.mods.find((mod) => mod.nameEn === 'Alliancesetmod')?.nameCn).toBe('胞绊套装')

    const rainAndShine = catalog.items.find((item) => item.nameEn === 'Rain & Shine')
    expect(rainAndShine?.descriptionCn).toContain('幽都暗探')
    const dabormu = catalog.items.find((item) => item.nameEn === 'Dabormu')
    expect(dabormu?.descriptionCn).toContain('灵煞')
    expect(dabormu?.descriptionCn).toContain('陶异常状态')
    expect(codex.entries.some((entry) => Boolean(entry.descriptionCn))).toBe(true)
    expect(codex.entries.some((entry) => Boolean(entry.transmissionCn))).toBe(true)

    const focusNamed = catalog.mods.filter(
      (mod) => mod.type === 'Focus Way' && /[\u4e00-\u9fff]/.test(mod.nameCn ?? ''),
    )
    expect(focusNamed).toHaveLength(25)
    expect(catalog.mods.find((mod) => mod.nameEn === 'Lorak Tauron Strike')?.nameCn).toBe('落书陶荣打击')
    expect(catalog.mods.find((mod) => mod.nameEn === 'Thara Tauron Strike')?.nameCn).toBe('狂勇陶荣打击')
    expect(codex.entries.every((entry) => Boolean(entry.nameCn))).toBe(true)
    expect(relics.relics.every((relic) => Boolean(relic.nameCn))).toBe(true)
    expect(market.items.every((item) => Boolean(item.nameCn))).toBe(true)
    expect(validateCatalogSnapshot(catalog)).toEqual([])
    expect(validateCodexSnapshot(codex)).toEqual([])
    expect(validateRelicsSnapshot(relics)).toEqual([])
    expect(validateLibrarySnapshots(library)).toEqual([])
    expect(validateCraftingSnapshot(crafting)).toEqual([])
    expect(validateComponentsSnapshot(components)).toEqual([])
    expect(validateCosmeticsSnapshot(cosmetics)).toEqual([])
    expect(validateCurrenciesSnapshot(currencies)).toEqual([])
    expect(validateConsumablesSnapshot(consumables)).toEqual([])
    expect(validateRailjackSnapshot(railjack)).toEqual([])
    expect(
      validateGlobalDropEntityRefs({ catalog, components, cosmetics, currencies, consumables, railjack, relics }),
    ).toEqual([])
    expect(validateRivenSnapshot(riven)).toEqual([])
    expect(validateMarketSnapshot(market)).toEqual([])
    expect(validateWorldstateHelpers(worldstate)).toEqual([])
    expect(droptables.length).toBeGreaterThan(0)

    for (const relic of relics.relics) {
      for (const reward of relic.rewards) {
        expect(relics.items[reward.itemId]).toBeDefined()
      }
    }

    const mantis = catalog.items.find((item) => item.nameEn === 'Mantis' && item.category === 'landingCraft')
    expect(mantis?.nameCn).toBe('螳螂')
    const equinox = catalog.items.find((item) => item.nameEn === 'Equinox')
    expect(equinox).toBeDefined()
    const dayAspect = components.entities.find((entity) => entity.nameEn === 'Equinox Day Aspect')
    const nightAspect = components.entities.find((entity) => entity.nameEn === 'Equinox Night Aspect')
    expect(dayAspect?.parent?.id).toBe(equinox?.id)
    expect(nightAspect?.parent?.id).toBe(equinox?.id)
    expect(dayAspect?.recipe?.items.map((item) => item.nameEn)).toEqual([
      'Equinox Day Neuroptics',
      'Equinox Day Chassis',
      'Equinox Day Systems',
      'Orokin Cell',
    ])
    expect(components.entities.find((entity) => entity.nameEn === 'Equinox Day Chassis')?.drops.length).toBeGreaterThan(0)

    const mantisFuselage = components.entities.find((entity) => entity.nameEn === 'Mantis Fuselage')
    expect(mantisFuselage?.parent?.id).toBe(mantis?.id)
    expect(mantisFuselage?.recipe?.items.length).toBeGreaterThan(0)
    expect(mantisFuselage?.drops.length).toBeGreaterThan(0)
    expect(components.entities.find((entity) => entity.nameEn === 'Forma Blueprint')?.uniqueName).toContain('FormaBlueprint')

    expect(cosmetics.entities.find((entity) => entity.nameEn === 'Corpus Depository Scene')?.imageUrl).toBeTruthy()
    expect(cosmetics.entities.find((entity) => entity.nameEn === 'Elixis Latron Shoulder Plate')?.nameZh).toBe('镀铜拉特昂肩甲')
    expect(currencies.entities.find((entity) => entity.key === 'credits')?.drops.length).toBeGreaterThan(0)
    expect(consumables.entities.find((entity) => entity.nameEn === '3 Day Affinity Booster')?.durationDays).toBe(3)
    expect(railjack.entities.find((entity) => entity.nameEn === 'Lavan Engines MK I')?.drops.length).toBeGreaterThan(0)

    const linked = catalog.dropNames.filter((entry) => entry.entity)
    expect(linked.length / catalog.dropNames.length).toBeGreaterThan(0.8)
    expect(dropName('Mantis Fuselage Blueprint')?.entity?.module).toBe('components')
    expect(dropName('Equinox Day Chassis Blueprint')?.entity?.module).toBe('components')
    expect(dropName('Lavan Engines Mk I')?.entity?.module).toBe('railjack')
    expect(dropName('Lith P10 Relic')?.entity?.module).toBe('relics')
    expect(dropName('2,000 Credits Cache')?.quantity).toBe(2000)
    expect(dropName('Blazing Step Ephemera Blueprint')).toBeDefined()
    expect(crafting.targets.some((target) => target.kind === 'component')).toBe(true)
    expect(crafting.nodes['/Lotus/Types/Recipes/WarframeRecipes/AnimusChassisComponent']?.entity?.id).toBe(
      components.entities.find((entity) => entity.nameEn === 'Equinox Day Chassis')?.id,
    )

    expect(dropName('Neutralizing Justice (Miter)')?.entity).toMatchObject({ module: 'catalog', kind: 'mod' })
    expect(dropName('Neutralizing Justice (Miter)')?.cn).toContain('米特尔')
    expect(dropName('Raplak Prism Blueprint')?.entity).toMatchObject({ module: 'components', kind: 'component' })
    expect(dropName('Bad Baby Blueprint')?.entity).toMatchObject({ module: 'components', kind: 'component' })
    expect(dropName('Helminth Segment Blueprint')?.entity).toMatchObject({ module: 'components', kind: 'component' })
    expect(dropName('Tear Azurite x10 Blueprint')?.entity).toMatchObject({ module: 'components', kind: 'component' })
    expect(dropName('Tear Azurite x10 Blueprint(Old Man Suumbaat)')?.quantity).toBe(10)
    expect(dropName('Odonata Blueprint')?.entity).toMatchObject({ module: 'components', kind: 'component' })
    expect(dropName('Lavan Glazio Mk I')?.entity).toMatchObject({ module: 'railjack', kind: 'railjack' })
    expect(dropName('Ceno Cuirass Blueprint')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Lavos Cordatus Helmet Blueprint')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Lanzo Fishing Spear(Hai-Luk)')?.entity).toMatchObject({ module: 'catalog', kind: 'item' })
    expect(dropName('Exodia Brave(Hok)')?.entity).toMatchObject({ module: 'catalog', kind: 'item' })
    expect(dropName('Vaykor Syandana')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Steel Meridian Stencil')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Steel Meridian Combat Emote')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Grineer Asteroid Simulacrum')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('Cracked Jug(Old Man Suumbaat)')?.entity).toMatchObject({ module: 'cosmetics', kind: 'cosmetic' })
    expect(dropName('10X Universal Medallions')?.quantity).toBe(10)
    expect(dropName('1000X Ducats')?.quantity).toBe(1000)
    expect(dropName('Omni Forma*')?.entity).toMatchObject({ module: 'catalog', kind: 'resource' })
    expect(dropName('Brash Blueprint')?.entity).toMatchObject({ module: 'catalog', kind: 'item' })
    expect(catalog.dropNames.filter((entry) => entry.entity).length / catalog.dropNames.length).toBeGreaterThan(0.97)
    expect(cosmetics.entities.some((entity) => entity.kind === 'syandana')).toBe(true)
    expect(cosmetics.entities.some((entity) => entity.kind === 'emote')).toBe(true)
    expect(cosmetics.entities.some((entity) => entity.kind === 'stencil')).toBe(true)
    expect(cosmetics.entities.some((entity) => entity.kind === 'simulacrum')).toBe(true)
  })

  it('reports no differences against itself', async () => {
    const diff = await compareDatasets(DATA_DIR, DATA_DIR)
    for (const module of Object.values(diff.modules)) {
      expect(module.addedCount).toBe(0)
      expect(module.removedCount).toBe(0)
    }
  })
})
