import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchComponentDetail,
  fetchComponents,
  fetchConsumables,
  fetchCosmetics,
  fetchCurrencies,
  fetchGamedataOverview,
  fetchRailjack,
  fetchRailjackDetail,
} from '@/api/gamedata'
import {
  GAMEDATA_HOME_ICON,
  GAMEDATA_MODULE_ICONS,
  GAMEDATA_MODULE_KEYS,
  canExpandGamedataRecipeComponent,
  gamedataDropsToEntries,
  gamedataEntityRoute,
  isGamedataModuleKey,
  parseComponentKind,
  parseConsumableKind,
  parseCosmeticKind,
  parseCurrencyKey,
  parseRailjackCategory,
  parseRailjackHouse,
  parseRailjackMark,
} from '@/lib/gamedata'

const mocks = vi.hoisted(() => ({
  get: vi.fn<(url: string, config?: unknown) => Promise<{ data: unknown }>>(),
  getActiveRealm: vi.fn<() => 'global' | 'cn'>(() => 'cn'),
}))

vi.mock('@/api/http', () => ({ http: { get: mocks.get } }))
vi.mock('@/lib/app-context', () => ({ getActiveRealm: mocks.getActiveRealm }))

describe('gamedata helpers', () => {
  it('defines module keys and icons', () => {
    expect(GAMEDATA_MODULE_KEYS).toEqual([
      'components',
      'cosmetics',
      'currencies',
      'consumables',
      'railjack',
    ])
    for (const key of GAMEDATA_MODULE_KEYS) {
      expect(GAMEDATA_MODULE_ICONS[key]).toMatch(/^i-tabler-/)
    }
    expect(GAMEDATA_HOME_ICON).toMatch(/^i-tabler-/)
  })

  it('validates module keys and filter values', () => {
    expect(isGamedataModuleKey('components')).toBe(true)
    expect(isGamedataModuleKey('railjack')).toBe(true)
    expect(isGamedataModuleKey('catalog')).toBe(false)
    expect(isGamedataModuleKey(null)).toBe(false)

    expect(parseComponentKind('blueprint')).toBe('blueprint')
    expect(parseComponentKind('unknown')).toBeNull()
    expect(parseCosmeticKind('ephemera')).toBe('ephemera')
    expect(parseCosmeticKind('')).toBeNull()
    expect(parseConsumableKind('booster')).toBe('booster')
    expect(parseConsumableKind('bundle')).toBeNull()
    expect(parseCurrencyKey('kuva')).toBe('kuva')
    expect(parseCurrencyKey('creds')).toBeNull()
    expect(parseRailjackHouse('Lavan')).toBe('Lavan')
    expect(parseRailjackHouse('lavan')).toBeNull()
    expect(parseRailjackCategory('reactor')).toBe('reactor')
    expect(parseRailjackCategory('hull')).toBeNull()
    expect(parseRailjackMark('IV')).toBe('IV')
    expect(parseRailjackMark('V')).toBeNull()
  })

  it('resolves entity links for gamedata and codex entities', () => {
    expect(gamedataEntityRoute({ module: 'components', kind: 'component', id: 'comp-1' })).toEqual({
      name: 'gamedata-detail',
      params: { module: 'components', id: 'comp-1' },
    })
    expect(gamedataEntityRoute({ module: 'railjack', kind: 'railjack', id: 'rail-1' })).toEqual({
      name: 'gamedata-detail',
      params: { module: 'railjack', id: 'rail-1' },
    })
    expect(gamedataEntityRoute({ module: 'catalog', kind: 'item', id: 'item-1' })).toEqual({
      name: 'codex-item-detail',
      params: { id: 'item-1' },
    })
    expect(gamedataEntityRoute({ module: 'catalog', kind: 'mod', id: 'mod-1' })).toEqual({
      name: 'codex-mod-detail',
      params: { id: 'mod-1' },
    })
    expect(gamedataEntityRoute({ module: 'catalog', kind: 'resource', id: 'res-1' })).toEqual({
      name: 'codex-resource-detail',
      params: { id: 'res-1' },
    })
    expect(gamedataEntityRoute({ module: 'relics', kind: 'relic', id: 'relic-1' })).toEqual({
      name: 'relics',
      query: { relic: 'relic-1' },
    })
    expect(gamedataEntityRoute(null)).toBeNull()
  })

  it('maps gamedata drops to database drop entries', () => {
    expect(
      gamedataDropsToEntries([{ place: 'Ceres/Ker (Caches)', rarity: 'Rare', chance: 7.14 }]),
    ).toEqual([
      {
        place: 'Ceres/Ker (Caches)',
        rarityKey: 'Rare',
        rarity: 'Rare',
        chance: 7.14,
        source: null,
        relicEra: null,
        codexEntryId: null,
      },
    ])
  })

  it('guards recursive component recipe expansion', () => {
    expect(
      canExpandGamedataRecipeComponent(
        { module: 'components', kind: 'component', id: 'comp-1' },
        0,
        [],
      ),
    ).toBe(true)
    expect(
      canExpandGamedataRecipeComponent(
        { module: 'components', kind: 'component', id: 'comp-1' },
        0,
        ['comp-1'],
      ),
    ).toBe(false)
    expect(
      canExpandGamedataRecipeComponent({ module: 'catalog', kind: 'resource', id: 'res-1' }, 0, []),
    ).toBe(false)
    expect(
      canExpandGamedataRecipeComponent(
        { module: 'components', kind: 'component', id: 'comp-1' },
        6,
        [],
      ),
    ).toBe(false)
  })
})

describe('gamedata api client', () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.get.mockResolvedValue({ data: {} })
    mocks.getActiveRealm.mockReturnValue('cn')
  })

  it('requests the overview with realm and lang', async () => {
    await fetchGamedataOverview('en')
    expect(mocks.get).toHaveBeenCalledWith('/api/v1/gamedata/overview', {
      params: { realm: 'cn', lang: 'en' },
    })
  })

  it('passes component filters and pagination', async () => {
    await fetchComponents('zh-CN', {
      q: '  Ash  ',
      kind: 'part',
      parentId: 'component-1',
      variant: 'day',
      page: 2,
    })
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/components', {
      params: {
        realm: 'cn',
        lang: 'zh-CN',
        q: 'Ash',
        kind: 'part',
        parentId: 'component-1',
        variant: 'day',
        page: '2',
      },
    })

    await fetchComponents('en')
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/components', {
      params: { realm: 'cn', lang: 'en' },
    })
  })

  it('passes module filters for cosmetics, currencies, consumables and railjack', async () => {
    mocks.getActiveRealm.mockReturnValue('global')

    await fetchCosmetics('en', { q: 'skin', kind: 'skin', page: 3 })
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/cosmetics', {
      params: { realm: 'global', lang: 'en', q: 'skin', kind: 'skin', page: '3' },
    })

    await fetchCurrencies('en', { key: 'kuva' })
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/currencies', {
      params: { realm: 'global', lang: 'en', key: 'kuva' },
    })

    await fetchConsumables('en', { kind: 'booster' })
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/consumables', {
      params: { realm: 'global', lang: 'en', kind: 'booster' },
    })

    await fetchRailjack('en', {
      house: 'Lavan',
      category: 'engine',
      mark: 'III',
      page: 2,
    })
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/railjack', {
      params: {
        realm: 'global',
        lang: 'en',
        house: 'Lavan',
        category: 'engine',
        mark: 'III',
        page: '2',
      },
    })
  })

  it('encodes detail ids and includes realm and lang', async () => {
    await fetchComponentDetail('en', 'component/with space')
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/components/component%2Fwith%20space', {
      params: { realm: 'cn', lang: 'en' },
    })

    await fetchRailjackDetail('zh-CN', 'rail-1')
    expect(mocks.get).toHaveBeenLastCalledWith('/api/v1/railjack/rail-1', {
      params: { realm: 'cn', lang: 'zh-CN' },
    })
  })
})
