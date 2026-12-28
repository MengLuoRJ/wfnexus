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
  const hasControlChar = Array.from(name).some((char) => {
    const code = char.codePointAt(0) ?? 0
    return code <= 0x1f || code === 0x7f
  })
  return name.length >= 4 && name.length <= 40 && !hasControlChar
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

