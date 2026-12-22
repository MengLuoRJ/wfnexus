import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { craftingGoalsQueryKey, fetchCraftingGoals } from '@/api/crafting'
import type { WorldStateLang } from '@/api/worldstate'

export function useServerCrafting(
  userId: MaybeRefOrGetter<string | null | undefined>,
  lang: MaybeRefOrGetter<WorldStateLang>,
) {
  const enabled = computed(() => Boolean(toValue(userId)))
  return useQuery({
    queryKey: computed(() =>
      craftingGoalsQueryKey('global', toValue(userId) || 'anonymous', toValue(lang)),
    ),
    queryFn: () => fetchCraftingGoals(toValue(lang), 'global'),
    enabled,
    staleTime: 10_000,
    retry: 1,
  })
}
