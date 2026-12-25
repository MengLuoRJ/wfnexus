import { describe, expect, it } from 'vitest'
import type { CraftingTargetSummary, CraftingTreeNode } from '@/api/crafting'
import {
  GUEST_CRAFTING_STORAGE_KEY,
  MAX_ACTIVE_CRAFTING_GOALS,
  activeCraftingGoals,
  addGuestCraftingGoal,
  canAddCraftingGoal,
  clearGuestCrafting,
  deleteGuestCraftingGoal,
  emptyGuestCrafting,
  flattenCraftingTree,
  formatBuildSeconds,
  guestCraftingGoalName,
  guestCraftingStorageKey,
  guestGoalInputFromTarget,
  hasGuestCrafting,
  loadGuestCrafting,
  saveGuestCrafting,
  toGuestCraftingMergePayload,
  updateGuestCraftingGoal,
  type GuestCraftingGoal,
} from '@/lib/crafting'

const NOW = '2026-12-22T12:00:00.000Z'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem(key: string) {
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      data.set(key, value)
    },
    removeItem(key: string) {
      data.delete(key)
    },
  }
}

function makeTarget(overrides: Partial<CraftingTargetSummary> = {}): CraftingTargetSummary {
  return {
    id: 'item-excalibur-c276ff4d',
    uniqueName: '/Lotus/Powersuits/Excalibur/Excalibur',
    name: 'Excalibur',
    nameEn: 'Excalibur',
    nameZh: '圣剑',
    categoryKey: 'warframes',
    categoryName: 'Warframes',
    type: 'Warframe',
    typeName: 'Warframe',
    typeNameEn: 'Warframe',
    typeNameZh: '战甲',
    imageUrl: null,
    isPrime: false,
    tradable: true,
    credits: 25000,
    buildTime: 259200,
    ...overrides,
  }
}

function addGoal(quantityBuildTime = 3600) {
  const base = addGuestCraftingGoal(
    emptyGuestCrafting(),
    {
      targetId: `target-${quantityBuildTime}`,
      uniqueName: `/Lotus/Test/${quantityBuildTime}`,
      nameEn: 'Braton',
      nameZh: '布莱顿',
      typeNameEn: 'Rifle',
      typeNameZh: '步枪',
      typeName: 'Rifle',
      imageUrl: null,
      isPrime: false,
      buildTime: quantityBuildTime,
    },
    NOW,
  )
  return base.goals[0]!
}

describe('guest crafting storage helpers', () => {
  it('loads empty state for missing or malformed storage', () => {
    expect(loadGuestCrafting(memoryStorage())).toEqual({ goals: [] })
    expect(
      loadGuestCrafting(memoryStorage({ [GUEST_CRAFTING_STORAGE_KEY]: 'not-json' })),
    ).toEqual({ goals: [] })
    expect(
      loadGuestCrafting(
        memoryStorage({ [GUEST_CRAFTING_STORAGE_KEY]: JSON.stringify({ goals: 'bad' }) }),
      ),
    ).toEqual({ goals: [] })
  })

  it('saves, reloads, deduplicates by target and clears guest goals', () => {
    const storage = memoryStorage()
    const target = makeTarget()
    const first = addGuestCraftingGoal(
      emptyGuestCrafting(),
      guestGoalInputFromTarget(target),
      NOW,
    )
    expect(first.goals).toHaveLength(1)
    expect(hasGuestCrafting(first)).toBe(true)
    expect(first.goals[0]).toMatchObject({
      targetId: target.id,
      nameEn: 'Excalibur',
      nameZh: '圣剑',
      quantity: 1,
      status: 'planned',
      startedAt: null,
      finishAt: null,
      createdAt: NOW,
    })
    expect(first.goals[0]!.id).toMatch(/^[0-9a-f-]{36}$/i)

    const duplicate = addGuestCraftingGoal(
      first,
      guestGoalInputFromTarget(target),
      NOW,
    )
    expect(duplicate).toBe(first)

    saveGuestCrafting(first, storage)
    const loaded = loadGuestCrafting(storage)
    expect(loaded.goals).toHaveLength(1)
    expect(loaded.goals[0]!.id).toBe(first.goals[0]!.id)

    const corrupt = loadGuestCrafting(
      memoryStorage({
        [GUEST_CRAFTING_STORAGE_KEY]: JSON.stringify({
          goals: [
            { ...first.goals[0], id: 'not-a-uuid' },
            { ...first.goals[0], quantity: 0 },
            first.goals[0],
            { ...first.goals[0], id: '00000000-0000-4000-8000-000000000002' },
          ],
        }),
      }),
    )
    expect(corrupt.goals).toHaveLength(1)

    clearGuestCrafting(storage)
    expect(loadGuestCrafting(storage)).toEqual({ goals: [] })
  })

  it('isolates guest crafting goals by realm and migrates legacy storage once', () => {
    const target = makeTarget()
    const globalState = addGuestCraftingGoal(
      emptyGuestCrafting(),
      guestGoalInputFromTarget(target),
      NOW,
    )
    const cnState = addGuestCraftingGoal(
      emptyGuestCrafting(),
      guestGoalInputFromTarget({ ...target, id: 'target-cn', uniqueName: target.uniqueName + 'CN' }),
      NOW,
    )
    const storage = memoryStorage({
      [GUEST_CRAFTING_STORAGE_KEY]: JSON.stringify(globalState),
    })

    expect(loadGuestCrafting(storage, 'global')).toEqual(globalState)
    expect(storage.getItem(GUEST_CRAFTING_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(guestCraftingStorageKey('global'))).toBeTruthy()
    expect(loadGuestCrafting(storage, 'cn')).toEqual(emptyGuestCrafting())

    saveGuestCrafting(cnState, storage, 'cn')
    expect(loadGuestCrafting(storage, 'cn')).toEqual(cnState)
    expect(loadGuestCrafting(storage, 'global')).toEqual(globalState)

    clearGuestCrafting(storage, 'cn')
    expect(loadGuestCrafting(storage, 'cn')).toEqual(emptyGuestCrafting())
    expect(loadGuestCrafting(storage, 'global')).toEqual(globalState)
  })

  it('caps active goals and allows done goals without blocking new targets', () => {
    const baseGoals = Array.from({ length: MAX_ACTIVE_CRAFTING_GOALS }, (_, index) => ({
      targetId: `t-${index}`,
      status: 'planned' as const,
    }))
    expect(canAddCraftingGoal(baseGoals, 'new-target')).toBe(false)
    expect(canAddCraftingGoal(baseGoals, 't-0')).toBe(false)
    expect(
      canAddCraftingGoal([...baseGoals.slice(1), { targetId: 'done-1', status: 'done' }], 'new'),
    ).toBe(true)
    expect(activeCraftingGoals(baseGoals).length).toBe(MAX_ACTIVE_CRAFTING_GOALS)
  })
})

describe('guest crafting goal mutations', () => {
  it('tracks crafting countdowns and clears them when leaving crafting', () => {
    const goal = addGoal(3600)
    const started = updateGuestCraftingGoal(
      { goals: [goal] },
      goal.id,
      { status: 'crafting' },
      NOW,
    ).goals[0]!
    expect(started.status).toBe('crafting')
    expect(started.startedAt).toBe(NOW)
    expect(started.finishAt).toBe('2026-12-22T13:00:00.000Z')

    const reset = updateGuestCraftingGoal(
      { goals: [started] },
      goal.id,
      { finishAt: null },
      '2026-12-22T12:10:00.000Z',
    ).goals[0]!
    expect(reset.finishAt).toBe('2026-12-22T13:10:00.000Z')

    const farming = updateGuestCraftingGoal(
      { goals: [reset] },
      goal.id,
      { status: 'farming' },
      '2026-12-22T12:20:00.000Z',
    ).goals[0]!
    expect(farming.startedAt).toBeNull()
    expect(farming.finishAt).toBeNull()

    const done = updateGuestCraftingGoal(
      { goals: [farming] },
      goal.id,
      { status: 'done' },
      '2026-12-22T12:30:00.000Z',
    ).goals[0]!
    expect(done.status).toBe('done')
  })

  it('updates quantities safely, deletes goals and localizes names', () => {
    const goal = addGoal()
    const changed = updateGuestCraftingGoal(
      { goals: [goal] },
      goal.id,
      { quantity: 5 },
      NOW,
    ).goals[0]!
    expect(changed.quantity).toBe(5)

    const invalid = updateGuestCraftingGoal(
      { goals: [changed] },
      goal.id,
      { quantity: 1000 },
      NOW,
    ).goals[0]!
    expect(invalid.quantity).toBe(5)

    expect(guestCraftingGoalName(goal, 'zh-CN')).toBe('布莱顿')
    expect(guestCraftingGoalName(goal, 'en')).toBe('Braton')

    expect(deleteGuestCraftingGoal({ goals: [goal] }, goal.id).goals).toEqual([])
  })

  it('builds merge payloads and ignores non-uuid ids', () => {
    const goal = addGoal(3600)
    const crafting = updateGuestCraftingGoal(
      { goals: [goal] },
      goal.id,
      { status: 'crafting', quantity: 2 },
      NOW,
    )
    const payload = toGuestCraftingMergePayload(crafting)
    expect(payload).toEqual([
      {
        id: goal.id,
        targetId: goal.targetId,
        quantity: 2,
        status: 'crafting',
        startedAt: NOW,
        finishAt: '2026-12-22T13:00:00.000Z',
      },
    ])
    const bad = { ...goal, id: 'legacy-id' } as GuestCraftingGoal
    expect(
      loadGuestCrafting(
        memoryStorage({
          [GUEST_CRAFTING_STORAGE_KEY]: JSON.stringify({ goals: [bad] }),
        }),
      ).goals,
    ).toEqual([])
  })
})

describe('crafting tree and time helpers', () => {
  it('flattens recipe trees in depth-first order', () => {
    const leaf: CraftingTreeNode = {
      uniqueName: 'leaf',
      name: 'Ferrite',
      count: 100,
      kind: 'resource',
      isPrime: false,
      entity: null,
      imageUrl: null,
      recipe: null,
      children: [],
    }
    const root: CraftingTreeNode = {
      uniqueName: 'root',
      name: 'Excalibur',
      count: 1,
      kind: 'item',
      isPrime: false,
      entity: null,
      imageUrl: null,
      recipe: { credits: 25000, buildTime: 3600, perUnitCredits: 25000, perUnitBuildTime: 3600 },
      children: [
        {
          ...leaf,
          uniqueName: 'chassis',
          name: 'Chassis',
          kind: 'component',
          recipe: { credits: 15000, buildTime: 60, perUnitCredits: 15000, perUnitBuildTime: 60 },
          children: [leaf],
        },
      ],
    }
    expect(flattenCraftingTree(root).map((row) => [row.node.name, row.depth])).toEqual([
      ['Excalibur', 0],
      ['Chassis', 1],
      ['Ferrite', 2],
    ])
  })

  it('formats build durations with days, hours, minutes and seconds', () => {
    const units = { d: 'd', h: 'h', m: 'm', s: 's' }
    expect(formatBuildSeconds(0, units)).toBe('0s')
    expect(formatBuildSeconds(45, units)).toBe('45s')
    expect(formatBuildSeconds(3660, units)).toBe('1h 1m')
    expect(formatBuildSeconds(90061, units)).toBe('1d 1h')
  })
})
