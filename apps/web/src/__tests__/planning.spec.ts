import { describe, expect, it } from 'vitest'
import {
  GUEST_MATERIALS_STORAGE_KEY,
  addGuestMaterialGoal,
  clearGuestMaterials,
  deleteGuestMaterialGoal,
  emptyGuestMaterials,
  guestMaterialGoalName,
  guestMaterialGoalType,
  hasGuestMaterials,
  loadGuestMaterials,
  saveGuestMaterials,
  sortMaterialGoals,
  toGuestMaterialMergePayload,
  updateGuestMaterialGoal,
  type GuestMaterialGoalInput,
} from '@/lib/planning'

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

function materialInput(overrides: Partial<GuestMaterialGoalInput> = {}): GuestMaterialGoalInput {
  return {
    resourceId: 'res-plastids-5f084c6e',
    uniqueName: '/Lotus/Types/Items/MiscItems/Plastids',
    nameEn: 'Plastids',
    nameZh: '生物质',
    typeNameEn: 'Resource',
    typeNameZh: '资源',
    imageUrl: 'https://example.test/ComponentPlastids.png',
    dropCount: 12,
    ...overrides,
  }
}

describe('guest material goal storage helpers', () => {
  it('loads empty state for missing or malformed storage', () => {
    expect(loadGuestMaterials(memoryStorage())).toEqual({ materials: [] })
    expect(
      loadGuestMaterials(memoryStorage({ [GUEST_MATERIALS_STORAGE_KEY]: 'not-json' })),
    ).toEqual({ materials: [] })
    expect(
      loadGuestMaterials(
        memoryStorage({ [GUEST_MATERIALS_STORAGE_KEY]: JSON.stringify({ materials: 'bad' }) }),
      ),
    ).toEqual({ materials: [] })
  })

  it('saves, reloads, deduplicates by resource and clears guest materials', () => {
    const storage = memoryStorage()
    const first = addGuestMaterialGoal(emptyGuestMaterials(), materialInput(), NOW)
    expect(first.materials).toHaveLength(1)
    expect(hasGuestMaterials(first)).toBe(true)
    expect(first.materials[0]).toMatchObject({
      resourceId: 'res-plastids-5f084c6e',
      nameEn: 'Plastids',
      nameZh: '生物质',
      typeNameEn: 'Resource',
      typeNameZh: '资源',
      quantity: 1,
      completed: false,
      createdAt: NOW,
    })
    expect(first.materials[0]!.id).toMatch(/^[0-9a-f-]{36}$/i)

    const duplicate = addGuestMaterialGoal(first, materialInput(), NOW)
    expect(duplicate.materials).toHaveLength(1)

    saveGuestMaterials(first, storage)
    expect(loadGuestMaterials(storage)).toEqual(first)
    expect(
      loadGuestMaterials(
        memoryStorage({
          [GUEST_MATERIALS_STORAGE_KEY]: JSON.stringify({
            materials: [
              { ...first.materials[0], id: 'not-a-uuid' },
              { ...first.materials[0], resourceId: '' },
              { ...first.materials[0], quantity: 0 },
              first.materials[0],
              first.materials[0],
            ],
          }),
        }),
      ).materials,
    ).toHaveLength(1)

    clearGuestMaterials(storage)
    expect(loadGuestMaterials(storage)).toEqual({ materials: [] })
  })

  it('updates quantities and completion, deletes, localizes and merges', () => {
    const base = addGuestMaterialGoal(emptyGuestMaterials(), materialInput(), NOW)
    const goal = base.materials[0]!
    const second = addGuestMaterialGoal(
      base,
      materialInput({
        resourceId: 'res-rubedo-3a545d53',
        uniqueName: '/Lotus/Types/Items/MiscItems/Rubedo',
        nameEn: 'Rubedo',
        nameZh: '红化结晶',
      }),
      '2026-12-22T12:05:00.000Z',
    )
    expect(second.materials).toHaveLength(2)

    const progressed = updateGuestMaterialGoal(
      second,
      goal.id,
      { quantity: 500, progress: 120 },
      NOW,
    )
    expect(progressed.materials[0]).toMatchObject({
      quantity: 500,
      progress: 120,
      completed: false,
    })
    const completed = updateGuestMaterialGoal(progressed, goal.id, { progress: 500 }, NOW)
    expect(completed.materials[0]).toMatchObject({ quantity: 500, progress: 500, completed: true })
    const updated = updateGuestMaterialGoal(completed, goal.id, { quantity: 400 }, NOW)
    expect(updated.materials[0]).toMatchObject({ quantity: 400, progress: 400, completed: true })
    expect(
      updateGuestMaterialGoal(updated, goal.id, { quantity: 0 }, NOW).materials[0]?.quantity,
    ).toBe(400)
    expect(updateGuestMaterialGoal(updated, 'missing', { completed: false })).toBe(updated)

    expect(guestMaterialGoalName(goal, 'zh-CN')).toBe('生物质')
    expect(guestMaterialGoalName(goal, 'en')).toBe('Plastids')
    expect(guestMaterialGoalType(goal, 'zh-CN')).toBe('资源')
    expect(guestMaterialGoalType(goal, 'en')).toBe('Resource')

    const sorted = sortMaterialGoals([
      { completed: true, createdAt: NOW },
      { completed: false, createdAt: '2026-12-22T12:05:00.000Z' },
    ])
    expect(sorted.map((item) => item.completed)).toEqual([false, true])

    expect(toGuestMaterialMergePayload(updated)).toEqual([
      {
        id: goal.id,
        resourceId: goal.resourceId,
        quantity: 400,
        progress: 400,
        completed: true,
      },
      {
        id: second.materials[1]!.id,
        resourceId: 'res-rubedo-3a545d53',
        quantity: 1,
        progress: 0,
        completed: false,
      },
    ])

    const deleted = deleteGuestMaterialGoal(updated, goal.id)
    expect(deleted.materials).toHaveLength(1)
    expect(hasGuestMaterials(emptyGuestMaterials())).toBe(false)
  })
})
