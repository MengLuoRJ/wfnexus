import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchTodos, todosQueryKey } from '@/api/todos'

export function useServerTodos(userId: MaybeRefOrGetter<string | null | undefined>) {
  const enabled = computed(() => Boolean(toValue(userId)))
  return useQuery({
    queryKey: computed(() => todosQueryKey('global', toValue(userId) || 'anonymous')),
    queryFn: () => fetchTodos('global'),
    enabled,
    staleTime: 10_000,
    retry: 1,
  })
}
