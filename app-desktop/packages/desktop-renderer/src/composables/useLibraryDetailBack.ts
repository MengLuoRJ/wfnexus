import { useRoute, useRouter } from 'vue-router'

export function useLibraryDetailBack(clear: () => void): () => void {
  const route = useRoute()
  const router = useRouter()
  return () => {
    clear()
    if (typeof route.query.entry !== 'string') return
    const query: Record<string, string> = {}
    for (const [key, value] of Object.entries(route.query)) {
      if (typeof value !== 'string' || !value) continue
      if (key === 'entry' || key === 'category') continue
      query[key] = value
    }
    void router.replace({ path: '/library', query })
  }
}
