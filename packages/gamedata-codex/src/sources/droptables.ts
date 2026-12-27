import { decodeHtmlEntities, finiteNumber, normalizeName, stripHtml } from '../util/text.js'

export const REFINEMENT_STATES = ['Intact', 'Exceptional', 'Flawless', 'Radiant'] as const
export type RefinementState = (typeof REFINEMENT_STATES)[number]

export interface DroptableRelicRewardRow {
  name: string
  rarity: string
  chance: number
}

export interface DroptableRelicBlock {
  baseName: string
  state: RefinementState
  rewards: DroptableRelicRewardRow[]
}

export interface DroptableEntry {
  section: string
  /** Source/mission/enemy/item group from the table header, when present. */
  source?: string
  /** Rotation sub-header (e.g. Rotation A), when present. */
  rotation?: string
  /** Item-grouped table heading (e.g. relic drop tables by source). */
  group?: string
  /** Reward/item display name as shown by DE. */
  item: string
  rarity: string
  /** Row reward chance percentage (0-100). */
  chance: number
  /** Header-level drop chance percentage for source-grouped tables (e.g. Mod Drop Chance). */
  dropChance?: number
}

export interface DroptableSection {
  id: string
  title: string
  entries: DroptableEntry[]
}

export interface DroptableRelicLocation {
  location: string
  chance: number
}

function parseRarityChance(cell: string): { rarity: string; chance: number } | null {
  const text = stripHtml(cell)
  const match = /^(.+?)\s*\(\s*([\d.]+)\s*%\s*\)$/.exec(text)
  if (!match) return null
  const chance = finiteNumber(match[2])
  if (chance === null) return null
  return { rarity: match[1].trim(), chance }
}

function parsePercentCell(cell: string): number | undefined {
  const text = stripHtml(cell)
  const match = /([\d.]+)\s*%/.exec(text)
  if (!match) return undefined
  const value = finiteNumber(match[1])
  return value === null ? undefined : value
}

function parseDropChanceHeader(text: string): number | undefined {
  if (!/drop\s+chance/i.test(text)) return undefined
  const match = /:\s*([\d.]+)\s*%/i.exec(text) ?? /([\d.]+)\s*%/i.exec(text)
  if (!match) return undefined
  const value = finiteNumber(match[1])
  return value === null ? undefined : value
}

function extractSection(html: string, sectionId: string): { title: string; body: string } {
  const marker = `id="${sectionId}"`
  const start = html.indexOf(marker)
  if (start < 0) return { title: '', body: '' }
  const headingStart = html.lastIndexOf('<h3', start)
  const headingEnd = html.indexOf('</h3>', start)
  const title =
    headingStart >= 0 && headingEnd >= 0
      ? stripHtml(html.slice(html.indexOf('>', headingStart) + 1, headingEnd))
      : ''
  const bodyStart = headingEnd >= 0 ? headingEnd + 5 : start
  const nextHeading = html.indexOf('<h3', bodyStart)
  return {
    title,
    body: nextHeading >= 0 ? html.slice(bodyStart, nextHeading) : html.slice(bodyStart),
  }
}

function extractRowCells(rowHtml: string): { ths: string[]; tds: string[] } {
  const ths: string[] = []
  const tds: string[] = []
  const cellRe = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi
  let cell: RegExpExecArray | null
  while ((cell = cellRe.exec(rowHtml))) {
    if (cell[1].toLowerCase() === 'th') ths.push(cell[2])
    else tds.push(cell[2])
  }
  return { ths, tds }
}

export function parseDroptables(html: string): DroptableSection[] {
  const sections: DroptableSection[] = []
  const headingRe = /<h3[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/h3>/g
  let match: RegExpExecArray | null
  while ((match = headingRe.exec(html))) {
    const id = match[1]
    const title = stripHtml(match[2])
    const bodyStart = match.index + match[0].length
    const nextRe = /<h3[^>]*id="/g
    nextRe.lastIndex = bodyStart
    const nextMatch = nextRe.exec(html)
    const body = html.slice(bodyStart, nextMatch ? nextMatch.index : html.length)
    const entries = parseSectionEntriesStateful(id, body)
    sections.push({ id, title, entries })
  }
  return sections
}

function parseSectionEntriesStateful(sectionId: string, body: string): DroptableEntry[] {
  const entries: DroptableEntry[] = []
  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  let currentSource: string | undefined
  let currentRotation: string | undefined
  let currentGroup: string | undefined
  let currentDropChance: number | undefined
  let tableMode: 'unknown' | 'grouped' | 'source' | 'item' = 'unknown'
  let row: RegExpExecArray | null
  while ((row = rowRe.exec(body))) {
    const { ths, tds } = extractRowCells(row[1])
    if (ths.length > 0 && tds.length === 0) {
      if (ths.length === 1) {
        const text = stripHtml(ths[0])
        if (!text) continue
        if (/^Rotation\s+/i.test(text) || /^Round\s+/i.test(text)) {
          currentRotation = text
          continue
        }
        if (/^Source$/i.test(text) || /^Chance$/i.test(text) || /drop\s+chance/i.test(text)) continue
        if (/^(Item|Reward)$/i.test(text)) continue
        currentGroup = text
        currentSource = undefined
        currentRotation = undefined
        currentDropChance = undefined
        tableMode = tableMode === 'item' ? 'item' : 'grouped'
        continue
      }
      if (ths.length === 2) {
        const first = stripHtml(ths[0])
        const second = stripHtml(ths[1])
        if (/^Source$/i.test(first)) {
          tableMode = 'item'
          continue
        }
        if (/drop\s+chance/i.test(second)) {
          tableMode = 'source'
          currentSource = first
          currentRotation = undefined
          currentDropChance = parseDropChanceHeader(second)
          continue
        }
        tableMode = 'grouped'
        currentSource = first || second
        currentRotation = undefined
        currentDropChance = parseDropChanceHeader(second)
        continue
      }
      if (ths.length >= 3) {
        const first = stripHtml(ths[0])
        if (/^Source$/i.test(first)) {
          tableMode = 'item'
          currentSource = undefined
          currentDropChance = undefined
          continue
        }
        const joined = ths.map((cell) => stripHtml(cell)).filter(Boolean).join(' ')
        if (joined) {
          tableMode = 'grouped'
          currentGroup = joined
          currentSource = undefined
          currentRotation = undefined
          currentDropChance = undefined
        }
        continue
      }
      continue
    }
    if (tds.length < 2) continue
    let item = ''
    let rarityCell = ''
    let source: string | undefined
    let rotation: string | undefined
    let group: string | undefined
    let dropChance: number | undefined
    if (tds.length === 2) {
      item = stripHtml(tds[0])
      rarityCell = tds[1]
      source = currentSource ?? currentGroup
      rotation = currentSource ? currentRotation : currentRotation
      group = currentSource ? undefined : currentGroup
      dropChance = currentDropChance
    } else {
      const first = stripHtml(tds[0])
      if (tableMode === 'item') {
        source = first || undefined
        dropChance = parsePercentCell(tds[1])
        item = currentGroup ?? ''
        rarityCell = tds[2]
        group = currentGroup
        rotation = undefined
      } else if (!first) {
        item = stripHtml(tds[1])
        rarityCell = tds[2]
        source = currentSource ?? currentGroup
        rotation = currentRotation
        dropChance = currentDropChance
      } else {
        item = stripHtml(tds[1])
        rarityCell = tds[2]
        source = currentSource ?? currentGroup
        rotation = currentRotation
        dropChance = currentDropChance
      }
    }
    if (!item) continue
    const parsed = parseRarityChance(rarityCell)
    if (!parsed) continue
    const entry: DroptableEntry = {
      section: sectionId,
      item,
      rarity: parsed.rarity,
      chance: parsed.chance,
    }
    if (source) entry.source = source
    if (rotation) entry.rotation = rotation
    if (group) entry.group = group
    if (dropChance !== undefined) entry.dropChance = dropChance
    entries.push(entry)
  }
  return entries
}

export function parseRelicRefinementBlocks(html: string): DroptableRelicBlock[] {
  const { body: section } = extractSection(html, 'relicRewards')
  if (!section) return []
  const blocks: DroptableRelicBlock[] = []
  let current: DroptableRelicBlock | null = null
  const tokenRe =
    /(<th[^>]*colspan="2"[^>]*>[\s\S]*?<\/th>)|(<tr>\s*<td[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>\s*<\/tr>)/gi
  let match: RegExpExecArray | null
  while ((match = tokenRe.exec(section))) {
    if (match[1]) {
      const headerText = stripHtml(match[1])
      const headerMatch = /^(.+?)\s*\((Intact|Exceptional|Flawless|Radiant)\)$/.exec(headerText)
      if (!headerMatch) {
        current = null
        continue
      }
      const rawBase = headerMatch[1].trim().replace(/\s+Relic$/i, '')
      current = {
        baseName: rawBase,
        state: headerMatch[2] as RefinementState,
        rewards: [],
      }
      blocks.push(current)
      continue
    }
    const rowRow = extractRowCells(match[2])
    if (!rowRow.tds.length || rowRow.tds.length < 2) continue
    if (!current) continue
    const name = stripHtml(rowRow.tds[0])
    const parsed = parseRarityChance(rowRow.tds[1])
    if (!name || !parsed) continue
    current.rewards.push({ name, rarity: parsed.rarity, chance: parsed.chance })
  }
  return blocks.filter((block) => block.rewards.length > 0)
}

export function indexRelicBlocks(
  blocks: DroptableRelicBlock[],
): Map<string, Partial<Record<RefinementState, DroptableRelicRewardRow[]>>> {
  const map = new Map<string, Partial<Record<RefinementState, DroptableRelicRewardRow[]>>>()
  for (const block of blocks) {
    let entry = map.get(block.baseName)
    if (!entry) {
      entry = {}
      map.set(block.baseName, entry)
    }
    entry[block.state] = block.rewards
  }
  return map
}

export function parseRelicLocations(
  sections: DroptableSection[],
): Map<string, DroptableRelicLocation[]> {
  const map = new Map<string, DroptableRelicLocation[]>()
  const seen = new Set<string>()
  for (const section of sections) {
    if (section.id === 'relicRewards') continue
    for (const entry of section.entries) {
      const match = /^(.+?)\s+Relic$/i.exec(entry.item)
      if (!match) continue
      const baseName = match[1].trim()
      const source = entry.source?.trim()
      if (!source) continue
      const location = entry.rotation ? `${source}, ${entry.rotation}` : source
      const key = `${normalizeName(baseName)}\u0000${normalizeName(location)}`
      if (seen.has(key)) continue
      seen.add(key)
      const normalized = normalizeName(baseName)
      const list = map.get(normalized) ?? []
      list.push({ location, chance: entry.chance })
      map.set(normalized, list)
    }
  }
  return map
}

export function parseRelicLocationsFromHtml(html: string): Map<string, DroptableRelicLocation[]> {
  return parseRelicLocations(parseDroptables(html))
}

export function normalizeDroptableText(value: string): string {
  return decodeHtmlEntities(value).replace(/\s+/g, ' ').trim()
}


export function relicBlocksFromSections(sections: DroptableSection[]): DroptableRelicBlock[] {
  const section = sections.find((item) => item.id === 'relicRewards')
  if (!section) return []
  const blocks: DroptableRelicBlock[] = []
  const byKey = new Map<string, DroptableRelicBlock>()
  for (const entry of section.entries) {
    const header = entry.source ?? ''
    const match = /^(.+?)\s*\(\s*(Intact|Exceptional|Flawless|Radiant)\s*\)$/.exec(header)
    if (!match) continue
    const baseName = match[1].trim().replace(/\s+Relic$/i, '')
    const state = match[2] as RefinementState
    const key = `${normalizeName(baseName)}\u0000${state}`
    let block = byKey.get(key)
    if (!block) {
      block = { baseName, state, rewards: [] }
      byKey.set(key, block)
      blocks.push(block)
    }
    block.rewards.push({ name: entry.item, rarity: entry.rarity, chance: entry.chance })
  }
  return blocks.filter((block) => block.rewards.length > 0)
}
