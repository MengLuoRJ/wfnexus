export interface DurationUnits {
  d: string
  h: string
  m: string
  s: string
}

export function formatDuration(remainingMs: number, units: DurationUnits): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60

  if (days > 0) return `${days}${units.d} ${hours}${units.h}`
  if (hours > 0) return `${hours}${units.h} ${minutes}${units.m}`
  if (minutes > 0) return `${minutes}${units.m} ${seconds}${units.s}`
  return `${seconds}${units.s}`
}

export function computeClockOffset(serverTimeIso: string, clientNowMs: number): number {
  const serverMs = Date.parse(serverTimeIso)
  if (!Number.isFinite(serverMs)) return 0
  return serverMs - clientNowMs
}

export function remainingMs(
  targetIso: string | null | undefined,
  serverNowMs: number,
): number | null {
  if (!targetIso) return null
  const targetMs = Date.parse(targetIso)
  if (!Number.isFinite(targetMs)) return null
  return targetMs - serverNowMs
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function clanWeeklyRewardPercents(
  rewards: ReadonlyArray<{ pointsRequired: number | null }> | null | undefined,
): Array<number | null> {
  const thresholds = (Array.isArray(rewards) ? rewards : []).map((reward) => {
    const value = reward?.pointsRequired
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
  })
  const maximum = Math.max(0, ...thresholds.filter((value): value is number => value !== null))
  return thresholds.map((value) =>
    value === null || maximum <= 0 ? null : Math.round((value / maximum) * 100),
  )
}

export const FACTION_COLORS: Record<string, string> = {
  grineer: '#d9534f',
  corpus: '#4a90e2',
  infested: '#5fb85f',
  narmer: '#e0a53a',
  corrupted: '#c9a227',
  orokin: '#d4af37',
  murmur: '#9b7ede',
  scaldra: '#e2703a',
  techrot: '#7ac74f',
  forax: '#d96c4f',
  sentient: '#b48cf2',
  crossfire: '#8892a0',
  unknown: '#94a3b8',
  arbiters: '#5b9bd5',
  suda: '#d9c66e',
  loka: '#8fd49a',
  perrin: '#6fc3ee',
  veil: '#e56b6b',
  meridian: '#e8a06a',
  neutral: '#94a3b8',
}

export function factionColor(key: string | null | undefined): string {
  if (!key) return FACTION_COLORS.unknown!
  return FACTION_COLORS[key.toLowerCase()] ?? FACTION_COLORS.unknown!
}

export interface InvasionProgress {
  attacker: number
  defender: number
  leader: 'attacker' | 'defender' | null
}

// Invasion completion is a signed balance: 50 is even for Grineer vs Corpus,
// while Infested attacks start at 100 and defenders push it down toward 0.
export function splitInvasionProgress(completion: number): InvasionProgress {
  const attacker = clampPercent(completion)
  const defender = 100 - attacker
  const leader = attacker > defender ? 'attacker' : defender > attacker ? 'defender' : null
  return { attacker, defender, leader }
}

export interface CalendarSeasonSpan {
  activation: string
  expiry: string
  months: number[]
}

export interface CalendarDatePosition {
  date: string
  month: number
  day: number
}

// The 1999 season spans its months over the weekly activation window; map elapsed
// real time onto the 1999 calendar so the current month/day can be highlighted.
export function resolveCalendarDate(
  season: CalendarSeasonSpan,
  nowMs: number,
): CalendarDatePosition | null {
  const months = season.months.filter(
    (month) => Number.isInteger(month) && month >= 1 && month <= 12,
  )
  if (!months.length) return null
  const activation = Date.parse(season.activation)
  const expiry = Date.parse(season.expiry)
  if (!Number.isFinite(activation) || !Number.isFinite(expiry) || expiry <= activation) return null
  const firstMonth = months[0]!
  const lastMonth = months[months.length - 1]!
  const start = Date.UTC(1999, firstMonth - 1, 1)
  const end = Date.UTC(1999, lastMonth, 1)
  const totalDays = Math.round((end - start) / 86_400_000)
  if (totalDays <= 0) return null
  const ratio = Math.min(1, Math.max(0, (nowMs - activation) / (expiry - activation)))
  const offset = Math.min(totalDays - 1, Math.floor(ratio * totalDays))
  const current = new Date(start + offset * 86_400_000)
  return {
    date: current.toISOString().slice(0, 10),
    month: current.getUTCMonth() + 1,
    day: current.getUTCDate(),
  }
}
