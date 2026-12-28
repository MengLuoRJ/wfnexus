export const BUILTIN_GAME_KEYWORDS = ['Warframe', 'WF', '星际战甲', 'Warframe.x64']

export interface WindowProcessInfo {
  processName: string
}

export interface WindowSourceLike {
  id: string
  name: string
}

export interface WindowMatchScore {
  source: WindowSourceLike
  score: number
  processName: string | null
  matchedBy: 'process' | 'title'
}

export function gameKeywords(configured: string): string[] {
  const custom = configured
    .split(/[,，、;；]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
  return [...new Set([...BUILTIN_GAME_KEYWORDS, ...custom].map((entry) => entry.toLowerCase()))]
}

export function keywordTokenMatch(text: string, keyword: string): boolean {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/)
    .filter(Boolean)
  return tokens.includes(keyword)
}

export function matchKeyword(text: string, keyword: string): number {
  const lower = text.trim().toLowerCase()
  if (!lower || !keyword) return 0
  if (lower === keyword) return 100
  if (keyword.length <= 2) return keywordTokenMatch(lower, keyword) ? 70 : 0
  if (
    lower.startsWith(keyword) ||
    lower.includes(` ${keyword}`) ||
    lower.includes(`(${keyword}`) ||
    lower.includes(`（${keyword}`)
  ) {
    return 80
  }
  return lower.includes(keyword) ? 55 : 0
}

export function scoreWindowSource(
  source: WindowSourceLike,
  keywords: string[],
  processMap: Map<string, WindowProcessInfo>,
): { score: number; processName: string | null; matchedBy: 'process' | 'title' } | null {
  const parts = source.id.split(':')
  const windowId = parts[1] ?? ''
  const processName = processMap.get(windowId)?.processName ?? null
  let best = 0
  let matchedBy: 'process' | 'title' = 'title'
  if (processName) {
    const normalized = processName.toLowerCase().replace(/\.exe$/i, '')
    for (const keyword of keywords) {
      let score = 0
      if (normalized === keyword) score = 120
      else if (normalized.startsWith(keyword) || keywordTokenMatch(normalized, keyword)) score = 105
      if (score > best) {
        best = score
        matchedBy = 'process'
      }
    }
    // When process metadata exists, only trust window titles when the process also matches.
    return best > 0 ? { score: best, processName, matchedBy } : null
  }
  for (const keyword of keywords) {
    const score = matchKeyword(source.name, keyword)
    if (score > best) {
      best = score
      matchedBy = 'title'
    }
  }
  return best > 0 ? { score: best, processName, matchedBy } : null
}

export function pickBestWindowSource<T extends WindowSourceLike>(
  windows: T[],
  keywords: string[],
  processMap: Map<string, WindowProcessInfo>,
): (WindowMatchScore & { source: T }) | null {
  const scored = windows
    .map((source) => {
      const match = scoreWindowSource(source, keywords, processMap)
      return match ? { source, ...match } : null
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.score - a.score)
  return scored[0] ?? null
}
