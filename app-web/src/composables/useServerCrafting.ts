import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { craftingGoalsQueryKey, fetchCraftingGoals } from '@/api/crafting'
import type { WorldStateLang } from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

export function useServerCrafting(
  userId: MaybeRefOrGetter<string | null | undefined>,
  lang: MaybeRefOrGetter<WorldStateLang>,
) {
  const preferences = usePreferencesStore()
  const enabled = computed(() => Boolean(toValue(userId)))
  return useQuery({
    queryKey: computed(() =>
      craftingGoalsQueryKey(preferences.realm, toValue(userId) || 'anonymous', toValue(lang)),
    ),
    queryFn: () => fetchCraftingGoals(toValue(lang), preferences.realm),
    enabled,
    staleTime: 10_000,
    retry: 1,
  })
}
