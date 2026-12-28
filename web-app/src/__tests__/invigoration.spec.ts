import { describe, expect, it } from 'vitest'
import {
  guestInvigorationStorageKey,
  isInvigorationNameValid,
  loadGuestInvigorationRecords,
  normalizeInvigorationPlayerName,
  removeGuestInvigorationRecord,
  saveGuestInvigorationRecords,
  upsertGuestInvigorationRecord,
} from '@/lib/invigoration'

class MemoryStorage {
  private items = new Map<string, string>()

  getItem(key: string): string | null {
    return this.items.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value)
  }

  removeItem(key: string): void {
    this.items.delete(key)
  }
}

const SUIT_A = '/Lotus/Powersuits/Loki/LokiBaseSuit'
const SUIT_B = '/Lotus/Powersuits/Volt/VoltBaseSuit'
const SUIT_C = '/Lotus/Powersuits/Ember/EmberBaseSuit'

describe('invigoration helpers', () => {
  it('normalizes and validates player names', () => {
    expect(normalizeInvigorationPlayerName('  MengLuoRJ#1234 ')).toBe('MengLuoRJ')
    expect(normalizeInvigorationPlayerName('MengLuoRJ')).toBe('MengLuoRJ')
    expect(isInvigorationNameValid('MengLuoRJ#1234')).toBe(true)
    expect(isInvigorationNameValid('abc')).toBe(false)
    expect(isInvigorationNameValid('    ')).toBe(false)
    expect(isInvigorationNameValid('x'.repeat(41))).toBe(false)
  })

  it('stores one guest record per realm and player name', () => {
    const storage = new MemoryStorage()
    expect(loadGuestInvigorationRecords('global', storage)).toEqual([])

    let records = upsertGuestInvigorationRecord([], {
      realm: 'global',
      playerName: 'MengLuoRJ',
      suits: [SUIT_A, SUIT_B, SUIT_C],
      observedWeekIndex: 671,
      source: 'confirm',
    })
    saveGuestInvigorationRecords(records, 'global', storage)
    expect(storage.getItem(guestInvigorationStorageKey('global'))).toBeTruthy()
    expect(storage.getItem(guestInvigorationStorageKey('cn'))).toBeNull()

    records = upsertGuestInvigorationRecord(records, {
      realm: 'global',
      playerName: 'MengLuoRJ',
      suits: [SUIT_C, SUIT_B, SUIT_A],
      observedWeekIndex: 671,
      source: 'import',
    })
    saveGuestInvigorationRecords(records, 'global', storage)
    const loaded = loadGuestInvigorationRecords('global', storage)
    expect(loaded).toHaveLength(1)
    expect(loaded[0]).toMatchObject({
      playerName: 'MengLuoRJ',
      observedWeekIndex: 671,
      source: 'import',
      suits: [SUIT_C, SUIT_B, SUIT_A],
    })
    expect(loadGuestInvigorationRecords('cn', storage)).toEqual([])

    const afterRemove = removeGuestInvigorationRecord(loaded, 'MengLuoRJ')
    saveGuestInvigorationRecords(afterRemove, 'global', storage)
    expect(storage.getItem(guestInvigorationStorageKey('global'))).toBeNull()
  })

})
