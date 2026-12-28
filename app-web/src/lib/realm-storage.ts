import { getActiveRealm } from './app-context'
import type { AppRealm } from './locale'

export type RealmStorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function realmStorageKey(
  baseKey: string,
  realm: AppRealm = getActiveRealm(),
): string {
  return `${baseKey}.${realm}`
}

/**
 * Reads a realm-scoped storage entry, migrating a legacy non-scoped entry into
 * the active realm the first time it is encountered.
 */
export function readRealmScopedItem(
  storage: RealmStorageLike,
  baseKey: string,
  realm: AppRealm = getActiveRealm(),
  legacyKeys: string[] = [],
): string | null {
  const scopedKey = realmStorageKey(baseKey, realm)
  const current = storage.getItem(scopedKey)
  if (current !== null) return current

  for (const legacyKey of legacyKeys) {
    const legacy = storage.getItem(legacyKey)
    if (legacy === null) continue
    try {
      storage.setItem(scopedKey, legacy)
      storage.removeItem(legacyKey)
    } catch {
      // Ignore migration write failures; the legacy value is still returned.
    }
    return legacy
  }
  return null
}
