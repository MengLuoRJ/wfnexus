import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  emitDataset,
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadDatasetManifest,
  loadDroptableSection,
  loadDroptablesMeta,
  loadDroptablesSections,
  loadIdMap,
  loadRelicsSnapshot,
  loadImageMap,
  verifyManifestFiles,
} from '../src/dataset.js'
import type { IdMap, ImageMap, BuildReport } from '../src/types.js'
import {
  validateCatalogSnapshot,
  validateCodexSnapshot,
  validateRelicsSnapshot,
} from '../src/validate.js'

function fixtures() {
  const catalog = {
    schemaVersion: 1,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-26T00:00:00.000Z',
    sources: [{ id: 'public-export', version: 'test' }],
    imageBaseUrl: '',
    categories: [{ key: 'warframes', en: 'Warframes', zh: '战甲' }],
    places: ['Test Place'],
    rarities: ['Common'],
    items: [
      {
        id: 'item-ash-00000001',
        uniqueName: '/Lotus/Powersuits/Ninja/Ninja',
        nameEn: 'Ash',
        nameZh: 'Ash',
        descriptionEn: 'Desc',
        descriptionZh: '描述',
        category: 'warframes',
        sourceCategory: 'Warframes',
        type: 'Warframe',
        imageName: 'Ash.png',
        masteryReq: 0,
        polarities: [],
        aura: null,
        exilusPolarity: null,
        stancePolarity: null,
        isPrime: false,
        tradable: false,
        releaseDate: null,
        stats: {},
        damage: [] as [string, number][],
        passiveEn: '',
        passiveZh: '',
        effects: [],
        abilities: [],
        recipe: null,
        drops: [] as [number, number, number][],
        dataSource: 'official' as const,
      },
    ],
    mods: [
      {
        id: 'mod-test-00000001',
        uniqueName: '/Lotus/Upgrades/Mods/Test',
        nameEn: 'Test Mod',
        nameZh: '测试 MOD',
        polarity: null,
        rarity: null,
        baseDrain: 0,
        fusionLimit: 0,
        compatName: null,
        type: 'Warframe Mod',
        isAugment: false,
        isExilus: false,
        isPrime: false,
        tradable: false,
        imageName: null,
        descriptionEn: '',
        descriptionZh: '',
        effects: [],
        drops: [] as [number, number, number][],
        dataSource: 'wfcd' as const,
      },
    ],
    resources: [
      {
        id: 'res-test-00000001',
        uniqueName: '/Lotus/Types/Items/TestResource',
        nameEn: 'Test Resource',
        nameZh: '测试资源',
        descriptionEn: '',
        descriptionZh: '',
        type: 'Resource',
        tradable: false,
        imageName: null,
        drops: [] as [number, number, number][],
        dataSource: 'wfcd' as const,
      },
    ],
    dropNames: [
      {
        en: 'Ash',
        zh: 'Ash',
        cn: '灰烬之刃',
        entity: { module: 'catalog' as const, kind: 'item' as const, id: 'item-ash-00000001' },
      },
    ],
    dropRows: [[0, 0, 0, 10] as [number, number, number, number]],
  }
  const codex = {
    schemaVersion: 1,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-26T00:00:00.000Z',
    sources: [{ id: 'raw-export', version: 'test' }],
    imageBaseUrl: '',
    categories: [{ key: 'enemies', en: 'Enemies', zh: '敌人' }],
    groups: { enemies: { en: 'Enemies', zh: '敌人' } },
    factions: {},
    entries: [
      {
        id: 'enemies-test-00000001',
        category: 'enemies',
        group: 'enemies',
        uniqueName: '/Lotus/Types/Enemies/TestAvatar',
        nameEn: 'Test',
        nameZh: '测试',
        variant: 'Test Avatar',
        secret: false,
      },
    ],
  }
  const relics = {
    schemaVersion: 1,
    dataVersion: 'test',
    dataGeneratedAt: '2026-12-26T00:00:00.000Z',
    sources: [{ id: 'droptables', version: 'test' }],
    refinements: [
      { key: 'intact', en: 'Intact', zh: '完好' },
      { key: 'exceptional', en: 'Exceptional', zh: '卓越' },
      { key: 'flawless', en: 'Flawless', zh: '无瑕' },
      { key: 'radiant', en: 'Radiant', zh: '光辉' },
    ],
    eras: [{ key: 'axi', en: 'Axi', zh: '后纪' }],
    items: {
      'item-akstiletto-00000001': {
        en: 'Akstiletto Prime Barrel',
        zh: '雷克斯 Prime 枪管',
        ducats: 45,
        uniqueName: '/Lotus/Types/Recipes/Weapons/WeaponParts/AkstilettoPrimeBarrel',
      },
    },
    relics: [
      {
        id: 'relic-00000001',
        uniqueName: '/Lotus/Types/Game/Projections/T4VoidProjectionESilver',
        era: 'axi',
        code: 'A1',
        nameEn: 'Axi A1',
        nameZh: '后纪 A1',
        vaulted: true,
        rewards: [
          {
            itemId: 'item-akstiletto-00000001',
            uniqueName: '/Lotus/Types/Recipes/Weapons/WeaponParts/AkstilettoPrimeBarrel',
            rarity: 'Uncommon',
            chances: [11, 13, 17, 20],
          },
        ],
        locations: [],
      },
    ],
  }
  const ids: IdMap = {
    generatedAt: '2026-12-26T00:00:00.000Z',
    uniqueNameById: { 'relic-00000001': '/Lotus/Types/Game/Projections/T4VoidProjectionESilver' },
    legacyIdMap: { 'axi-a1': 'relic-00000001' },
  }
  const images: ImageMap = {
    generatedAt: '2026-12-26T00:00:00.000Z',
    entries: { '/Lotus/Powersuits/Ninja/Ninja': { url: 'https://example.test/Ash.png', source: 'wfcd' } },
  }
  const report: BuildReport = {
    generatedAt: '2026-12-26T00:00:00.000Z',
    dataVersion: 'test',
    catalog: {
      items: 1,
      mods: 0,
      resources: 0,
      dropNames: 1,
      dropRows: 1,
      places: 1,
      official: { itemsMatched: 1, modsMatched: 0, resourcesMatched: 0, recipesMatched: 0, iconsMatched: 0 },
      fallbacks: { itemsWithoutOfficial: 0, modsWithoutOfficial: 0, resourcesWithoutOfficial: 0 },
      zhFallbacks: { items: 0, mods: 0, resources: 0 },
    },
    codex: { entries: 1, counts: { enemies: 1 }, official: { enemies: 1, conservation: 0, objects: 0, lore: 0, quests: 0, fish: 0 } },
    relics: { relics: 1, rewardItems: 1, refinementBlocksParsed: 0, officialRewardRelics: 1, officialMetadataRelics: 1, legacyIdsMapped: 1 },
    images: { official: 0, wfcd: 1, missing: 0 },
    warnings: [],
  }
  return { catalog, codex, relics, ids, images, report }
}

describe('dataset emit/load/verify', () => {
  it('round-trips split json artifacts', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wfnexus-codex-test-'))
    try {
      const fx = fixtures()
      const manifest = await emitDataset({
        catalog: fx.catalog,
        codex: fx.codex,
        relics: fx.relics,
        ids: fx.ids,
        images: fx.images,
        report: fx.report,
        sources: [{ id: 'public-export', version: 'test' }],
        dataVersion: 'test',
        generatedAt: '2026-12-26T00:00:00.000Z',
      }, dir)
      expect(manifest.modules.catalog?.counts.items).toBe(1)
      const loadedManifest = await loadDatasetManifest(dir)
      expect(loadedManifest.dataVersion).toBe('test')
      const catalog = await loadCatalogSnapshot(dir)
      expect(catalog.items[0]?.uniqueName).toBe('/Lotus/Powersuits/Ninja/Ninja')
      expect(catalog.dropRows).toEqual([[0, 0, 0, 10]])
      expect((await loadCodexSnapshot(dir)).entries).toHaveLength(1)
      expect((await loadRelicsSnapshot(dir)).relics).toHaveLength(1)
      expect((await loadIdMap(dir)).legacyIdMap['axi-a1']).toBe('relic-00000001')
      expect((await loadImageMap(dir)).entries['/Lotus/Powersuits/Ninja/Ninja']?.source).toBe('wfcd')
      expect(await verifyManifestFiles(dir)).toEqual([])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('official droptables artifact', () => {
  it('emits and reloads split section files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wfnexus-codex-dt-'))
    try {
      const fx = fixtures()
      const sections = [
        {
          id: 'missionRewards',
          title: 'Missions:',
          entries: [
            {
              section: 'missionRewards',
              source: 'Mercury/Apollodorus (Survival)',
              rotation: 'Rotation A',
              item: '100 Endo',
              rarity: 'Very Common',
              chance: 50,
            },
          ],
        },
      ]
      const manifest = await emitDataset(
        {
          catalog: fx.catalog,
          codex: fx.codex,
          relics: fx.relics,
          droptables: { sections, sourceUrl: 'https://example.test/droptables' },
          ids: fx.ids,
          images: fx.images,
          report: fx.report,
          sources: [{ id: 'public-export', version: 'test' }],
          dataVersion: 'test',
          generatedAt: '2026-12-26T00:00:00.000Z',
        },
        dir,
      )
      expect(manifest.modules.droptables?.counts).toMatchObject({ sections: 1, totalEntries: 1, missionRewards: 1 })
      const meta = await loadDroptablesMeta(dir)
      expect(meta.source.url).toBe('https://example.test/droptables')
      expect(meta.sections).toEqual([{ id: 'missionRewards', title: 'Missions:', count: 1 }])
      expect(await loadDroptableSection('missionRewards', dir)).toEqual(sections[0]?.entries)
      expect((await loadDroptablesSections(dir)).length).toBe(1)
      expect(await verifyManifestFiles(dir)).toEqual([])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('snapshot validators', () => {
  it('accepts fixture snapshots', () => {
    const fx = fixtures()
    expect(validateCatalogSnapshot(fx.catalog as never)).toEqual([])
    expect(validateCodexSnapshot(fx.codex as never)).toEqual([])
    expect(validateRelicsSnapshot(fx.relics as never)).toEqual([])
  })

  it('reports invalid references', () => {
    const fx = fixtures()
    fx.catalog.dropRows = [[9, 9, 9, 10]] as never
    fx.relics.relics[0].rewards[0].itemId = 'missing-item'
    expect(validateCatalogSnapshot(fx.catalog as never).length).toBeGreaterThan(0)
    expect(validateRelicsSnapshot(fx.relics as never).length).toBeGreaterThan(0)
  })
})
