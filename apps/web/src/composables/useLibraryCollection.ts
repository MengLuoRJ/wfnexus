import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { sessionQueryOptions } from '@/api/auth'
import { getHttpStatus } from '@/api/http'
import {
  fetchLibraryCollection,
  libraryCollectionQueryKey,
  updateLibraryCollection,
  type LibraryKind,
} from '@/api/library'
import { usePreferencesStore } from '@/stores/preferences'

export type LibraryCollectionToggleResult = 'ok' | 'loginRequired' | 'failed'

export function useLibraryCollection(kind: LibraryKind) {
  const preferences = usePreferencesStore()
  const queryClient = useQueryClient()

  const { data: session } = useQuery(sessionQueryOptions)
  const userId = computed(() => session.value?.user.id ?? null)

  const { data: collectionData } = useQuery({
    queryKey: computed(() =>
      libraryCollectionQueryKey(preferences.realm, userId.value ?? 'guest'),
    ),
    queryFn: () => fetchLibraryCollection(preferences.realm),
    enabled: computed(() => Boolean(userId.value)),
    staleTime: 30_000,
    retry: false,
  })

  const ownedIds = computed(() => {
    const ids = new Set<string>()
    for (const item of collectionData.value?.items ?? []) {
      if (item.kind === kind) ids.add(item.itemId)
    }
    return ids
  })

  const pendingIds = ref<Set<string>>(new Set())

  async function toggle(itemId: string): Promise<LibraryCollectionToggleResult> {
    if (!userId.value) return 'loginRequired'
    if (pendingIds.value.has(itemId)) return 'ok'
    const nextOwned = !ownedIds.value.has(itemId)
    const pending = new Set(pendingIds.value)
    pending.add(itemId)
    pendingIds.value = pending
    try {
      await updateLibraryCollection({
        realm: preferences.realm,
        kind,
        itemId,
        owned: nextOwned,
      })
      await queryClient.invalidateQueries({ queryKey: ['library', 'collection'] })
      return 'ok'
    } catch (error) {
      return getHttpStatus(error) === 401 ? 'loginRequired' : 'failed'
    } finally {
      const nextPending = new Set(pendingIds.value)
      nextPending.delete(itemId)
      pendingIds.value = nextPending
    }
  }

  return { userId, ownedIds, pendingIds, toggle }
}
