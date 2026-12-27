import { describe, expect, it } from 'vitest'
import {
  LastDataParseError,
  guestInvigorationStorageKey,
  isInvigorationNameValid,
  loadGuestInvigorationRecords,
  normalizeInvigorationPlayerName,
  parseLastDataInvigoration,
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
const POOL = [SUIT_A, SUIT_B, SUIT_C]

async function encryptLastData(payload: unknown): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('LEO-ALEC\tEO-ALEC'),
    { name: 'AES-CBC' },
    false,
    ['encrypt'],
  )
  const iv = new Uint8Array([49, 50, 56, 57, 66, 51, 54, 45, 62, 105, 51, 45, 113, 61, 57, 0])
  return crypto.subtle.encrypt(
    { name: 'AES-CBC', iv },
    key,
    new TextEncoder().encode(JSON.stringify(payload)),
  )
}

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

  it('parses decrypted lastData.dat invigoration fields', async () => {
    const payload = {
      InfestedFoundry: {
        InvigorationIndex: 671,
        InvigorationSuitOfferings: [SUIT_A, SUIT_B, SUIT_C],
      },
    }
    await expect(parseLastDataInvigoration(await encryptLastData(payload), POOL)).resolves.toEqual({
      weekIndex: 671,
      suits: [SUIT_A, SUIT_B, SUIT_C],
    })

    const nested = { InventoryJson: JSON.stringify(payload) }
    await expect(parseLastDataInvigoration(await encryptLastData(nested), POOL)).resolves.toEqual({
      weekIndex: 671,
      suits: [SUIT_A, SUIT_B, SUIT_C],
    })
  })

  it('reports typed parse errors', async () => {
    const pool = POOL
    await expect(parseLastDataInvigoration(new ArrayBuffer(8), pool)).rejects.toMatchObject({
      name: 'LastDataParseError',
      code: 'decrypt_failed',
    })

    const missing = await encryptLastData({ Inventory: {} })
    await expect(parseLastDataInvigoration(missing, pool)).rejects.toMatchObject({
      code: 'missing_data',
    })

    const unknownSuit = await encryptLastData({
      InfestedFoundry: {
        InvigorationIndex: 671,
        InvigorationSuitOfferings: [SUIT_A, SUIT_B, '/Lotus/Powersuits/Unknown/UnknownBaseSuit'],
      },
    })
    await expect(parseLastDataInvigoration(unknownSuit, pool)).rejects.toBeInstanceOf(LastDataParseError)
    await expect(parseLastDataInvigoration(unknownSuit, pool)).rejects.toMatchObject({
      code: 'invalid_suits',
    })

    const badWeek = await encryptLastData({
      InfestedFoundry: {
        InvigorationIndex: 0,
        InvigorationSuitOfferings: [SUIT_A, SUIT_B, SUIT_C],
      },
    })
    await expect(parseLastDataInvigoration(badWeek, pool)).rejects.toMatchObject({
      code: 'missing_data',
    })
  })
})
