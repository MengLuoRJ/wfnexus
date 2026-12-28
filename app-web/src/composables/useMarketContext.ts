import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { MarketOrderType, MarketRealm, MarketSource } from '@/api/market'
import { usePreferencesStore } from '@/stores/preferences'

export function useMarketContext() {
  const route = useRoute()
  const router = useRouter()
  const preferences = usePreferencesStore()

  const realm = computed<MarketRealm>(() => preferences.realm)
  const requestedSource = computed<MarketSource>(() =>
    route.query.source === 'wm' ? 'wm' : 'wfn',
  )
  const sourceRequestedButUnsupported = computed(
    () => realm.value === 'cn' && requestedSource.value === 'wm',
  )
  const source = computed<MarketSource>(() =>
    sourceRequestedButUnsupported.value ? 'wfn' : requestedSource.value,
  )
  const orderType = computed<MarketOrderType>(() => (route.query.type === 'buy' ? 'buy' : 'sell'))

  function updateQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {}
    for (const [key, value] of Object.entries(route.query)) {
      if (key === 'realm') continue
      if (typeof value === 'string' && value) next[key] = value
    }
    for (const [key, value] of Object.entries(patch)) {
      if (value) next[key] = value
      else delete next[key]
    }
    void router.replace({ query: next })
  }

  function setSource(next: MarketSource) {
    if (next === 'wm' && realm.value === 'cn') return
    updateQuery({ source: next === 'wm' ? 'wm' : undefined, page: undefined })
  }

  function setOrderType(next: MarketOrderType) {
    updateQuery({ type: next === 'buy' ? 'buy' : undefined, page: undefined })
  }

  return {
    route,
    realm,
    source,
    requestedSource,
    sourceRequestedButUnsupported,
    orderType,
    setSource,
    setOrderType,
    updateQuery,
  }
}
