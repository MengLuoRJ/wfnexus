type Node = string | { tag?: string; sub?: Record<string, Node | string> } | Node[] | null | undefined

function clean(value: string): string {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function renderArcaneNode(node: Node, dict: Record<string, string>, depth = 0): string {
  if (depth > 8 || node === null || node === undefined) return ''
  if (typeof node === 'string') {
    const template = dict[node]
    if (template && template !== node) return renderArcaneNode(template, dict, depth + 1)
    return node
  }
  if (Array.isArray(node)) {
    return node.map((child) => renderArcaneNode(child, dict, depth)).filter(Boolean).join(' ')
  }
  const tag = typeof node.tag === 'string' ? node.tag : null
  if (!tag) return ''
  const template = dict[tag]
  if (typeof template !== 'string') return ''
  let text = template
  for (const [key, value] of Object.entries(node.sub ?? {})) {
    const rendered = renderArcaneNode(value, dict, depth + 1)
    text = text.replace(new RegExp(`\\|${key}\\|`, 'g'), rendered)
  }
  // Resolve any nested language keys embedded in substitutes (already rendered), clean markup.
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .trim()
}

export function renderArcaneLevelStats(
  levelStats: unknown,
  dict: Record<string, string>,
): string[] {
  if (!Array.isArray(levelStats)) return []
  return levelStats.map((rankNodes) => clean(renderArcaneNode(rankNodes as Node, dict)))
}

export function arcaneDisplayName(rawName: unknown, dict: Record<string, string>): string {
  if (typeof rawName !== 'string') return ''
  const value = dict[rawName] ?? rawName
  return clean(value)
}
