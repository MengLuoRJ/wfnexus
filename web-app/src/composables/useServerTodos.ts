import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchTodos, todosQueryKey } from '@/api/todos'
import { usePreferencesStore } from '@/stores/preferences'

export function useServerTodos(userId: MaybeRefOrGetter<string | null | undefined>) {
  const preferences = usePreferencesStore()
  const enabled = computed(() => Boolean(toValue(userId)))
  return useQuery({
    queryKey: computed(() => todosQueryKey(preferences.realm, toValue(userId) || 'anonymous')),
    queryFn: () => fetchTodos(preferences.realm),
    enabled,
    staleTime: 10_000,
    retry: 1,
  })
}
