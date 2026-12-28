import { computed } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { fetchLibraryCollection, updateLibraryCollection, type LibraryKind } from '@/api/library'
import { getActiveRealm } from '@/lib/app-context'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'

export function useLibraryCollection() {
  const preferences = usePreferencesStore()
  const session = useSessionStore()
  const queryClient = useQueryClient()
  const realm = computed(() => preferences.realm)

  const query = useQuery({
    queryKey: computed(() => ['library-collection', realm.value, session.user?.id ?? 'guest']),
    queryFn: () => fetchLibraryCollection(getActiveRealm()),
    enabled: computed(() => session.signedIn),
  })

  const owned = computed(() => {
    const set = new Set<string>()
    for (const item of query.data.value?.items ?? []) set.add(`${item.kind}:${item.itemId}`)
    return set
  })

  function isOwned(kind: LibraryKind, id: string): boolean {
    return owned.value.has(`${kind}:${id}`)
  }

  async function toggle(kind: LibraryKind, id: string, next: boolean): Promise<boolean> {
    if (!session.signedIn) return false
    await updateLibraryCollection({ kind, itemId: id, owned: next })
    await queryClient.invalidateQueries({ queryKey: ['library-collection'] })
    return true
  }

  return { session, isOwned, toggle, loading: query.isPending }
}
