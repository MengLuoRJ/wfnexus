import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchMaterialGoals, materialGoalsQueryKey } from '@/api/planning'
import type { WorldStateLang } from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

export function useServerMaterials(
  userId: MaybeRefOrGetter<string | null | undefined>,
  lang: MaybeRefOrGetter<WorldStateLang>,
) {
  const preferences = usePreferencesStore()
  const enabled = computed(() => Boolean(toValue(userId)))
  return useQuery({
    queryKey: computed(() =>
      materialGoalsQueryKey(preferences.realm, toValue(userId) || 'anonymous', toValue(lang)),
    ),
    queryFn: () => fetchMaterialGoals(toValue(lang), preferences.realm),
    enabled,
    staleTime: 10_000,
    retry: 1,
  })
}
