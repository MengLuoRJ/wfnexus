import { describe, expect, it } from 'vitest'
import type { NightwaveChallenge, WorldStateDto } from '@/api/worldstate'
import {
  GUEST_TODOS_STORAGE_KEY,
  addGuestCustomTodo,
  buildSystemTasks,
  clearGuestTodos,
  currentDailyCycleKey,
  currentWeeklyCycleKey,
  deleteGuestCustomTodo,
  deleteGuestSystemTodo,
  emptyGuestTodos,
  findGuestSystemTodo,
  groupSystemTasks,
  guestTodosStorageKey,
  hasGuestTodos,
  inferSystemCategory,
  isCycleCompleted,
  loadGuestTodos,
  saveGuestTodos,
  sortCustomTodos,
  taskToSystemTodoInput,
  toGuestMergePayload,
  updateGuestCustomTodo,
  upsertGuestSystemTodo,
  type GuestTodoState,
} from '@/lib/todos'

const activation = '2026-12-22T12:00:00.000Z'
const daily = '2026-12-22T17:00:00.000Z'
const weekly = '2026-12-28T00:00:00.000Z'

function makeChallenge(overrides: Partial<NightwaveChallenge>): NightwaveChallenge {
  return {
    id: 'challenge-1',
    title: 'Challenge',
    description: 'Desc',
    reputation: 1000,
    isDaily: false,
    isElite: false,
    isPermanent: false,
    activation,
    expiry: daily,
    ...overrides,
  }
}

function makeWorldState(overrides: Partial<WorldStateDto> = {}): WorldStateDto {
  const cycle = { id: 'c', state: 'day', stateKey: 'day', activation, expiry: daily }
  return {
    meta: {
      schemaVersion: 1,
      realm: 'global',
      platform: 'pc',
      lang: 'zh-CN',
      generatedAt: activation,
      expiresAt: daily,
      stale: false,
      serverTime: activation,
      source: 'upstream',
    },
    world: {
      time: activation,
      buildLabel: 'build',
      dailyReset: daily,
      weeklyReset: weekly,
    },
    cycles: {
      earth: cycle,
      cetus: cycle,
      vallis: cycle,
      cambion: cycle,
      zariman: cycle,
      duviri: { ...cycle, choices: [] },
    },
    sortie: {
      id: 'sortie-1',
      activation,
      expiry: daily,
      rewardPool: 'Sortie',
      rewards: [],
      boss: 'Boss',
      faction: 'Grineer',
      factionKey: 'FC_GRINEER',
      missions: [
        {
          node: 'Node A',
          nodeKey: 'A',
          missionType: 'Exterminate',
          missionTypeKey: 'MT_EXTERMINATE',
        },
        {
          node: 'Node B',
          nodeKey: 'B',
          missionType: 'Spy',
          missionTypeKey: 'MT_SPY',
        },
      ],
    },
    archonHunt: {
      id: 'archon-1',
      activation,
      expiry: weekly,
      rewardPool: 'Archon',
      rewards: [],
      boss: 'Archon Boss',
      faction: 'Narmer',
      factionKey: 'FC_NARMER',
      missions: [
        {
          node: 'Node C',
          nodeKey: 'C',
          missionType: 'Defense',
          missionTypeKey: 'MT_DEFENSE',
        },
      ],
    },
    syndicates: [
      {
        id: 'syn-1',
        syndicate: 'Steel Meridian',
        syndicateKey: 'Steel Meridian',
        activation,
        expiry: daily,
        nodes: [
          {
            nodeKey: 'S1',
            nodeName: 'Node S1',
            missionType: 'Survival',
            minEnemyLevel: 10,
            maxEnemyLevel: 15,
            standing: 2250,
          },
        ],
      },
    ],
    arbitration: {
      nodeKey: 'N',
      node: 'Node N',
      missionType: 'Survival',
      missionTypeKey: 'Survival',
      faction: 'Corpus',
      factionKey: 'Corpus',
      activation,
      expiry: daily,
    },
    arbitrationSchedule: [],
    bounties: [],
    voidTrader: {
      id: 'trader-1',
      character: 'Baro',
      location: 'Relay',
      activation,
      expiry: weekly,
      active: true,
      inventory: [],
    },
    vaultTrader: null,
    flashSales: [],
    weaponShops: [],
    darvo: null,
    nightwave: {
      id: 'nw-1',
      season: 10,
      tag: 'Tag',
      phase: 1,
      activation,
      expiry: weekly,
      activeChallenges: [
        makeChallenge({ id: 'd1', isDaily: true }),
        makeChallenge({ id: 'd2', isDaily: true }),
        makeChallenge({ id: 'w1', expiry: weekly }),
        makeChallenge({ id: 'e1', isElite: true, expiry: weekly }),
        makeChallenge({ id: 'p1', isPermanent: true, expiry: null }),
      ],
    },
    steelPath: {
      activation,
      expiry: weekly,
      currentReward: { name: 'Umbra Forma 蓝图', cost: 150, iconUrl: null, mod: null },
      rotation: [],
      evergreens: [],
      incursions: {
        activation,
        expiry: daily,
        nodes: [
          { nodeKey: 'I1', nodeName: 'Node I1', missionType: 'Survival' },
          { nodeKey: 'I2', nodeName: 'Node I2', missionType: 'Defense' },
        ],
      },
    },
    archimedea: [
      {
        id: 'arch-1',
        typeId: 'deep',
        typeKey: 'deep',
        activation,
        expiry: weekly,
        personalModifiers: [],
        missions: [
          {
            faction: 'Corpus',
            factionKey: 'FC_CORPUS',
            missionType: 'Survival',
            missionTypeKey: 'MT_SURVIVAL',
            deviation: null,
            risks: [],
          },
        ],
        rewards: [],
      },
    ],
    descendia: null,
    clanWeekly: { weeks: [], updatedAt: weekly, expiresAt: weekly },
    alerts: [],
    invasions: [],
    globalUpgrades: [],
    constructionProgress: null,
    constructionProjects: [],
    conclaveChallenges: [],
    acrithisShop: { sourceVersion: 'test', dataGeneratedAt: activation, sections: [] },
    news: [],
    events: [
      {
        id: 'event-1',
        activation,
        expiry: weekly,
        description: 'Limited Operation',
        node: 'Node E',
        faction: 'Grineer',
        currentScore: 0,
        maximumScore: 100,
      },
      {
        id: 'event-2',
        activation,
        expiry: null,
        description: 'No end',
        node: null,
        faction: null,
        currentScore: 0,
        maximumScore: 0,
      },
    ],
    sentientOutpost: null,
    calendar: null,
    ...overrides,
  }
}

const fakeTranslate = (key: string, params?: Record<string, unknown>) =>
  params ? `${key}:${JSON.stringify(params)}` : key

class FakeStorage {
  private map = new Map<string, string>()

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }
}

describe('system task generation', () => {
  it('summarizes world state into categorized tasks with cycle keys', () => {
    const tasks = buildSystemTasks(makeWorldState(), fakeTranslate)
    const bySource = new Map(tasks.map((task) => [task.sourceKey, task]))

    expect(tasks.map((task) => task.sourceKey)).toEqual([
      'sortie',
      'arbitration',
      'steelPathIncursions',
      'nightwaveDaily',
      'archonHunt',
      'nightwaveWeekly',
      'archimedea.deep',
      'steelPathShop',
      'voidTrader',
      'event.event-1',
    ])
    expect(bySource.get('sortie')).toMatchObject({
      category: 'daily',
      cycleKey: `${activation}|${daily}`,
      subtitle: 'Exterminate · Spy',
      dueAt: daily,
    })
    expect(bySource.get('arbitration')).toMatchObject({
      category: 'daily',
      subtitle: 'Survival · Node N',
    })
    expect(bySource.get('steelPathIncursions')).toMatchObject({
      category: 'daily',
      subtitle: 'Node I1 · Node I2',
    })
    expect(bySource.get('nightwaveDaily')).toMatchObject({
      category: 'daily',
      cycleKey: daily,
      dueAt: daily,
    })
    expect(bySource.get('nightwaveDaily')?.title).toContain('"count":2')
    expect(bySource.get('archonHunt')).toMatchObject({
      category: 'weekly',
      cycleKey: `${activation}|${weekly}`,
      subtitle: 'Archon Boss',
    })
    expect(bySource.get('nightwaveWeekly')).toMatchObject({
      category: 'weekly',
      cycleKey: weekly,
    })
    expect(bySource.get('nightwaveWeekly')?.title).toContain('"count":2')
    expect(bySource.get('steelPathShop')).toMatchObject({
      category: 'weekly',
      cycleKey: `${activation}|${weekly}`,
      dueAt: weekly,
    })
    expect(bySource.get('steelPathShop')?.subtitle).toContain('Umbra Forma 蓝图')
    expect(bySource.get('archimedea.deep')).toMatchObject({
      category: 'weekly',
      dueAt: weekly,
      subtitle: 'Survival',
    })
    expect(bySource.get('voidTrader')).toMatchObject({
      category: 'limited',
      cycleKey: `${activation}|${weekly}`,
    })
    expect(bySource.get('event.event-1')).toMatchObject({
      category: 'limited',
      title: 'Limited Operation',
      subtitle: 'Node E',
    })
    expect(bySource.has('event.event-2')).toBe(false)
  })

  it('adds a weekly clan initiative task when weekly rewards are present', () => {
    const state = makeWorldState({
      clanWeekly: {
        weeks: [
          {
            week: 671,
            bonusRegion: '水星',
            regionUniqueName: '/Lotus/Language/Locations/Mercury',
            rewards: [],
          },
        ],
        updatedAt: activation,
        expiresAt: weekly,
      },
    })
    const tasks = buildSystemTasks(state, fakeTranslate)
    const task = tasks.find((entry) => entry.sourceKey === 'clanWeekly')
    expect(task).toMatchObject({
      category: 'weekly',
      cycleKey: weekly,
      dueAt: weekly,
      subtitle:
        'todos.system.clanWeekly.subtitle:' + JSON.stringify({ region: '水星' }),
    })
    expect(inferSystemCategory('clanWeekly')).toBe('weekly')
  })

  it('changes cycle keys when daily or weekly resets roll over', () => {
    const first = buildSystemTasks(makeWorldState(), fakeTranslate)
    const nextState = makeWorldState()
    nextState.world.dailyReset = '2026-12-23T17:00:00.000Z'
    nextState.world.weeklyReset = '2027-01-04T00:00:00.000Z'
    const second = buildSystemTasks(nextState, fakeTranslate)

    const keys = (tasks: typeof first) =>
      Object.fromEntries(tasks.map((task) => [task.sourceKey, task.cycleKey]))
    expect(keys(second).nightwaveDaily).not.toBe(keys(first).nightwaveDaily)
    expect(keys(second).nightwaveWeekly).not.toBe(keys(first).nightwaveWeekly)
  })

  it('groups tasks in daily, weekly, limited order and omits empty groups', () => {
    const tasks = buildSystemTasks(makeWorldState(), fakeTranslate)
    const groups = groupSystemTasks(tasks)
    expect(groups.map((group) => group.category)).toEqual(['daily', 'weekly', 'limited'])
    expect(groupSystemTasks([])).toEqual([])
  })

  it('builds system todo input from a task', () => {
    const [sortie] = buildSystemTasks(makeWorldState(), fakeTranslate)
    expect(sortie && taskToSystemTodoInput(sortie, true)).toEqual({
      sourceKey: 'sortie',
      cycleKey: `${activation}|${daily}`,
      category: 'daily',
      recurring: true,
      title: 'todos.system.sortie.title',
      dueAt: daily,
      completed: true,
    })
    expect(sortie && taskToSystemTodoInput(sortie, false, false)).toMatchObject({
      recurring: false,
      completed: false,
    })
  })

  it('infers categories and computes daily/weekly cycle keys', () => {
    expect(inferSystemCategory('sortie')).toBe('daily')
    expect(inferSystemCategory('archonHunt')).toBe('weekly')
    expect(inferSystemCategory('archimedea.deep')).toBe('weekly')
    expect(inferSystemCategory('voidTrader')).toBe('limited')
    const wednesday = Date.parse('2026-12-23T12:00:00.000Z')
    expect(currentDailyCycleKey(wednesday)).toBe('2026-12-24T00:00:00.000Z')
    expect(currentWeeklyCycleKey(wednesday)).toBe('2026-12-28T00:00:00.000Z')
    expect(currentWeeklyCycleKey(Date.parse('2026-12-28T00:00:01.000Z'))).toBe(
      '2027-01-04T00:00:00.000Z',
    )
    expect(isCycleCompleted(true, 'a', 'a')).toBe(true)
    expect(isCycleCompleted(true, 'a', 'b')).toBe(false)
    expect(isCycleCompleted(false, null, null)).toBe(false)
    expect(isCycleCompleted(true, null, null)).toBe(true)
  })
})

describe('guest todo storage', () => {
  it('round-trips state and ignores malformed data', () => {
    const storage = new FakeStorage()
    expect(loadGuestTodos(storage)).toEqual(emptyGuestTodos())

    const state = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: '  Farm Axi A21  ', note: '  Hepit ' },
      '2026-12-22T12:00:00.000Z',
    )
    expect(state.custom[0]).toMatchObject({
      category: 'limited',
      recurring: false,
      cycleKey: null,
      quantity: 1,
      progress: 0,
      completed: false,
    })
    saveGuestTodos(state, storage)
    expect(storage.getItem(guestTodosStorageKey('global'))).toBeTruthy()
    expect(loadGuestTodos(storage)).toEqual(state)

    storage.setItem(guestTodosStorageKey('global'), '{bad json')
    expect(loadGuestTodos(storage)).toEqual(emptyGuestTodos())

    storage.setItem(
      guestTodosStorageKey('global'),
      JSON.stringify({ custom: [{ title: '' }] }),
    )
    expect(loadGuestTodos(storage)).toEqual(emptyGuestTodos())

    clearGuestTodos(storage)
    expect(storage.getItem(guestTodosStorageKey('global'))).toBeNull()
  })

  it('isolates guest todos by realm and migrates legacy storage once', () => {
    const storage = new FakeStorage()
    const globalState = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: 'Global task' },
      '2026-12-22T12:00:00.000Z',
    )
    const cnState = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: 'CN task' },
      '2026-12-22T12:00:01.000Z',
    )

    storage.setItem(GUEST_TODOS_STORAGE_KEY, JSON.stringify(globalState))
    expect(loadGuestTodos(storage, 'global')).toEqual(globalState)
    expect(storage.getItem(GUEST_TODOS_STORAGE_KEY)).toBeNull()
    expect(loadGuestTodos(storage, 'cn')).toEqual(emptyGuestTodos())

    saveGuestTodos(cnState, storage, 'cn')
    expect(loadGuestTodos(storage, 'cn')).toEqual(cnState)
    expect(loadGuestTodos(storage, 'global')).toEqual(globalState)

    clearGuestTodos(storage, 'cn')
    expect(loadGuestTodos(storage, 'cn')).toEqual(emptyGuestTodos())
    expect(loadGuestTodos(storage, 'global')).toEqual(globalState)
  })

  it('adds, updates, completes and deletes guest custom todos', () => {
    const createdAt = '2026-12-22T12:00:00.000Z'
    let state = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: '  First ', note: '   ' },
      createdAt,
    )
    expect(state.custom[0]).toMatchObject({
      title: 'First',
      note: null,
      completed: false,
      createdAt,
    })
    const id = state.custom[0]!.id
    expect(hasGuestTodos(state)).toBe(true)

    state = updateGuestCustomTodo(state, id, { completed: true, note: '  Updated ' }, createdAt)
    expect(state.custom[0]).toMatchObject({ completed: true, note: 'Updated' })

    state = updateGuestCustomTodo(state, id, { title: '   ' }, createdAt)
    expect(state.custom[0]?.title).toBe('First')

    state = updateGuestCustomTodo(
      state,
      id,
      { completed: true, cycleKey: '2026-12-23T00:00:00.000Z' },
      createdAt,
    )
    expect(state.custom[0]).toMatchObject({
      completed: true,
      cycleKey: '2026-12-23T00:00:00.000Z',
    })

    const counted = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: 'Farm alloy', quantity: 3 },
      createdAt,
    )
    const countedId = counted.custom[0]!.id
    expect(counted.custom[0]).toMatchObject({ quantity: 3, progress: 0, completed: false })
    const stepped = updateGuestCustomTodo(
      counted,
      countedId,
      { progress: 1, cycleKey: '2026-12-23T00:00:00.000Z' },
      createdAt,
    )
    expect(stepped.custom[0]).toMatchObject({
      quantity: 3,
      progress: 1,
      completed: false,
      cycleKey: '2026-12-23T00:00:00.000Z',
    })
    const finished = updateGuestCustomTodo(stepped, countedId, { progress: 5 }, createdAt)
    expect(finished.custom[0]).toMatchObject({ quantity: 3, progress: 3, completed: true })
    const lowered = updateGuestCustomTodo(finished, countedId, { quantity: 2 }, createdAt)
    expect(lowered.custom[0]).toMatchObject({ quantity: 2, progress: 2, completed: true })

    const daily = addGuestCustomTodo(
      emptyGuestTodos(),
      {
        title: 'Daily task',
        category: 'daily',
        recurring: true,
        cycleKey: '2026-12-23T00:00:00.000Z',
      },
      createdAt,
    )
    expect(daily.custom[0]).toMatchObject({
      category: 'daily',
      recurring: true,
      cycleKey: '2026-12-23T00:00:00.000Z',
    })
    const limited = addGuestCustomTodo(
      emptyGuestTodos(),
      { title: 'Limited', category: 'limited', recurring: true, cycleKey: 'ignored' },
      createdAt,
    )
    expect(limited.custom[0]).toMatchObject({ recurring: false, cycleKey: null })

    state = deleteGuestCustomTodo(state, id)
    expect(state.custom).toEqual([])
    expect(hasGuestTodos(state)).toBe(false)
  })

  it('keeps one guest system todo per source key and removes it on delete', () => {
    let state = emptyGuestTodos()
    const task = {
      sourceKey: 'sortie',
      cycleKey: 'cycle-a',
      category: 'daily' as const,
      title: 'Sortie',
      dueAt: daily,
    }
    state = upsertGuestSystemTodo(state, { ...task, completed: true })
    expect(findGuestSystemTodo(state, task)).toMatchObject({
      category: 'daily',
      recurring: true,
      cycleKey: 'cycle-a',
      completed: true,
    })

    state = upsertGuestSystemTodo(state, {
      ...task,
      cycleKey: 'cycle-b',
      recurring: false,
      completed: false,
    })
    expect(findGuestSystemTodo(state, { sourceKey: 'sortie' })).toMatchObject({
      cycleKey: 'cycle-b',
      recurring: false,
      completed: false,
    })
    expect(state.system).toHaveLength(1)
    expect(
      findGuestSystemTodo(state, { sourceKey: 'sortie' })?.category,
    ).toBe('daily')

    state = deleteGuestSystemTodo(state, 'sortie')
    expect(state.system).toEqual([])
  })

  it('builds a merge payload with categories, recurrence and cycle keys', () => {
    const timestamp = '2026-12-22T12:00:00.000Z'
    const state: GuestTodoState = {
      custom: [
        {
          id: 'id-1',
          category: 'daily',
          recurring: true,
          cycleKey: '2026-12-23T00:00:00.000Z',
          title: 'Todo',
          note: null,
          quantity: 3,
          progress: 1,
          completed: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      system: [
        {
          sourceKey: 'sortie',
          cycleKey: 'cycle-a',
          category: 'daily',
          recurring: true,
          title: 'Sortie',
          dueAt: daily,
          completed: true,
          updatedAt: timestamp,
        },
      ],
    }
    expect(toGuestMergePayload(state)).toEqual({
      custom: [
        {
          id: 'id-1',
          category: 'daily',
          recurring: true,
          cycleKey: '2026-12-23T00:00:00.000Z',
          title: 'Todo',
          note: null,
          quantity: 3,
          progress: 1,
          completed: false,
        },
      ],
      system: [
        {
          sourceKey: 'sortie',
          cycleKey: 'cycle-a',
          category: 'daily',
          recurring: true,
          title: 'Sortie',
          dueAt: daily,
          completed: true,
        },
      ],
    })
  })

  it('sorts incomplete custom todos first, then newest first', () => {
    const items = [
      { id: 'done-new', completed: true, createdAt: '2026-12-22T12:00:00.000Z' },
      { id: 'open-old', completed: false, createdAt: '2026-12-20T12:00:00.000Z' },
      { id: 'open-new', completed: false, createdAt: '2026-12-21T12:00:00.000Z' },
      { id: 'done-old', completed: true, createdAt: '2026-12-19T12:00:00.000Z' },
    ]
    expect(sortCustomTodos(items).map((item) => item.id)).toEqual([
      'open-new',
      'open-old',
      'done-new',
      'done-old',
    ])
  })
})
