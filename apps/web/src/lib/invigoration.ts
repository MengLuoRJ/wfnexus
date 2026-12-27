import { getActiveRealm } from '@/lib/app-context'
import type { AppRealm } from '@/lib/locale'
import { readRealmScopedItem, realmStorageKey, type RealmStorageLike } from '@/lib/realm-storage'
import type { InvigorationRecord, InvigorationRecordSource } from '@wfnexus/api-schema/invigoration'

export const GUEST_INVIGORATION_STORAGE_KEY = 'wfnexus.guestInvigoration.v1'

export function guestInvigorationStorageKey(realm: AppRealm = getActiveRealm()): string {
  return realmStorageKey(GUEST_INVIGORATION_STORAGE_KEY, realm)
}

function defaultStorage(): RealmStorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function normalizeInvigorationPlayerName(raw: string): string {
  return raw.trim().split('#')[0]?.trim() ?? ''
}

export function isInvigorationNameValid(raw: string): boolean {
  const name = normalizeInvigorationPlayerName(raw)
  return name.length >= 4 && name.length <= 40 && !/[\u0000-\u001f\u007f]/.test(name)
}

export function isDesktopWeb(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(ua)) return false
  return window.matchMedia?.('(pointer: fine)')?.matches ?? true
}

function isRecordSource(value: unknown): value is InvigorationRecordSource {
  return value === 'confirm' || value === 'import'
}

function isGuestRecord(value: unknown): value is Omit<InvigorationRecord, 'realm'> & { realm?: string } {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.playerName === 'string' &&
    record.playerName.length >= 4 &&
    Array.isArray(record.suits) &&
    record.suits.length === 3 &&
    record.suits.every((suit) => typeof suit === 'string') &&
    typeof record.observedWeekIndex === 'number' &&
    Number.isInteger(record.observedWeekIndex) &&
    record.observedWeekIndex > 0 &&
    isRecordSource(record.source) &&
    typeof record.updatedAt === 'string'
  )
}

export function loadGuestInvigorationRecords(
  realm: AppRealm = getActiveRealm(),
  storage: RealmStorageLike | null = defaultStorage(),
): InvigorationRecord[] {
  if (!storage) return []
  const raw = readRealmScopedItem(storage, GUEST_INVIGORATION_STORAGE_KEY, realm)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isGuestRecord).map((record) => ({
      id: typeof record.id === 'string' && record.id ? record.id : `guest:${record.playerName}`,
      realm,
      playerName: record.playerName,
      suits: [...record.suits],
      observedWeekIndex: record.observedWeekIndex,
      source: record.source,
      updatedAt: record.updatedAt,
    }))
  } catch {
    return []
  }
}

export function saveGuestInvigorationRecords(
  records: InvigorationRecord[],
  realm: AppRealm = getActiveRealm(),
  storage: RealmStorageLike | null = defaultStorage(),
): void {
  if (!storage) return
  try {
    if (records.length === 0) storage.removeItem(guestInvigorationStorageKey(realm))
    else storage.setItem(guestInvigorationStorageKey(realm), JSON.stringify(records))
  } catch {
    // Storage may be unavailable or full; guest records keep working in memory.
  }
}

export function upsertGuestInvigorationRecord(
  records: InvigorationRecord[],
  input: {
    realm: AppRealm
    playerName: string
    suits: string[]
    observedWeekIndex: number
    source: InvigorationRecordSource
  },
): InvigorationRecord[] {
  const existing = records.find((record) => record.playerName === input.playerName)
  const next: InvigorationRecord = {
    id: existing?.id ?? `guest:${input.playerName}`,
    realm: input.realm,
    playerName: input.playerName,
    suits: [...input.suits],
    observedWeekIndex: input.observedWeekIndex,
    source: input.source,
    updatedAt: new Date().toISOString(),
  }
  return [...records.filter((record) => record.playerName !== input.playerName), next]
}

export function removeGuestInvigorationRecord(
  records: InvigorationRecord[],
  playerName: string,
): InvigorationRecord[] {
  return records.filter((record) => record.playerName !== playerName)
}

// lastData.dat is the PC client's encrypted account cache (also produced by
// AlecaFrame / warframe-api-helper). These constants match the community parser.
const LAST_DATA_KEY = new TextEncoder().encode('LEO-ALEC\tEO-ALEC')
// "1289B36->i3-q=9\0"
const LAST_DATA_IV = new Uint8Array([49, 50, 56, 57, 66, 51, 54, 45, 62, 105, 51, 45, 113, 61, 57, 0])

export type LastDataParseErrorCode =
  | 'decrypt_failed'
  | 'invalid_json'
  | 'missing_data'
  | 'invalid_suits'
  | 'invalid_week'

export class LastDataParseError extends Error {
  readonly code: LastDataParseErrorCode

  constructor(code: LastDataParseErrorCode, message: string) {
    super(message)
    this.name = 'LastDataParseError'
    this.code = code
  }
}

export interface ParsedLastDataInvigoration {
  weekIndex: number
  suits: string[]
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

export async function parseLastDataInvigoration(
  buffer: ArrayBuffer,
  pool: readonly string[],
): Promise<ParsedLastDataInvigoration> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new LastDataParseError('decrypt_failed', 'Web Crypto is unavailable.')
  }
  let plain: string
  try {
    const key = await crypto.subtle.importKey('raw', LAST_DATA_KEY, { name: 'AES-CBC' }, false, [
      'decrypt',
    ])
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-CBC', iv: LAST_DATA_IV },
      key,
      buffer,
    )
    plain = new TextDecoder().decode(decrypted)
  } catch {
    throw new LastDataParseError('decrypt_failed', 'Unable to decrypt lastData.dat.')
  }

  let data: unknown
  try {
    data = JSON.parse(plain)
  } catch {
    throw new LastDataParseError('invalid_json', 'Decrypted payload is not JSON.')
  }
  const outer = asRecord(data)
  if (outer && typeof outer.InventoryJson === 'string') {
    try {
      data = JSON.parse(outer.InventoryJson)
    } catch {
      throw new LastDataParseError('invalid_json', 'InventoryJson is not valid JSON.')
    }
  }
  const inventory = asRecord(data)
  const foundry = inventory ? asRecord(inventory.InfestedFoundry) : null
  if (!foundry) {
    throw new LastDataParseError('missing_data', 'InfestedFoundry is missing.')
  }
  const weekIndex = foundry.InvigorationIndex
  const offerings = foundry.InvigorationSuitOfferings
  if (typeof weekIndex !== 'number' || !Number.isInteger(weekIndex) || weekIndex <= 0) {
    throw new LastDataParseError('missing_data', 'InvigorationIndex is missing.')
  }
  if (
    !Array.isArray(offerings) ||
    offerings.length !== 3 ||
    !offerings.every((entry): entry is string => typeof entry === 'string')
  ) {
    throw new LastDataParseError('missing_data', 'InvigorationSuitOfferings is missing.')
  }
  const poolSet = new Set(pool)
  if (new Set(offerings).size !== 3 || offerings.some((suit) => !poolSet.has(suit))) {
    throw new LastDataParseError('invalid_suits', 'Stored Warframes are not in the current pool.')
  }
  return { weekIndex: weekIndex, suits: offerings }
}
